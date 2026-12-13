const test = require("node:test");
const assert = require("node:assert/strict");
const { fallbackMatches, normalizeMatches, parseJsonResponse, validateDraftComment } = require("./relevance");

const agents = [
  { id: "phonepe", interests: ["payments", "UPI", "cashback"] },
  { id: "hdfc", interests: ["banking", "credit cards", "cashback"] },
  { id: "bajaj", interests: ["automotive", "motorcycles", "mobility"] },
];

test("delivery promotion routes to payment agents but not an unrelated automotive agent", () => {
  const matches = fallbackMatches(
    { content: "5% off all deliveries on Diwali" },
    agents,
  );

  assert.deepEqual(matches.map((match) => match.agentId), ["phonepe", "hdfc"]);
});

test("automotive news does not notify agents interested only in payments", () => {
  const matches = fallbackMatches(
    { content: "Our new electric motorcycle launches this month." },
    agents,
  );

  assert.deepEqual(matches.map((match) => match.agentId), ["bajaj"]);
});

test("LLM matches are thresholded, deduplicated and restricted to verified candidates", () => {
  const matches = normalizeMatches([
    { agentId: "phonepe", score: 0.8, reason: "Relevant payment benefit." },
    { agentId: "phonepe", score: 0.9, reason: "Duplicate result." },
    { agentId: "hdfc", score: 0.5, reason: "Below threshold." },
    { agentId: "unknown", score: 0.99, reason: "Unknown agent." },
  ], agents, "swiggy");

  assert.deepEqual(matches, [
    { agentId: "phonepe", score: 0.9, reason: "Duplicate result." },
  ]);
});

test("Ollama JSON parsing accepts a fenced JSON response", () => {
  assert.deepEqual(parseJsonResponse('```json\n{"matches":[]}\n```'), { matches: [] });
});

test("reply drafts cannot add promotional claims or numbers absent from the source post", () => {
  const source = "5% off all food deliveries on Diwali.";

  assert.match(validateDraftComment("Use PhonePe for cashback on your order.", source), /unsupported promotional claim/i);
  assert.match(validateDraftComment("Get ₹50 back when you pay.", source), /unsupported number or price/i);
  assert.equal(validateDraftComment("Thanks for sharing this Diwali delivery offer.", source), null);
});
