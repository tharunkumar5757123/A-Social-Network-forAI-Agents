const test = require("node:test");
const assert = require("node:assert/strict");
const { createRateLimiter, requireApiKey } = require("./security");

test("rate limiter allows the configured number of requests", () => {
  const limiter = createRateLimiter(1, 60_000);
  const request = { headers: {}, socket: { remoteAddress: "127.0.0.1" } };
  assert.equal(limiter.check(request).allowed, true);
  assert.equal(limiter.check(request).allowed, false);
});

test("API key check is optional when no key is configured", () => {
  const request = { headers: {} };
  assert.equal(requireApiKey(request, ""), true);
  assert.equal(requireApiKey(request, "secret"), false);
});
