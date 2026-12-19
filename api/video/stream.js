"use strict";

const { Readable, Transform } = require("stream");
const {
  DEFAULT_CHUNK_SIZE,
  parseByteRange,
  parseContentRange,
  parseUnsatisfiedContentRange,
  fetchGoogleResponse,
  parseGoogleDriveConfirmationForm,
  readLimitedResponseText,
  cancelBody
} = require("../../lib/drive-video");

const DRIVE_ID_PATTERN = /^[A-Za-z0-9_-]{10,100}$/;
const RESOURCE_KEY_PATTERN = /^[A-Za-z0-9_-]{1,256}$/;
const CHUNK_SIZE = DEFAULT_CHUNK_SIZE;
const UPSTREAM_TIMEOUT_MS = 20000;

const ALLOWED_DRIVE_IDS = Object.freeze([
  "1DsqRtLv-NegxIe_PVFRsU75UTwOLYZF-",
  "1-C5FoZRxG1D-rDlfl8Nxmdyf6bfUt0Al",
  "1kHj7Na9WSCfoUVsGTsY5dTx7eCEHsCDc",
  "1FpqOYUb9ehtqe0Z2GekufSeRK2O5MBb5",
  "1Fh4__Ot1kqglf8T-yGrCLlr-6-7CoPva"
]);

function getAllowedDriveIds() {
  return new Set(ALLOWED_DRIVE_IDS);
}

function sendJson(res, statusCode, payload) {
  if (typeof res.status === "function" && typeof res.json === "function") {
    return res.status(statusCode).json(payload);
  }
  res.statusCode = statusCode;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  return res.end(JSON.stringify(payload));
}

function makeDriveUrl(id, resourceKey) {
  const url = new URL("https://drive.usercontent.google.com/download");
  url.searchParams.set("id", id);
  url.searchParams.set("export", "download");
  url.searchParams.set("confirm", "t");
  if (resourceKey) url.searchParams.set("resourcekey", resourceKey);
  return url;
}

function validateUpstreamRange(response, requested) {
  const contentRange = parseContentRange(response.headers.get("content-range"));
  if (!contentRange || contentRange.start !== requested.start ||
      contentRange.end > requested.end) {
    return null;
  }

  const expectedLength = contentRange.end - contentRange.start + 1;
  const rawLength = response.headers.get("content-length");
  if (rawLength !== null) {
    const contentLength = Number(rawLength);
    if (!Number.isSafeInteger(contentLength) || contentLength !== expectedLength) {
      return null;
    }
  }
  return { ...contentRange, length: expectedLength };
}

function isPlayableContentType(value) {
  const type = String(value || "").split(";")[0].trim().toLowerCase();
  return type.startsWith("video/") ||
    type === "application/octet-stream" ||
    type === "application/binary";
}

