"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  parseByteRange,
  parseContentRange,
  isAllowedGoogleRedirect
} = require("../lib/drive-video");

test("missing Range is converted to a bounded first chunk", () => {
  assert.deepEqual(parseByteRange(undefined, 1024), {
    start: 0,
    end: 1023,
    implicit: true
  });
});

test("explicit byte ranges are capped to the configured chunk size", () => {
  assert.deepEqual(parseByteRange("bytes=100-999999", 1024), {
    start: 100,
    end: 1123,
    implicit: false
  });
});

test("open-ended byte ranges are capped", () => {
  assert.deepEqual(parseByteRange("bytes=2048-", 1024), {
    start: 2048,
    end: 3071,
    implicit: false
  });
});

test("suffix ranges are represented for bounded resolution against file size", () => {
  assert.deepEqual(parseByteRange("bytes=-500", 1024), {
    suffix: 500,
    implicit: false
  });
});

test("zero suffix, reversed, unsafe and multi-ranges are rejected", () => {
  for (const value of [
    "bytes=-0",
    "bytes=9-2",
    "bytes=9007199254740992-",
    "bytes=0-1,4-5",
    "bytes=abc-def",
    "items=0-1"
  ]) {
    assert.throws(() => parseByteRange(value, 1024), RangeError, value);
  }
});

test("Content-Range parser accepts only safe single byte ranges", () => {
  assert.deepEqual(parseContentRange("bytes 100-199/1000"), {
    start: 100,
    end: 199,
    total: 1000
  });
  for (const value of [
    "bytes 100-99/1000",
    "bytes 0-10/*",
    "bytes 0-9007199254740992/9007199254740993",
    "items 0-1/2",
    "bytes 0-1/1"
  ]) {
    assert.equal(parseContentRange(value), null, value);
  }
});

test("redirect allowlist accepts HTTPS Google download hosts only", () => {
  assert.equal(isAllowedGoogleRedirect("https://drive.google.com/uc?id=abc"), true);
  assert.equal(isAllowedGoogleRedirect("https://drive.usercontent.google.com/download?id=abc"), true);
  assert.equal(isAllowedGoogleRedirect("https://abc.googleusercontent.com/file"), true);
  assert.equal(isAllowedGoogleRedirect("http://drive.google.com/file"), false);
  assert.equal(isAllowedGoogleRedirect("https://evil.example/drive"), false);
  assert.equal(isAllowedGoogleRedirect("https://google.com.evil.example/"), false);
});
