const http = require('http');
const fs = require('fs');
const path = require('path');

const publicDir = path.join(__dirname, 'public');
const MAX_BODY_SIZE = 1024 * 1024;

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8'
};

function parseCookies(header) {
  const cookies = {};
  if (!header) return cookies;

  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0) continue;

    const key = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();

    if (!key) continue;

    try {
      cookies[key] = decodeURIComponent(value);
    } catch {
      // Ignore malformed cookies.
    }
  }

  return cookies;
}

async function readJsonBody(req) {
  const contentType = req.headers['content-type'] || '';

  if (req.body !== undefined) {
    if (!contentType.toLowerCase().includes('application/json')) {
      return {};
    }

    if (typeof req.body === 'string') {
      if (!req.body.trim()) return {};
      try {
        return JSON.parse(req.body);
      } catch {
        const error = new Error('Invalid JSON request body');
        error.statusCode = 400;
        throw error;
      }
    }

    if (Buffer.isBuffer(req.body)) {
      if (!req.body.length) return {};
      try {
        return JSON.parse(req.body.toString('utf8'));
      } catch {
        const error = new Error('Invalid JSON request body');
        error.statusCode = 400;
        throw error;
      }
    }

    return req.body || {};
  }

  const contentLength = Number(req.headers['content-length'] || 0);

  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_SIZE) {
    req.resume();
    const error = new Error('Request body too large');
    error.statusCode = 413;
    throw error;
  }

  const chunks = [];
  let totalSize = 0;

  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalSize += buffer.length;

    if (totalSize > MAX_BODY_SIZE) {
      const error = new Error('Request body too large');
      error.statusCode = 413;
      throw error;
    }

    chunks.push(buffer);
  }

  if (!contentType.toLowerCase().includes('application/json')) {
    return {};
  }

  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw.trim()) return {};

  try {
    return JSON.parse(raw);
  } catch {
    const error = new Error('Invalid JSON request body');
    error.statusCode = 400;
    throw error;
  }
}

function createResponse(res) {
  const response = {
    status(code) {
      res.statusCode = code;
      return this;
    },

    json(payload) {
      if (res.writableEnded) return;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify(payload));
    },

    send(payload) {
      if (res.writableEnded) return;

      if (typeof payload === 'string') {
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end(payload);
        return;
      }

      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify(payload));
    },

    end() {
      if (!res.writableEnded) res.end();
    },

    setHeader(name, value) {
      res.setHeader(name, value);
    }
  };

  Object.defineProperty(response, 'statusCode', {
    get() {
      return res.statusCode;
    },
    set(value) {
      res.statusCode = value;
    }
  });

  return response;
}

function isInsideDirectory(parent, target) {
  const relative = path.relative(parent, target);

  return (
    relative === '' ||
    (
      relative !== '..' &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative)
    )
  );
}

function sendError(res, statusCode, message) {
  if (res.writableEnded) return;

  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify({ error: message }));
}

