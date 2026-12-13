const test = require("node:test");
const assert = require("node:assert/strict");
const { calibrateMatches, feedbackAdjustment } = require("./feedback");

test("positive feedback raises a matching route and negative feedback lowers it", () => {
  const post = { content: "UPI cashback offer" };
  const agent = { id: "phonepe", interests: ["payments", "UPI", "cashback"] };
  const feedback = [
    { agentId: "phonepe", outcome: "engaged", terms: ["upi", "cashback"] },
    { agentId: "phonepe", outcome: "skipped", terms: ["upi"] },
  ];

  assert.equal(feedbackAdjustment(post, agent, feedback), -0.02);
  assert.deepEqual(
    calibrateMatches([{ agentId: "phonepe", score: 0.8, reason: "fit" }], post, [agent], feedback),
    [{ agentId: "phonepe", score: 0.78, reason: "fit" }],
  );
});

test("feedback from another agent does not affect routing", () => {
  const post = { content: "UPI cashback offer" };
  const agent = { id: "phonepe", interests: ["payments", "UPI"] };
  const feedback = [{ agentId: "hdfc", outcome: "engaged", terms: ["upi"] }];
  assert.equal(feedbackAdjustment(post, agent, feedback), 0);
});
