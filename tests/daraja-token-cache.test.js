const test = require('node:test');
const assert = require('node:assert/strict');

const { getDarajaToken } = require('../lib/daraja');

test('reuses a valid Daraja OAuth token and coalesces concurrent requests', async () => {
  const envKeys = [
    'MPESA_ENVIRONMENT',
    'MPESA_CONSUMER_KEY',
    'MPESA_CONSUMER_SECRET'
  ];
  const previousEnv = Object.fromEntries(
    envKeys.map(key => [key, process.env[key]])
  );
  const originalFetch = global.fetch;
  const originalNow = Date.now;

  let now = 1_000_000;
  let requests = 0;

  Object.assign(process.env, {
    MPESA_ENVIRONMENT: 'production',
    MPESA_CONSUMER_KEY: 'test-consumer-key',
    MPESA_CONSUMER_SECRET: 'test-consumer-secret'
  });

  Date.now = () => now;
  global.fetch = async () => {
    requests += 1;
    return {
      ok: true,
      json: async () => ({
        access_token: `test-token-${requests}`,
        expires_in: '120'
      })
    };
  };

  try {
    const [first, concurrent] = await Promise.all([
      getDarajaToken(),
      getDarajaToken()
    ]);

    assert.equal(first, 'test-token-1');
    assert.equal(concurrent, first);
    assert.equal(requests, 1);
    assert.equal(await getDarajaToken(), first);
    assert.equal(requests, 1);

    now += 61_000;

    assert.equal(await getDarajaToken(), 'test-token-2');
    assert.equal(requests, 2);
  } finally {
    global.fetch = originalFetch;
    Date.now = originalNow;

    for (const [key, value] of Object.entries(previousEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
