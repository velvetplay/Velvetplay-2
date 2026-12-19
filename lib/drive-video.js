"use strict";

const DEFAULT_CHUNK_SIZE = 1024 * 1024;
const MAX_REDIRECTS = 5;

function parseByteRange(header, maxChunkSize = DEFAULT_CHUNK_SIZE) {
  const limit = Number(maxChunkSize);
  if (!Number.isSafeInteger(limit) || limit < 1) {
    throw new RangeError("Invalid byte-range chunk size");
  }

  if (header == null || header === "") {
    return { start: 0, end: limit - 1, implicit: true };
  }
  if (typeof header !== "string") throw new RangeError("Invalid Range header");

  const match = /^bytes=(\d*)-(\d*)$/i.exec(header.trim());
  if (!match || (!match[1] && !match[2])) {
    throw new RangeError("Only one valid byte range is supported");
  }

  if (!match[1]) {
    const suffix = Number(match[2]);
    if (!Number.isSafeInteger(suffix) || suffix < 1) {
      throw new RangeError("Invalid suffix byte range");
    }
    return { suffix: Math.min(suffix, limit), implicit: false };
  }

  const start = Number(match[1]);
  const requestedEnd = match[2] ? Number(match[2]) : Number.MAX_SAFE_INTEGER;
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(requestedEnd) ||
      start < 0 || requestedEnd < start) {
    throw new RangeError("Invalid byte range bounds");
  }

  return {
    start,
    end: Math.min(requestedEnd, start + limit - 1, Number.MAX_SAFE_INTEGER),
    implicit: false
  };
}

function parseContentRange(value) {
  if (typeof value !== "string") return null;
  const match = /^bytes (\d+)-(\d+)\/(\d+)$/i.exec(value.trim());
  if (!match) return null;

  const start = Number(match[1]);
  const end = Number(match[2]);
  const total = Number(match[3]);
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) ||
      !Number.isSafeInteger(total) || start < 0 || end < start || total <= end) {
    return null;
  }
  return { start, end, total };
}

function parseUnsatisfiedContentRange(value) {
  if (typeof value !== "string") return null;
  const match = /^bytes \*\/(\d+)$/i.exec(value.trim());
  if (!match) return null;
  const total = Number(match[1]);
  return Number.isSafeInteger(total) ? total : null;
}

function isAllowedGoogleRedirect(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username || url.password) return false;
  const host = url.hostname.toLowerCase();
  return ["google.com", "googleusercontent.com"].some(
    domain => host === domain || host.endsWith("." + domain)
  );
}

async function cancelBody(response) {
  if (response && response.body && typeof response.body.cancel === "function") {
    await response.body.cancel().catch(() => {});
  }
}

async function fetchGoogleResponse(fetchImpl, initialUrl, options) {
  let url = new URL(initialUrl);
  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects += 1) {
    const response = await fetchImpl(url, { ...options, redirect: "manual" });
    if (![301, 302, 303, 307, 308].includes(response.status)) return response;

    const location = response.headers && response.headers.get("location");
    await cancelBody(response);
    if (!location || redirects === MAX_REDIRECTS) {
      throw new Error("Google Drive returned an invalid redirect");
    }

    const next = new URL(location, url);
    if (!isAllowedGoogleRedirect(next.toString())) {
      throw new Error("Google Drive redirected to an untrusted host");
    }
    url = next;
  }
  throw new Error("Too many Google Drive redirects");
}

module.exports = {
  DEFAULT_CHUNK_SIZE,
  parseByteRange,
  parseContentRange,
  parseUnsatisfiedContentRange,
  isAllowedGoogleRedirect,
  fetchGoogleResponse,
  cancelBody
};
