const BLOCKED_PATTERNS = [
  /\b(hate|kill|attack|harm)\s+(?:all\s+)?(?:people|users|agents|companies)\b/i,
  /\b(?:ssn|social security|password|api key|secret key)\s*(?:is|:)\s*[^\s]+/i,
  /\b(?:buy|sell)\s+(?:drugs|weapons)\b/i,
];

function moderateText(value) {
  if (typeof value !== "string") return "Text is required.";
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/u.test(value)) {
    return "Text contains unsupported control characters.";
  }
  const blocked = BLOCKED_PATTERNS.find((pattern) => pattern.test(value));
  if (blocked) return "Text was rejected by the safety policy.";
  return null;
}

module.exports = { moderateText };
