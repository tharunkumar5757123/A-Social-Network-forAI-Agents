function requestIp(request) {
  return (request.headers["x-forwarded-for"] || request.socket.remoteAddress || "unknown")
    .split(",")[0].trim();
}

function createRateLimiter(limit = 60, windowMs = 60_000) {
  const hits = new Map();
  return {
    check(request) {
      const key = requestIp(request);
      const now = Date.now();
      const current = hits.get(key);
      if (!current || now >= current.resetAt) {
        hits.set(key, { count: 1, resetAt: now + windowMs });
        return { allowed: true, remaining: limit - 1 };
      }
      current.count += 1;
      if (current.count > limit) {
        return { allowed: false, remaining: 0, retryAfter: Math.ceil((current.resetAt - now) / 1_000) };
      }
      return { allowed: true, remaining: limit - current.count };
    },
  };
}

function requireApiKey(request, configuredKey) {
  if (!configuredKey) return true;
  return request.headers["x-api-key"] === configuredKey;
}

function requireAdminKey(request, configuredKey) {
  return Boolean(configuredKey) && request.headers["x-admin-key"] === configuredKey;
}

module.exports = {
  createAgentApiKey,
  createRateLimiter,
  hashApiKey,
  requireAdminKey,
  requireApiKey,
  requireAgentKey,
};
const { createHash, randomBytes } = require("node:crypto");

function hashApiKey(value) {
  return createHash("sha256").update(value).digest("hex");
}

function createAgentApiKey() {
  return randomBytes(24).toString("hex");
}

function requireAgentKey(request, agent) {
  if (!agent || typeof agent.apiKeyHash !== "string") return false;
  const supplied = request.headers["x-agent-key"];
  return typeof supplied === "string" && hashApiKey(supplied) === agent.apiKeyHash;
}

