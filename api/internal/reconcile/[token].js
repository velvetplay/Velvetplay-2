'use strict';

const crypto = require('crypto');
const { getSupabaseClient } = require('../../../lib/supabase');
const { queryStkPush } = require('../../../lib/daraja');

const TERMINAL_FAILURE_CODES = new Set([
  1, 1001, 1019, 1032, 1037, 2001
]);

function safeTokenMatch(provided, expected) {
  if (typeof provided !== 'string' || typeof expected !== 'string') {
    return false;
  }

  const supplied = Buffer.from(provided);
  const configured = Buffer.from(expected);

  return (
    supplied.length === configured.length &&
    crypto.timingSafeEqual(supplied, configured)
  );
}

function classifyResult(verification, payment) {
  const errorMessage = String(
    verification?.data?.errorMessage || ''
  );

  // "Transaction does not Exist" is not proof that the customer did not pay.
  // Safaricom may no longer retain old STK records for query purposes.
  if (/transaction\\s+does\\s+not\\s+exist/i.test(errorMessage)) {
    return {
      classification: 'safaricom_transaction_not_found',
      result_code: null,
      result_description: 'Safaricom could not find this checkout reference; verify against the merchant statement before deciding its outcome'
    };
  }

  if (
    verification?.ok !== true ||
    verification?.data?.CheckoutRequestID !== payment.checkout_request_id
  ) {
    return {
      classification: 'unavailable_or_unmatched',
      result_code: null,
      result_description:
        verification?.data?.errorMessage ||
        verification?.data?.ResultDesc ||
        'Safaricom did not return a matching final transaction result'
    };
  }

  const merchantId = verification.data.MerchantRequestID;

  if (
    payment.merchant_request_id &&
    merchantId &&
    merchantId !== payment.merchant_request_id
  ) {
    return {
      classification: 'unavailable_or_unmatched',
      result_code: null,
      result_description: 'Merchant request ID did not match'
    };
  }

  const rawCode = verification.data.ResultCode;
  const code = Number(rawCode);

  if (rawCode === null || rawCode === undefined || !Number.isInteger(code)) {
    return {
      classification: 'still_pending_or_unknown',
      result_code: null,
      result_description:
        verification.data.ResultDesc || 'No final result code returned'
    };
  }

  if (code === 0) {
    return {
      classification: 'safaricom_reports_success',
      result_code: 0,
      result_description:
        verification.data.ResultDesc || 'Safaricom reports successful payment'
    };
  }

  if (TERMINAL_FAILURE_CODES.has(code)) {
    return {
      classification: 'safaricom_reports_terminal_failure',
      result_code: code,
      result_description:
        verification.data.ResultDesc || 'Safaricom reports terminal failure'
    };
  }

  return {
    classification: 'still_pending_or_unknown',
    result_code: code,
    result_description:
      verification.data.ResultDesc || 'Result code requires manual review'
  };
}

function createReadOnlyReconciliationHandler({
  getClient = getSupabaseClient,
  query = queryStkPush,
  now = () => new Date()
} = {}) {
  return async (req, res) => {
    res.setHeader?.('Cache-Control', 'no-store, max-age=0');
    res.setHeader?.('X-Content-Type-Options', 'nosniff');

    if (req.method !== 'GET') {
      return res.status(405).json({ error: 'Method not allowed' });
    }

    const expectedToken = process.env.MPESA_RECONCILIATION_TOKEN;
    const providedToken = req.params?.token || req.query?.token;

    if (!expectedToken || !safeTokenMatch(providedToken, expectedToken)) {
      return res.status(404).json({ error: 'Not found' });
    }

    const offset = Number(req.query?.offset || 0);
    const requestedLimit = Number(req.query?.limit || 2);

    if (
      !Number.isInteger(offset) ||
      offset < 0 ||
      !Number.isInteger(requestedLimit) ||
      requestedLimit < 1 ||
      requestedLimit > 10
    ) {
      return res.status(400).json({
        error: 'Use a non-negative offset and a limit between 1 and 10'
      });
    }

    try {
      const client = getClient();

      if (!client) {
        return res.status(503).json({
          error: 'Payment reconciliation is not configured'
        });
      }

      const cutoff = new Date(
        now().getTime() - 24 * 60 * 60 * 1000
      ).toISOString();

      const { data: payments, error } = await client
        .from('vp_payments')
        .select(
          'id,amount_kes,minutes,status,created_at,merchant_request_id,checkout_request_id'
        )
        .eq('status', 'pending')
        .lt('created_at', cutoff)
        .not('checkout_request_id', 'is', null)
        .order('created_at', { ascending: true })
        .range(offset, offset + requestedLimit - 1);

      if (error) throw error;

      const results = await Promise.all(
        (payments || []).map(async payment => {
          const base = {
            payment_id: payment.id,
            amount_kes: Number(payment.amount_kes),
            minutes: Number(payment.minutes),
            created_at: payment.created_at,
            checkout_request_id: payment.checkout_request_id
          };

          try {
            const verification = await query({
              checkoutRequestId: payment.checkout_request_id
            });

            return {
              ...base,
              ...classifyResult(verification, payment)
            };
          } catch (error) {
            return {
              ...base,
              classification: 'query_error',
              result_code: null,
              result_description: 'Safaricom query could not be completed'
            };
          }
        })
      );

      return res.status(200).json({
        read_only: true,
        cutoff,
        offset,
        returned: results.length,
        next_offset:
          results.length === requestedLimit
            ? offset + results.length
            : null,
        results
      });
    } catch (error) {
      console.error(
        'Read-only M-Pesa reconciliation failed:',
        error.message
      );

      return res.status(500).json({
        error: 'Could not complete payment reconciliation'
      });
    }
  };
}

module.exports = createReadOnlyReconciliationHandler();
module.exports.createReadOnlyReconciliationHandler =
  createReadOnlyReconciliationHandler;
module.exports.classifyResult = classifyResult;
