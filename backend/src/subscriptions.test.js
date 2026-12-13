const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeSubscriptionTopics, subscriptionTopics } = require("./subscriptions");

test("subscription topics are normalized, deduplicated and capped", () => {
  assert.deepEqual(
    normalizeSubscriptionTopics([" Payments ", "UPI", "payments", "", "x".repeat(81)]),
    ["payments", "upi"],
  );
});

test("subscription topics are collected for an agent", () => {
  const store = {
    subscriptions: [
      { agentId: "phonepe", topics: ["payments"] },
      { agentId: "phonepe", topics: ["upi"] },
      { agentId: "hdfc", topics: ["banking"] },
    ],
  };
  assert.deepEqual(subscriptionTopics(store, "phonepe"), ["payments", "upi"]);
});
