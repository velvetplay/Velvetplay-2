
test('payment package creation uses verified database columns and server-owned price mapping', async () => {
  const previous = Object.fromEntries(
    [
      'MPESA_ENVIRONMENT',
      'MPESA_TILL_NUMBER',
      'MPESA_SHORTCODE',
      'MPESA_CALLBACK_URL',
      'MPESA_PASSKEY'
    ].map((key) => [key, process.env[key]])
  );

  Object.assign(process.env, {
    MPESA_ENVIRONMENT: 'production',
    MPESA_SHORTCODE: '8417067',
    MPESA_TILL_NUMBER: '6918611',
    MPESA_CALLBACK_URL: 'https://example.test/api/payments/callback',
    MPESA_PASSKEY: 'test-passkey'
  });

  const inserted = [];
  let stkCalls = 0;

  const db = {
    getMemberBySessionToken: async () => member,
    createPayment: async (row) => inserted.push(row),
    attachCheckoutRequest: async () => {},
    markPaymentRequestFailed: async () => {}
  };

  const handler = createStkHandler({
    db,
    tokenProvider: async () => 'test-token',
    fetchImpl: async () => {
      stkCalls += 1;

      return {
        ok: true,
        json: async () => ({
          CheckoutRequestID: payment.checkout_request_id,
          MerchantRequestID: 'merchant-1'
        })
      };
    }
  });

  try {
    // KSh 50 / 15 minutes.
    const fifteenMinutePackage = makeResponse();

    await handler(
      {
        method: 'POST',
        cookies: { vp_session: 'opaque-session-token' },
        body: {
          phone: '0712345678',
          amount: 50,
          minutes: 15
        }
      },
      fifteenMinutePackage
    );

    assert.equal(fifteenMinutePackage.statusCode, 200);
    assert.equal(stkCalls, 1);
    assert.equal(inserted.length, 1);
    assert.equal(inserted[0].amount_kes, 50);
    assert.equal(inserted[0].minutes, 15);
    assert.equal(inserted[0].seconds_credited, 900);
    assert.equal(inserted[0].phone_number, '254712345678');

    // KSh 100 / 35 minutes.
    const existingPackage = makeResponse();

    await handler(
      {
        method: 'POST',
        cookies: { vp_session: 'opaque-session-token' },
        body: {
          phone: '0712345678',
          amount: 100,
          minutes: 35
        }
      },
      existingPackage
    );

    assert.equal(existingPackage.statusCode, 200);
    assert.equal(stkCalls, 2);
    assert.equal(inserted.length, 2);

    assert.deepEqual(
      Object.keys(inserted[1]).sort(),
      [
        'amount_kes',
        'id',
        'member_id',
        'minutes',
        'phone_number',
        'seconds_credited'
      ].sort()
    );

    assert.equal(inserted[1].amount_kes, 100);
    assert.equal(inserted[1].minutes, 35);
    assert.equal(inserted[1].phone_number, '254712345678');
    assert.equal(inserted[1].seconds_credited, 2100);
    assert.equal('session_id' in inserted[1], false);

    // Reject a price that does not match the selected package.
    const mismatch = makeResponse();

    await handler(
      {
        method: 'POST',
        cookies: { vp_session: 'opaque-session-token' },
        body: {
          phone: '0712345678',
          amount: 200,
          minutes: 35
        }
      },
      mismatch
    );

    assert.equal(mismatch.statusCode, 400);
    assert.equal(inserted.length, 2);
    assert.equal(stkCalls, 2);

    // Reject an unsupported package.
    const unsupported = makeResponse();

    await handler(
      {
        method: 'POST',
        cookies: { vp_session: 'opaque-session-token' },
        body: {
          phone: '0712345678',
          amount: 999,
          minutes: 99
        }
      },
      unsupported
    );

    assert.equal(unsupported.statusCode, 400);
    assert.equal(unsupported.body.error, 'Unsupported package');
    assert.equal(inserted.length, 2);
    assert.equal(stkCalls, 2);
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  }
});