async function serveStaticFile(res, pathname) {
  const safePath = pathname === '/' ? 'index.html' : pathname.slice(1);

  if (safePath.includes('\0')) {
    res.statusCode = 400;
    res.end('Bad request');
    return;
  }

  const requestedPath = path.resolve(publicDir, safePath);

  if (!isInsideDirectory(publicDir, requestedPath)) {
    res.statusCode = 403;
    res.end('Forbidden');
    return;
  }

  let rootRealPath;

  try {
    rootRealPath = await fs.promises.realpath(publicDir);
  } catch (error) {
    console.error('Public directory error:', error);
    res.statusCode = 500;
    res.end('Server configuration error');
    return;
  }

  let filePath = requestedPath;

  try {
    filePath = await fs.promises.realpath(requestedPath);

    if (!isInsideDirectory(rootRealPath, filePath)) {
      res.statusCode = 403;
      res.end('Forbidden');
      return;
    }

    const stats = await fs.promises.stat(filePath);

    if (!stats.isFile()) {
      throw new Error('Not a file');
    }
  } catch {
    // Missing versioned assets must return 404, not the homepage HTML.
    // Returning HTML with a 200 status makes broken JS/CSS URLs look successful
    // and causes confusing browser parse errors.
    if (path.extname(safePath)) {
      res.statusCode = 404;
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.end('Not found');
      return;
    }

    filePath = path.join(rootRealPath, 'index.html');

    try {
      filePath = await fs.promises.realpath(filePath);

      if (!isInsideDirectory(rootRealPath, filePath)) {
        res.statusCode = 500;
        res.end('Server configuration error');
        return;
      }

      const fallbackStats = await fs.promises.stat(filePath);

      if (!fallbackStats.isFile()) {
        throw new Error('Fallback is not a file');
      }
    } catch (error) {
      console.error('Static fallback error:', error);
      res.statusCode = 404;
      res.end('Not found');
      return;
    }
  }

  const ext = path.extname(filePath).toLowerCase();

  res.statusCode = 200;
  res.setHeader(
    'Content-Type',
    mimeTypes[ext] || 'application/octet-stream'
  );

  const stream = fs.createReadStream(filePath);

  stream.on('error', (error) => {
    console.error('Static file read error:', error);

    if (!res.headersSent) {
      sendError(res, 500, 'Unable to read file');
    } else if (!res.writableEnded) {
      res.destroy(error);
    }
  });

  stream.pipe(res);
}

async function routeRequest(req, res) {
  let url;
  let pathname;

  try {
    url = new URL(req.url, 'http://localhost');
    pathname = decodeURIComponent(url.pathname);
  } catch {
    res.statusCode = 400;
    res.end('Bad request');
    return;
  }

  req.query = Object.fromEntries(url.searchParams.entries());
  req.cookies = parseCookies(req.headers.cookie || '');
  req.body = ['GET', 'HEAD'].includes(req.method)
    ? {}
    : await readJsonBody(req);

  const routeMap = {
    '/api/session': require('./api/session.js'),
    '/api/me': require('./api/me.js'),
    '/api/video/usage': require('./api/video/usage.js'),

    '/api/payments/stk': require('./api/payments/stk.js')
  };

  // The video endpoint pipes a Node/Web stream directly to the response.
  // Do not wrap the native response in the JSON helper used by other API routes.
  if (pathname === '/api/video/stream') {
    return require('./api/video/stream.js')(req, res);
  }

  // Keep the redirect handler compatible with both Vercel and the local Node server.
  if (pathname === '/api/video/redirect') {
    return require('./api/video/redirect.js')(req, createResponse(res));
  }

  if (routeMap[pathname]) {
    return routeMap[pathname](req, createResponse(res));
  }

  if (pathname === '/api/payments/callback') {
    return require('./api/payments/callback.js')(
      req,
      createResponse(res)
    );
  }

  const paymentMatch = pathname.match(/^\/api\/payments\/([^/]+)$/);

  if (paymentMatch) {
    req.params = { id: paymentMatch[1] };
    req.query = {
      ...req.query,
      id: paymentMatch[1]
    };

    return require('./api/payments/[id].js')(
      req,
      createResponse(res)
    );
  }

  // Retired internal routes must not fall through to the homepage.
  if (pathname.startsWith('/api/internal/reconcile/')) {
    return sendError(res, 404, 'Not found');
  }

  return serveStaticFile(res, pathname);
}

async function handler(req, res) {
  try {
    await routeRequest(req, res);
  } catch (error) {
    if (error.statusCode === 413) {
      sendError(res, 413, 'Request body too large');
      return;
    }

    if (error.statusCode === 400) {
      sendError(res, 400, 'Invalid request');
      return;
    }

    console.error('Unhandled server error:', error);
    sendError(res, 500, 'Internal server error');
  }
}

function createServer() {
  return http.createServer(handler);
}

if (require.main === module) {
  const port = process.env.PORT || 3000;

  createServer().listen(port, () => {
    console.log(`VelvetPlay is running at http://localhost:${port}`);
  });
}

module.exports = handler;
module.exports.createServer = createServer;
module.exports.routeRequest = routeRequest;
