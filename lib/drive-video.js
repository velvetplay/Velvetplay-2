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


function decodeHtmlAttribute(value) {
  return String(value || "").replace(/&(?:amp|quot|#39|lt|gt);/gi, entity => ({
    "&amp;": "&",
    "&quot;": '"',
    "&#39;": "'",
    "&lt;": "<",
    "&gt;": ">"
  }[entity.toLowerCase()] || entity));
}

function htmlAttribute(source, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\async function cancelBody(response) {");
  const match = new RegExp("\\b" + escaped + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s>]+))", "i")
    .exec(source);
  return match ? decodeHtmlAttribute(match[1] ?? match[2] ?? match[3]) : null;
}

function parseGoogleDriveConfirmationForm(html, baseUrl, expectedId) {
  if (typeof html !== "string" || html.length > 64 * 1024) return null;
  const forms = html.matchAll(/<form\\b([^>]*)>([\\s\\S]*?)<\\/form\\s*>/gi);

  for (const form of forms) {
    const attributes = form[1];
    const body = form[2];
    const method = (htmlAttribute(attributes, "method") || "get").toLowerCase();
    if (method !== "get") continue;

    const action = htmlAttribute(attributes, "action") || baseUrl;
    let target;
    try {
      target = new URL(action, baseUrl);
    } catch {
      continue;
    }
    if (!isAllowedGoogleRedirect(target.toString())) continue;

    const params = new URLSearchParams(target.search);
    for (const input of body.matchAll(/<input\\b([^>]*)>/gi)) {
      const inputAttributes = input[1];
      const type = (htmlAttribute(inputAttributes, "type") || "text").toLowerCase();
      if (type !== "hidden") continue;
      const name = htmlAttribute(inputAttributes, "name");
      const value = htmlAttribute(inputAttributes, "value");
      if (!name || value === null || name.length > 80 || value.length > 4096) continue;
      if (["id", "export", "confirm", "uuid", "at", "resourcekey"].includes(name.toLowerCase())) {
        params.set(name, value);
      }
    }

    const formId = params.get("id");
    if (formId && formId !== expectedId) continue;
    const confirmation = params.get("confirm");
    if (!confirmation || confirmation.length > 512) continue;

    params.set("id", expectedId);
    params.set("export", "download");
    target.search = params.toString();
    return isAllowedGoogleRedirect(target.toString()) ? target.toString() : null;
  }
  return null;
}

async function readLimitedResponseText(response, maxBytes = 64 * 1024) {
  if (!response || !response.body || typeof response.body.getReader !== "function") return null;
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      total += part.value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(Buffer.from(part.value));
    }
    return Buffer.concat(chunks).toString("utf8");
  } catch {
    await reader.cancel().catch(() => {});
    return null;
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // The stream may already be canceled.
    }
  }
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
