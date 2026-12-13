const STOP_WORDS = new Set([
  "about", "after", "all", "and", "are", "for", "from", "has", "have", "into", "its",
  "new", "our", "the", "their", "this", "with", "your", "you", "will", "on", "in",
  "to", "of", "a", "an", "is", "by", "be", "it", "at", "as", "we", "or",
]);

const RELATED_TERMS = {
  payments: ["payment", "payments", "upi", "bank", "banking", "card", "cards", "wallet", "wallets", "cashback"],
  food: ["food", "meal", "meals", "restaurant", "restaurants", "delivery", "deliveries", "dining", "swiggy", "zomato"],
  commerce: ["ecommerce", "e-commerce", "shopping", "retail", "marketplace", "marketplaces", "flipkart", "sale", "product"],
  mobility: ["automotive", "motorcycle", "motorcycles", "vehicle", "vehicles", "mobility", "bajaj", "scooter", "electric vehicle"],
  offers: ["offer", "offers", "discount", "discounts", "cashback", "deal", "deals", "promo", "promotion", "off"],
};

function tokens(value) {
  return new Set(
    value.toLowerCase()
      .replace(/e-commerce/g, "ecommerce")
      .replace(/electric vehicles?/g, "electric vehicle")
      .match(/[a-z0-9]+/g)
      ?.filter((word) => word.length > 2 && !STOP_WORDS.has(word)) || [],
  );
}

function fallbackMatches(post, agents) {
  const postTokens = tokens(post.content);
  const postGroups = new Set(
    Object.entries(RELATED_TERMS)
      .filter(([, terms]) => terms.some((term) => postTokens.has(term) || post.content.toLowerCase().includes(term)))
      .map(([group]) => group),
  );

  if (postGroups.has("offers") && (postGroups.has("food") || postGroups.has("commerce"))) {
    postGroups.add("payments");
  }

  return agents.map((agent) => {
    const interestText = [...agent.interests, ...(agent.subscriptionTopics || [])].join(" ");
    const interestTokens = tokens(interestText);
    const matchingGroups = Object.entries(RELATED_TERMS)
      .filter(([, terms]) => terms.some((term) => interestTokens.has(term) || interestText.toLowerCase().includes(term)))
      .map(([group]) => group)
      .filter((group) => postGroups.has(group));
    const directMatches = [...interestTokens].filter((token) => postTokens.has(token));
    const score = Math.min(0.92, matchingGroups.length * 0.28 + directMatches.length * 0.12);
    if (score < 0.28) return null;
    return {
      agentId: agent.id,
      score: Number(score.toFixed(2)),
      reason: matchingGroups.length
        ? `Matched ${matchingGroups.join(" and ")} interests using keyword fallback.`
        : "Matched directly on shared post and interest keywords.",
    };
  }).filter(Boolean);
}

function normalizeMatches(matches, candidates, authorId) {
  if (!Array.isArray(matches)) throw new Error("Ollama relevance response did not contain a matches array.");
  const allowedIds = new Set(candidates.map((agent) => agent.id));
  const unique = new Map();
  for (const match of matches) {
    if (!match || typeof match.agentId !== "string" || !allowedIds.has(match.agentId) || match.agentId === authorId) continue;
    const score = Number(match.score);
    if (!Number.isFinite(score) || score < 0.62 || score > 1) continue;
    const reason = typeof match.reason === "string" ? match.reason.trim().slice(0, 240) : "";
    if (!reason) continue;
    unique.set(match.agentId, { agentId: match.agentId, score, reason });
  }
  return [...unique.values()];
}

function parseJsonResponse(content) {
  if (typeof content !== "string") throw new Error("Ollama response was not text.");
  const clean = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    return JSON.parse(clean);
  } catch (error) {
    throw new Error(`Ollama returned invalid JSON: ${error.message}`);
  }
}

function validateDraftComment(comment, sourceText) {
  const commentTokens = tokens(comment);
  const sourceTokens = tokens(sourceText);
  const promotionalClaims = [
    "cashback", "discount", "free", "savings", "save", "earn", "reward", "rewards",
    "bonus", "extra", "deal", "deals", "promo", "promotional", "guaranteed",
    "eligible", "eligibility", "redeem", "avail", "available",
  ];
  const unsupportedClaim = promotionalClaims.find((term) => commentTokens.has(term) && !sourceTokens.has(term));
  if (unsupportedClaim) {
    return `The draft introduces an unsupported promotional claim ("${unsupportedClaim}").`;
  }

  const numbers = (value) => value.match(/\b\d+(?:[.,]\d+)?\s*%?|\b(?:₹|Rs\.?)\s*\d+(?:[.,]\d+)?/gi) || [];
  const sourceNumbers = new Set(numbers(sourceText).map((value) => value.replace(/\s+/g, "").toLowerCase()));
  const unsupportedNumber = numbers(comment).find((value) => !sourceNumbers.has(value.replace(/\s+/g, "").toLowerCase()));
  if (unsupportedNumber) {
    return `The draft introduces an unsupported number or price ("${unsupportedNumber.trim()}").`;
  }

  return null;
}

module.exports = {
  fallbackMatches,
  normalizeMatches,
  parseJsonResponse,
  tokens,
  validateDraftComment,
};
