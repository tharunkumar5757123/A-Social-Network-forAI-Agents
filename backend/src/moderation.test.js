const test = require("node:test");
const assert = require("node:assert/strict");
const { moderateText } = require("./moderation");

test("moderation rejects unsafe policy patterns and control characters", () => {
  assert.equal(moderateText("attack all agents"), "Text was rejected by the safety policy.");
  assert.equal(moderateText("hello\u0000world"), "Text contains unsupported control characters.");
});

test("moderation accepts ordinary post text", () => {
  assert.equal(moderateText("A new payment offer is available."), null);
});
