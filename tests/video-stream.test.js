const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter, once } = require('node:events');
const { Writable } = require('node:stream');

const {
  createDriveStreamHandler,
  getAllowedDriveIds
} = require('../api/video/stream');

function makeResponse() {
  const chunks = [];
  const response = new Writable({
    write(chunk, encoding, callback) {
      chunks.push(Buffer.from(chunk));
      callback();
    }
  });
  response.headers = {};
  response.setHeader = (name, value) => {
    response.headers[name.toLowerCase()] = value;
  };
  response.bodyText = () => Buffer.concat(chunks).toString('utf8');
  return response;
}

test('Google Drive allowlist includes every configured creator video ID', () => {
  const catalog = require('node:fs').readFileSync(
    require('node:path').join(__dirname, '..', 'public', 'assets', 'catalog.js'),
    'utf8'
  );
  const configuredIds = new Set();
  const patterns = [
    /drive\.google\.com\/[^"'\s]*?[?&]id=([A-Za-z0-9_-]{10,100})/g,
    /drive\.google\.com\/file\/d\/([A-Za-z0-9_-]{10,100})/g,
    /drive\.usercontent\.google\.com\/download\?id=([A-Za-z0-9_-]{10,100})/g
  ];
  for (const pattern of patterns) {
    for (const match of catalog.matchAll(pattern)) configuredIds.add(match[1]);
  }

  for (const id of configuredIds) {
    assert.ok(getAllowedDriveIds().has(id), `Missing Drive ID ${id} from stream allowlist`);
  }
});

test('Google Drive stream forwards byte ranges and streams video inline', async () => {
  let requestedUrl;
  let requestedOptions;
  const payload = Buffer.from('video-range-payload!');
  const handler = createDriveStreamHandler({
    getAllowedIds: () => new Set(['1-C5FoZRxG1D-rDlfl8Nxmdyf6bfUt0Al']),
    fetchImpl: async (url, options) => {
      requestedUrl = url;
      requestedOptions = options;
      return new Response(payload, {
        status: 206,
        headers: {
          'Content-Type': 'video/mp4',
          'Content-Length': String(payload.length),
          'Content-Range': `bytes 100-119/1000`,
          'Accept-Ranges': 'bytes'
        }
      });
    }
  });

  const req = new EventEmitter();
  req.method = 'GET';
  req.query = { id: '1-C5FoZRxG1D-rDlfl8Nxmdyf6bfUt0Al' };
  req.headers = { range: 'bytes=100-119' };
  const res = makeResponse();
  const finished = once(res, 'finish');

  await handler(req, res);
  await finished;

  assert.equal(requestedUrl.hostname, 'drive.usercontent.google.com');
  assert.equal(requestedUrl.searchParams.get('id'), req.query.id);
  assert.equal(requestedOptions.headers.Range, 'bytes=100-119');
  assert.equal(res.statusCode, 206);
  assert.equal(res.headers['content-type'], 'video/mp4');
  assert.equal(res.headers['content-disposition'], 'inline');
  assert.equal(res.headers['content-range'], 'bytes 100-119/1000');
  assert.equal(res.bodyText(), payload.toString('utf8'));
});

test('Google Drive stream rejects IDs not present in the allowlist without fetching', async () => {
  let fetchCalls = 0;
  const handler = createDriveStreamHandler({
    getAllowedIds: () => new Set(['allowed-drive-file-id']),
    fetchImpl: async () => {
      fetchCalls += 1;
      throw new Error('Must not fetch an unapproved ID');
    }
  });
  const req = { method: 'GET', query: { id: 'other-drive-file-id' }, headers: {} };
  const res = {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(value) {
      this.body = value;
      return this;
    }
  };

  await handler(req, res);

  assert.equal(res.statusCode, 404);
  assert.deepEqual(res.body, { error: 'Video not found' });
  assert.equal(fetchCalls, 0);
});


test('Google Drive stream forwards valid resource keys to the upstream request', async () => {
  let requestedUrl;
  const payload = Buffer.from('resource-key-video');
  const handler = createDriveStreamHandler({
    getAllowedIds: () => new Set(['1-C5FoZRxG1D-rDlfl8Nxmdyf6bfUt0Al']),
    fetchImpl: async url => {
      requestedUrl = url;
      return new Response(payload, {
        status: 206,
        headers: {
          'Content-Type': 'video/mp4',
          'Content-Length': String(payload.length),
          'Content-Range': 'bytes 0-17/100',
          'Accept-Ranges': 'bytes'
        }
      });
    }
  });

  const req = new EventEmitter();
  req.method = 'GET';
  req.query = {
    id: '1-C5FoZRxG1D-rDlfl8Nxmdyf6bfUt0Al',
    resourcekey: 'valid_resource-key'
  };
  req.headers = { range: 'bytes=0-17' };
  const res = makeResponse();
  const finished = once(res, 'finish');

  await handler(req, res);
  await finished;

  assert.equal(requestedUrl.searchParams.get('resourcekey'), 'valid_resource-key');
  assert.equal(res.statusCode, 206);
  assert.equal(res.bodyText(), payload.toString('utf8'));
});

test('Google Drive stream rejects malformed resource keys without fetching', async () => {
  let fetchCalls = 0;
  const handler = createDriveStreamHandler({
    getAllowedIds: () => new Set(['1-C5FoZRxG1D-rDlfl8Nxmdyf6bfUt0Al']),
    fetchImpl: async () => {
      fetchCalls += 1;
      throw new Error('Must not fetch an invalid resource key');
    }
  });
  const req = new EventEmitter();
  req.method = 'GET';
  req.query = {
    id: '1-C5FoZRxG1D-rDlfl8Nxmdyf6bfUt0Al',
    resourcekey: 'invalid resource key'
  };
  req.headers = {};
  const res = {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(value) {
      this.body = value;
      return this;
    }
  };

  await handler(req, res);

  assert.equal(res.statusCode, 400);
  assert.deepEqual(res.body, { error: 'Invalid Google Drive resource key' });
  assert.equal(fetchCalls, 0);
});


test('missing Range is converted to a bounded first chunk instead of a full-file request', async () => {
  let upstreamRange;
  const payload = Buffer.from('first');
  const handler = createDriveStreamHandler({
    getAllowedIds: () => new Set(['1-C5FoZRxG1D-rDlfl8Nxmdyf6bfUt0Al']),
    fetchImpl: async (url, options) => {
      upstreamRange = options.headers.Range;
      return new Response(payload, {
        status: 206,
        headers: {
          'Content-Type': 'video/mp4',
          'Content-Length': String(payload.length),
          'Content-Range': 'bytes 0-4/1000'
        }
      });
    }
  });
  const req = new EventEmitter();
  req.method = 'GET';
  req.query = { id: '1-C5FoZRxG1D-rDlfl8Nxmdyf6bfUt0Al' };
  req.headers = {};
  const res = makeResponse();
  const finished = once(res, 'finish');

  await handler(req, res);
  await finished;

  assert.equal(upstreamRange, 'bytes=0-1048575');
  assert.equal(res.statusCode, 206);
  assert.equal(res.headers['content-range'], 'bytes 0-4/1000');
  assert.equal(res.bodyText(), 'first');
});

test('malformed or multi-range requests are rejected before contacting Drive', async () => {
  let fetchCalls = 0;
  const handler = createDriveStreamHandler({
    getAllowedIds: () => new Set(['1-C5FoZRxG1D-rDlfl8Nxmdyf6bfUt0Al']),
    fetchImpl: async () => {
      fetchCalls += 1;
      throw new Error('Drive must not be contacted');
    }
  });
  const req = new EventEmitter();
  req.method = 'GET';
  req.query = { id: '1-C5FoZRxG1D-rDlfl8Nxmdyf6bfUt0Al' };
  req.headers = { range: 'bytes=0-10,20-30' };
  const res = makeResponse();
  const finished = once(res, 'finish');

  await handler(req, res);
  await finished;

  assert.equal(res.statusCode, 416);
  assert.equal(fetchCalls, 0);
});

test('an upstream that ignores Range and returns 200 is never streamed', async () => {
  let canceled = false;
  const handler = createDriveStreamHandler({
    getAllowedIds: () => new Set(['1-C5FoZRxG1D-rDlfl8Nxmdyf6bfUt0Al']),
    fetchImpl: async () => ({
      status: 200,
      ok: true,
      headers: new Headers({ 'Content-Type': 'video/mp4' }),
      body: { cancel: async () => { canceled = true; } }
    })
  });
  const req = new EventEmitter();
  req.method = 'GET';
  req.query = { id: '1-C5FoZRxG1D-rDlfl8Nxmdyf6bfUt0Al' };
  req.headers = { range: 'bytes=0-10' };
  const res = makeResponse();
  const finished = once(res, 'finish');

  await handler(req, res);
  await finished;

  assert.equal(res.statusCode, 502);
  assert.equal(canceled, true);
  assert.equal(res.bodyText().includes('Google Drive ignored'), true);
});

test('an upstream 206 with a mismatched Content-Range is rejected', async () => {
  let canceled = false;
  const handler = createDriveStreamHandler({
    getAllowedIds: () => new Set(['1-C5FoZRxG1D-rDlfl8Nxmdyf6bfUt0Al']),
    fetchImpl: async () => ({
      status: 206,
      ok: true,
      headers: new Headers({
        'Content-Type': 'video/mp4',
        'Content-Range': 'bytes 101-110/1000'
      }),
      body: { cancel: async () => { canceled = true; } }
    })
  });
  const req = new EventEmitter();
  req.method = 'GET';
  req.query = { id: '1-C5FoZRxG1D-rDlfl8Nxmdyf6bfUt0Al' };
  req.headers = { range: 'bytes=100-110' };
  const res = makeResponse();
  const finished = once(res, 'finish');

  await handler(req, res);
  await finished;

  assert.equal(res.statusCode, 502);
  assert.equal(canceled, true);
});


test('Drive confirmation HTML is parsed safely before a bounded video range is streamed', async () => {
  let calls = 0;
  let confirmationUrl;
  let upstreamRange;
  const id = '1-C5FoZRxG1D-rDlfl8Nxmdyf6bfUt0Al';
  const html = '<form action="/download" method="get">' +
    '<input type="hidden" name="id" value="' + id + '">' +
    '<input type="hidden" name="confirm" value="confirmation-token">' +
    '</form>';
  const payload = Buffer.from('video');
  const handler = createDriveStreamHandler({
    getAllowedIds: () => new Set([id]),
    fetchImpl: async (url, options) => {
      calls += 1;
      upstreamRange = options.headers.Range;
      if (calls === 1) {
        return new Response(html, {
          status: 200,
          headers: { 'Content-Type': 'text/html; charset=utf-8' }
        });
      }
      confirmationUrl = url.toString();
      return new Response(payload, {
        status: 206,
        headers: {
          'Content-Type': 'video/mp4',
          'Content-Length': String(payload.length),
          'Content-Range': 'bytes 0-4/1000'
        }
      });
    }
  });
  const req = new EventEmitter();
  req.method = 'GET';
  req.query = { id };
  req.headers = {};
  const res = makeResponse();
  const finished = once(res, 'finish');

  await handler(req, res);
  await finished;

  assert.equal(calls, 2);
  assert.equal(new URL(confirmationUrl).searchParams.get('confirm'), 'confirmation-token');
  assert.equal(upstreamRange, 'bytes=0-1048575');
  assert.equal(res.statusCode, 206);
  assert.equal(res.bodyText(), 'video');
});


test('proxy never forwards more bytes than the validated Content-Range', async () => {
  const id = '1-C5FoZRxG1D-rDlfl8Nxmdyf6bfUt0Al';
  const handler = createDriveStreamHandler({
    getAllowedIds: () => new Set([id]),
    fetchImpl: async () => new Response(Buffer.from('0123456789'), {
      status: 206,
      headers: {
        'Content-Type': 'video/mp4',
        'Content-Length': '5',
        'Content-Range': 'bytes 0-4/1000'
      }
    })
  });
  const req = new EventEmitter();
  req.method = 'GET';
  req.query = { id };
  req.headers = { range: 'bytes=0-4' };
  const res = makeResponse();
  const finished = once(res, 'finish');

  await handler(req, res);
  await finished;

  assert.equal(res.statusCode, 206);
  assert.equal(res.headers['content-length'], '5');
  assert.equal(res.bodyText(), '01234');
});
