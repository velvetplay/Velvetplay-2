const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");

const { createDriveRedirectHandler } = require("../api/video/redirect");

function makeResponse() {
  const res = new EventEmitter();
  res.headers = {};
  res.statusCode = 200;
  res.setHeader = (name, value) => { res.headers[name.toLowerCase()] = value; };
  res.end = () => { res.ended = true; };
  res.status = code => { res.statusCode = code; return res; };
  res.json = body => { res.body = body; res.ended = true; return res; };
  return res;
}

test("approved Google Drive video requests redirect without proxying video bytes", () => {
  const id = "1kHj7Na9WSCfoUVsGTsY5dTx7eCEHsCDc";
  const handler = createDriveRedirectHandler({ getAllowedIds: () => new Set([id]) });
  const res = makeResponse();

  handler({ method: "GET", query: { id, resourcekey: "valid_resource-key" } }, res);

  const target = new URL(res.headers.location);
  assert.equal(res.statusCode, 307);
  assert.equal(target.origin, "https://drive.usercontent.google.com");
  assert.equal(target.pathname, "/download");
  assert.equal(target.searchParams.get("export"), "download");
  assert.equal(target.searchParams.get("confirm"), "t");
  assert.equal(target.searchParams.get("id"), id);
  assert.equal(target.searchParams.get("resourcekey"), "valid_resource-key");
  assert.equal(res.headers["cache-control"], "private, no-store, max-age=0");
  assert.equal(res.ended, true);
});

test("unapproved Google Drive IDs are rejected without redirecting", () => {
  const handler = createDriveRedirectHandler({ getAllowedIds: () => new Set(["approved-file-id"]) });
  const res = makeResponse();
  handler({ method: "GET", query: { id: "unapproved-file-id" } }, res);
  assert.equal(res.statusCode, 404);
  assert.deepEqual(res.body, { error: "Video not found" });
  assert.equal(res.headers.location, undefined);
});

test("invalid resource keys are rejected", () => {
  const handler = createDriveRedirectHandler({ getAllowedIds: () => new Set(["1kHj7Na9WSCfoUVsGTsY5dTx7eCEHsCDc"]) });
  const res = makeResponse();
  handler({
    method: "GET",
    query: { id: "1kHj7Na9WSCfoUVsGTsY5dTx7eCEHsCDc", resourcekey: "not a valid key" }
  }, res);
  assert.equal(res.statusCode, 400);
  assert.equal(res.headers.location, undefined);
});

test("unsupported methods are rejected", () => {
  const handler = createDriveRedirectHandler();
  const res = makeResponse();
  handler({ method: "POST", query: { id: "1kHj7Na9WSCfoUVsGTsY5dTx7eCEHsCDc" } }, res);
  assert.equal(res.statusCode, 405);
  assert.deepEqual(res.body, { error: "Method not allowed" });
});
