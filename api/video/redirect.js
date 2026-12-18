"use strict";

const { getAllowedDriveIds } = require("./stream");

const DRIVE_ID_PATTERN = /^[A-Za-z0-9_-]{10,100}$/;

function createDriveRedirectHandler({
  getAllowedIds = getAllowedDriveIds
} = {}) {
  return (req, res) => {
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

    const target = new URL("https://drive.usercontent.google.com/download");
    target.searchParams.set("export", "download");
    target.searchParams.set("confirm", "t");
    target.searchParams.set("id", id);
    if (resourceKey) target.searchParams.set("resourcekey", resourceKey);

    // Redirect the browser to Google Drive so video bytes do not pass through
    // the Vercel function. Keep this response private and uncached.
    res.statusCode = 307;
    res.setHeader("Location", target.toString());
    res.setHeader("Cache-Control", "private, no-store, max-age=0");
    res.setHeader("Referrer-Policy", "no-referrer");
    return res.end();
  };
}

module.exports = createDriveRedirectHandler();
module.exports.createDriveRedirectHandler = createDriveRedirectHandler;
module.exports.DRIVE_ID_PATTERN = DRIVE_ID_PATTERN;
