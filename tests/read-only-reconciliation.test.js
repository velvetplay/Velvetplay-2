'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  createReadOnlyReconciliationHandler,
  classifyResult
} = require('../api/internal/reconcile/[token]');

function responseRecorder() {
  return {
    code: null,
    headers: {},
    payload: null,
    status(code) {
      this.code = code;
      return this;
    },
    setHeader(name, value) {
      this.headers[name] = value;
    },
    json(payload) {
      this.payload = payload;
      return this;
    }
  };
}

test('reconciliation endpoint rejects missing or invalid token', async () => {
  process.env.MPESA_RECONCILIATION_TOKEN = 'a'.repeat(64);
  const handler = createReadOnlyReconciliationHandler();
  const res = responseRecorder();

  await handler({ method: 'GET', params: { token: 'wrong' }, query: {} }, res);

  assert.equal(res.code, 404);
  assert.deepEqual(res.payload, { error: 'Not found' });
});

test('reconciliation endpoint only allows batches of at most two', async () => {
  process.env.MPESA_RECONCILIATION_TOKEN = 'b'.repeat(64);
  const handler = createReadOnlyReconciliationHandler();
  const res = responseRecorder();

  await handler({
    method: 'GET',
    params: { token: 'b'.repeat(64) },
    query: { limit: '11' }
  }, res);

  assert.equal(res.code, 400);
});

test('reconciliation performs only select queries and never mutates payment rows', async () => {
  process.env.MPESA_RECONCILIATION_TOKEN = 'c'.repeat(64);

  let selected = false;
  let queried = 0;
  const payment = {
    id: 'payment-1',
    amount_kes: 50,
    minutes: 15,
    status: 'pending',
    created_at: '2026-11-01T00:00:00.000Z',
    merchant_request_id: 'merchant-1',
    checkout_request_id: 'checkout-1'
  };

  const queryBuilder = {
    select() { return this; },
    eq() { return this; },
    lt() { return this; },
    not() { return this; },
    order() { return this; },
    range() {
      selected = true;
      return Promise.resolve({ data: [payment], error: null });
    }
  };

  const client = {
    from(table) {
      assert.equal(table, 'vp_payments');
      return queryBuilder;
    }
  };

  const handler = createReadOnlyReconciliationHandler({
    getClient: () => client,
    query: async ({ checkoutRequestId }) => {
      queried += 1;
      assert.equal(checkoutRequestId, 'checkout-1');
      return {
        ok: true,
        data: {
          CheckoutRequestID: 'checkout-1',
          MerchantRequestID: 'merchant-1',
          ResultCode: 0,
          ResultDesc: 'The service request is processed successfully'
        }
      };
    },
    now: () => new Date('2026-12-12T12:00:00.000Z')
  });

  const res = responseRecorder();

  await handler({
    method: 'GET',
    params: { token: 'c'.repeat(64) },
    query: { offset: '0', limit: '2' }
  }, res);

  assert.equal(selected, true);
  assert.equal(queried, 1);
  assert.equal(res.code, 200);
  assert.equal(res.payload.read_only, true);
  assert.equal(res.payload.results[0].classification, 'safaricom_reports_success');
  assert.equal(res.payload.results[0].result_code, 0);
  assert.equal('phone_number' in res.payload.results[0], false);
});

test('result classifier does not treat unknown codes as terminal failures', () => {
  const payment = {
    merchant_request_id: 'merchant-1',
    checkout_request_id: 'checkout-1'
  };

  assert.equal(
    classifyResult({
      ok: true,
      data: {
        CheckoutRequestID: 'checkout-1',
        MerchantRequestID: 'merchant-1',
        ResultCode: 9999
      }
    }, payment).classification,
    'still_pending_or_unknown'
  );
});

test('Safaricom transaction-not-found is not classified as a payment failure', () => {
  const payment = {
    merchant_request_id: 'merchant-1',
    checkout_request_id: 'checkout-1'
  };

  const result = classifyResult({
    ok: true,
    data: { errorMessage: 'The transaction does not Exist' }
  }, payment);

  assert.equal(result.classification, 'safaricom_transaction_not_found');
  assert.equal(result.result_code, null);
});