function createDriveStreamHandler({
  fetchImpl = (...args) => fetch(...args),
  getAllowedIds = getAllowedDriveIds,
  chunkSize = CHUNK_SIZE,
  timeoutMs = UPSTREAM_TIMEOUT_MS
} = {}) {
  return async (req, res) => {
    if (req.method !== "GET" && req.method !== "HEAD") {
      return sendJson(res, 405, { error: "Method not allowed" });
    }

    const id = String(req.query?.id || "").trim();
    const resourceKey = String(req.query?.resourcekey || "").trim();
    if (!DRIVE_ID_PATTERN.test(id) || !getAllowedIds().has(id)) {
      return sendJson(res, 404, { error: "Video not found" });
    }
    if (resourceKey && !RESOURCE_KEY_PATTERN.test(resourceKey)) {
      return sendJson(res, 400, { error: "Invalid Google Drive resource key" });
    }

    let parsedRange;
    try {
      parsedRange = parseByteRange(
        req.headers && req.headers.range,
        chunkSize
      );
    } catch {
      return sendJson(res, 416, { error: "Invalid or unsupported byte range" });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    const abortOnDisconnect = () => {
      if (!res.writableEnded && !res.writableFinished) controller.abort();
    };
    if (typeof req.on === "function") req.on("aborted", abortOnDisconnect);
    if (typeof res.on === "function") res.on("close", abortOnDisconnect);

    const url = makeDriveUrl(id, resourceKey);
    const headers = {
      "User-Agent": "Mozilla/5.0 VelvetPlayVideo/1.0",
      "Accept": "video/*,application/octet-stream;q=0.9,*/*;q=0.1"
    };

    async function fetchRange(start, end) {
      headers.Range = "bytes=" + start + "-" + end;
      const options = {
        method: "GET",
        headers: { ...headers },
        signal: controller.signal
      };
      let response = await fetchGoogleResponse(fetchImpl, url, options);
      const contentType = response.headers.get("content-type") || "";
      if (contentType.toLowerCase().includes("text/html")) {
        const html = await readLimitedResponseText(response, 64 * 1024);
        const confirmationUrl = parseGoogleDriveConfirmationForm(
          html,
          url.toString(),
          id
        );
        if (!confirmationUrl) {
          throw new Error("Google Drive returned an unsupported confirmation page");
        }
        response = await fetchGoogleResponse(
          fetchImpl,
          confirmationUrl,
          options
        );
      }
      return response;
    }

    let upstream;
    let requested = parsedRange;

    try {
      if (parsedRange.suffix) {
        const probe = await fetchRange(0, 0);
        const probeRange = probe.status === 206
          ? parseContentRange(probe.headers.get("content-range"))
          : null;
        await cancelBody(probe);
        if (!probeRange || probeRange.start !== 0 || probeRange.end !== 0) {
          clearTimeout(timeout);
          return sendJson(res, 502, { error: "Google Drive could not confirm the video size" });
        }
        const count = Math.min(parsedRange.suffix, chunkSize, probeRange.total);
        requested = {
          start: probeRange.total - count,
          end: probeRange.total - 1,
          implicit: false
        };
      } else if (req.method === "HEAD" && parsedRange.implicit) {
        requested = { start: 0, end: 0, implicit: true };
      }

      upstream = await fetchRange(requested.start, requested.end);
    } catch (error) {
      clearTimeout(timeout);
      return sendJson(res, 502, {
        error: controller.signal.aborted
          ? "Google Drive request timed out"
          : "Google Drive could not be reached"
      });
    }

    if (upstream.status === 416) {
      const total = parseUnsatisfiedContentRange(upstream.headers.get("content-range"));
      await cancelBody(upstream);
      clearTimeout(timeout);
      res.statusCode = 416;
      if (total !== null) res.setHeader("Content-Range", "bytes */" + total);
      res.setHeader("Accept-Ranges", "bytes");
      return res.end();
    }

    if (upstream.status !== 206) {
      const status = upstream.status;
      await cancelBody(upstream);
      clearTimeout(timeout);
      return sendJson(res, 502, {
        error: status === 200
          ? "Google Drive ignored the byte-range request; full-file transfer was blocked"
          : "Google Drive did not return a partial video response"
      });
    }

    const validated = validateUpstreamRange(upstream, requested);
    const contentType = upstream.headers.get("content-type") || "";
    if (!validated || !isPlayableContentType(contentType)) {
      await cancelBody(upstream);
      clearTimeout(timeout);
      return sendJson(res, 502, {
        error: "Google Drive returned an invalid or non-video response"
      });
    }

    let sourceStream = null;
    if (req.method !== "HEAD" && upstream.body) {
      try {
        sourceStream = Readable.fromWeb(upstream.body);
      } catch {
        await cancelBody(upstream);
        clearTimeout(timeout);
        return sendJson(res, 502, { error: "Google Drive video stream was unavailable" });
      }
    }

    res.statusCode = 206;
    res.setHeader("Content-Type", contentType.toLowerCase().startsWith("video/")
      ? contentType
      : "video/mp4");
    res.setHeader("Accept-Ranges", "bytes");
    res.setHeader("Content-Disposition", "inline");
    res.setHeader("Cache-Control", "private, no-store, max-age=0");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Range",
      "bytes " + validated.start + "-" + validated.end + "/" + validated.total);
    res.setHeader("Content-Length", String(validated.length));

    for (const name of ["last-modified", "etag"]) {
      const value = upstream.headers.get(name);
      if (value) res.setHeader(name, value);
    }

    if (req.method === "HEAD" || !sourceStream) {
      await cancelBody(upstream);
      clearTimeout(timeout);
      return res.end();
    }

    let sent = 0;
    const limiter = new Transform({
      transform(chunk, encoding, callback) {
        const remaining = validated.length - sent;
        if (remaining <= 0) {
          sourceStream.unpipe(limiter);
          sourceStream.destroy();
          callback();
          queueMicrotask(() => limiter.end());
          return;
        }
        if (chunk.length > remaining) {
          sent += remaining;
          sourceStream.unpipe(limiter);
          sourceStream.destroy();
          callback(null, chunk.subarray(0, remaining));
          queueMicrotask(() => limiter.end());
          return;
        }
        sent += chunk.length;
        callback(null, chunk);
      },
      flush(callback) {
        if (sent !== validated.length) {
          callback(new Error("Google Drive returned an incomplete byte range"));
          return;
        }
        callback();
      }
    });

    const failStream = error => {
      clearTimeout(timeout);
      if (!res.writableEnded && typeof res.destroy === "function") res.destroy(error);
    };
    sourceStream.on("error", failStream);
    limiter.on("error", failStream);
    limiter.on("end", () => clearTimeout(timeout));
    res.on("close", () => {
      if (!res.writableEnded && !res.writableFinished) {
        controller.abort();
        sourceStream.destroy();
        limiter.destroy();
      }
    });
    sourceStream.pipe(limiter).pipe(res);
  };
}

module.exports = createDriveStreamHandler();
module.exports.createDriveStreamHandler = createDriveStreamHandler;
module.exports.getAllowedDriveIds = getAllowedDriveIds;
module.exports.ALLOWED_DRIVE_IDS = ALLOWED_DRIVE_IDS;
module.exports.CHUNK_SIZE = CHUNK_SIZE;
