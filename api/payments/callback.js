const store = require('../../lib/supabase');

const {
  queryStkPush,
  isSuccessfulStkQuery,
  callbackMatchesPayment,
  getCallbackReceipt
} = require('../../lib/daraja');

const TERMINAL_FAILURE_CODES = new Set([
  1, 1001, 1019, 1032, 1037, 2001
]);

function accepted(res) {
  return res.status(200).json({
    ResultCode: 0,
    ResultDesc: 'Accepted'
  });
}

function queryMatchesPayment(verification, payment) {
  if (
    verification?.ok !== true ||
    verification?.data?.CheckoutRequestID !==
      payment.checkout_request_id
  ) {
    return false;
  }

  const returnedMerchantId =
    verification.data.MerchantRequestID;

  if (
    payment.merchant_request_id &&
    returnedMerchantId &&
    returnedMerchantId !== payment.merchant_request_id
  ) {
    return false;
  }

  return true;
}

function createCallbackHandler({
  db = store,
  query = queryStkPush
} = {}) {
  return async (req, res) => {
    try {
      if (req.method !== 'POST') {
        return res.status(405).json({
          ResultCode: 1,
          ResultDesc: 'Method not allowed'
        });
      }

      const callback = req.body?.Body?.stkCallback;
      const checkoutRequestId = callback?.CheckoutRequestID;

      if (
        !checkoutRequestId ||
        callback.ResultCode === null ||
        callback.ResultCode === undefined ||
        !Number.isInteger(Number(callback.ResultCode))
      ) {
        return res.status(400).json({
          ResultCode: 1,
          ResultDesc: 'Invalid callback'
        });
      }

      const payment = await db.getPaymentByCheckoutRequestId(
        checkoutRequestId
      );

      if (!payment) {
        return accepted(res);
      }

      if (Number(callback.ResultCode) === 0) {
        // First validate the callback's transaction details against the
        // payment created by our server.
        if (!callbackMatchesPayment(callback, payment)) {
          console.error(
            'M-Pesa success callback did not match payment:',
            checkoutRequestId
          );
          return accepted(res);
        }

        // A callback is not, by itself, sufficient authority to credit the
        // wallet. Independently confirm success with Safaricom for the same
        // CheckoutRequestID before invoking the atomic credit RPC.
        let verification;

        try {
          verification = await query({ checkoutRequestId });
        } catch (error) {
          console.error(
            'M-Pesa success callback verification failed:',
            error.message
          );
          return res.status(502).json({
            ResultCode: 1,
            ResultDesc: 'Payment verification is temporarily unavailable'
          });
        }

        if (
          !queryMatchesPayment(verification, payment) ||
          !isSuccessfulStkQuery(verification, checkoutRequestId)
        ) {
          return res.status(502).json({
            ResultCode: 1,
            ResultDesc: 'Payment success could not be independently verified'
          });
        }

        const result = await db.confirmPayment(
          checkoutRequestId,
          getCallbackReceipt(callback),
          callback.ResultDesc || 'Payment confirmed by Safaricom callback and STK Query',
          req.body
        );

        if (result?.status !== 'paid') {
          return res.status(503).json({
            ResultCode: 1,
            ResultDesc: 'Payment confirmation is pending'
          });
        }

        return accepted(res);
      }

      // For failures, retain independent Safaricom verification before
      // changing a pending payment to failed.
      let verification;

      try {
        verification = await query({ checkoutRequestId });
      } catch (error) {
        console.error(
          'M-Pesa failure callback verification failed:',
          error.message
        );
        return res.status(502).json({
          ResultCode: 1,
          ResultDesc: 'Payment verification is temporarily unavailable'
        });
      }

      if (!queryMatchesPayment(verification, payment)) {
        return res.status(502).json({
          ResultCode: 1,
          ResultDesc: 'Payment verification is unavailable'
        });
      }

      const rawQueryCode = verification?.data?.ResultCode;
      const queryCode = Number(rawQueryCode);

      if (
        rawQueryCode === null ||
        rawQueryCode === undefined ||
        !Number.isInteger(queryCode)
      ) {
        return res.status(502).json({
          ResultCode: 1,
          ResultDesc: 'Payment result is not yet final'
        });
      }

      if (isSuccessfulStkQuery(verification, checkoutRequestId)) {
        return accepted(res);
      }

      if (!TERMINAL_FAILURE_CODES.has(queryCode)) {
        return res.status(502).json({
          ResultCode: 1,
          ResultDesc: 'Payment result is not yet final'
        });
      }

      if (payment.status === 'paid') {
        return accepted(res);
      }

      if (payment.status === 'pending') {
        await db.failPayment(
          checkoutRequestId,
          queryCode,
          verification.data.ResultDesc ||
            callback.ResultDesc ||
            'Payment failed',
          req.body
        );
      }

      return accepted(res);
    } catch (error) {
      console.error('M-Pesa callback processing failed:', error);

      return res.status(500).json({
        ResultCode: 1,
        ResultDesc: 'Callback processing failed'
      });
    }
  };
}

module.exports = createCallbackHandler();
module.exports.createCallbackHandler = createCallbackHandler;
