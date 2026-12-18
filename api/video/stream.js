"use strict";

const { Readable } = require("stream");

const DRIVE_ID_PATTERN = /^[A-Za-z0-9_-]{10,100}$/;

// Keep this allowlist in sync with creatorVideoUrls in public/assets/catalog.js.
// It is deliberately local to the function so Vercel does not need to bundle
// or read a public asset at runtime.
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

function createDriveStreamHandler({
  fetchImpl = (...args) => fetch(...args),
  getAllowedIds = getAllowedDriveIds
} = {}) {
  return async (req, res) => {
    if (req.method !== "GET" && req.method !== "HEAD") {
      return res.status(405).json({ error: "Method not allowed" });
    }

    const id = String(req.query?.id || "").trim();
    const resourceKey = String(req.query?.resourcekey || "").trim();
    if (!DRIVE_ID_PATTERN.test(id) || !getAllowedIds().has(id)) {
      return res.status(404).json({ error: "Video not found" });
    }
    if (resourceKey && !/^[A-Za-z0-9_-]{1,256}$/.test(resourceKey)) {
      return res.status(400).json({ error: "Invalid Google Drive resource key" });
    }

    const upstreamUrl = new URL("https://drive.usercontent.google.com/download");
    upstreamUrl.searchParams.set("id", id);
    upstreamUrl.searchParams.set("export", "download");
    upstreamUrl.searchParams.set("confirm", "t");
    if (resourceKey) upstreamUrl.searchParams.set("resourcekey", resourceKey);

    const headers = { "User-Agent": "Mozilla/5.0 VelvetPlayVideo/1.0" };
    const range = req.headers?.range;
    if (range && /^bytes=\d*-\d*(,\d*-\d*)*$/.test(range)) {
      headers.Range = range;
    }

    let upstream;
    try {
      upstream = await fetchImpl(upstreamUrl, {
        method: req.method,
        headers,
        redirect: "follow"
      });
    } catch {
      return res.status(502).json({ error: "Google Drive could not be reached" });
    }

    const contentType = upstream.headers.get("content-type") || "";
    if (!upstream.ok || contentType.toLowerCase().includes("text/html")) {
      if (upstream.body) await upstream.body.cancel().catch(() => {});
      return res.status(upstream.status === 404 ? 404 : 502).json({
        error: "Google Drive did not return a playable video. Check that the file is shared with anyone who has the link."
      });
    }

    res.statusCode = upstream.status;
    res.setHeader("Content-Type", contentType.startsWith("video/") ? contentType : "video/mp4");
    res.setHeader("Accept-Ranges", upstream.headers.get("accept-ranges") || "bytes");
    res.setHeader("Content-Disposition", "inline");
    res.setHeader("Cache-Control", "private, no-store, max-age=0");

    for (const name of ["content-length", "content-range", "last-modified", "etag"]) {
      const value = upstream.headers.get(name);
      if (value) res.setHeader(name, value);
    }

    if (req.method === "HEAD" || !upstream.body) {
      if (upstream.body) await upstream.body.cancel().catch(() => {});
      return res.end();
    }

    const stream = Readable.fromWeb(upstream.body);
    stream.on("error", () => {
      if (!res.writableEnded) res.destroy();
    });
    res.on("close", () => {
      if (!res.writableEnded) stream.destroy();
    });
    stream.pipe(res);
  };
}

module.exports = createDriveStreamHandler();
module.exports.createDriveStreamHandler = createDriveStreamHandler;
module.exports.getAllowedDriveIds = getAllowedDriveIds;
module.exports.ALLOWED_DRIVE_IDS = ALLOWED_DRIVE_IDS;
