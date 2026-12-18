"use strict";

const fs = require("fs");
const path = require("path");
const { Readable } = require("stream");

const CATALOG_PATH = path.join(__dirname, "../../public/assets/catalog.js");
const DRIVE_ID_PATTERN = /^[A-Za-z0-9_-]{10,100}$/;

function getAllowedDriveIds() {
  const source = fs.readFileSync(CATALOG_PATH, "utf8");
  const ids = new Set();
  const patterns = [
    /drive\.google\.com\/[^"'\s]*?[?&]id=([A-Za-z0-9_-]{10,100})/g,
    /drive\.google\.com\/file\/d\/([A-Za-z0-9_-]{10,100})/g,
    /drive\.usercontent\.google\.com\/download\?id=([A-Za-z0-9_-]{10,100})/g
  ];
  for (const pattern of patterns) {
    let match;
    while ((match = pattern.exec(source))) ids.add(match[1]);
  }
  return ids;
}

function createDriveStreamHandler({ fetchImpl = fetch, getAllowedIds = getAllowedDriveIds } = {}) {
  return async (req, res) => {
    if (req.method !== "GET" && req.method !== "HEAD") {
      return res.status(405).json({ error: "Method not allowed" });
    }

    const id = String(req.query?.id || "").trim();
    if (!DRIVE_ID_PATTERN.test(id) || !getAllowedIds().has(id)) {
      return res.status(404).json({ error: "Video not found" });
    }

    const upstreamUrl = new URL("https://drive.usercontent.google.com/download");
    upstreamUrl.searchParams.set("id", id);
    upstreamUrl.searchParams.set("export", "download");
    upstreamUrl.searchParams.set("confirm", "t");

    const headers = { "User-Agent": "Mozilla/5.0 VelvetPlayVideo/1.0" };
    const range = req.headers?.range;
    if (range && /^bytes=\d*-\d*(,\d*-\d*)*$/.test(range)) headers.Range = range;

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
    if (!upstream.ok || contentType.includes("text/html")) {
      if (upstream.body) await upstream.body.cancel().catch(() => {});
      return res.status(upstream.status === 404 ? 404 : 502).json({
        error: "Google Drive did not return a playable video. Check that the file is shared with anyone who has the link."
      });
    }

    res.statusCode = upstream.status;
    res.setHeader("Content-Type", contentType.startsWith("video/") ? contentType : "video/mp4");
    const acceptRanges = upstream.headers.get("accept-ranges");
    if (acceptRanges) res.setHeader("Accept-Ranges", acceptRanges);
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
