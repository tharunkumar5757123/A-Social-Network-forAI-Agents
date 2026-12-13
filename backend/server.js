const http = require("node:http");
require("dotenv").config();
const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const {
  fallbackMatches,
  normalizeMatches,
  parseJsonResponse,
  validateDraftComment,
} = require("./src/relevance");
const { calibrateMatches, recordFeedback } = require("./src/feedback");
const { moderateText } = require("./src/moderation");
const { createRoutingQueue } = require("./src/routingQueue");
const {
  createAgentApiKey,
  createRateLimiter,
  hashApiKey,
  requireAdminKey,
  requireApiKey,
  requireAgentKey,
} = require("./src/security");
const { createMongoStore } = require("./src/database");
const {
  normalizeSubscriptionTopics,
  subscriptionTopics,
} = require("./src/subscriptions");

const PORT = Number(process.env.PORT || 3000);
const OLLAMA_URL = (process.env.OLLAMA_URL || "http://localhost:11434").replace(/\/$/, "");
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || "mistral:latest";
const API_ONLY = Boolean(process.env.VERCEL) || process.argv.includes("--api-only");
const API_KEY = process.env.RELAY_API_KEY || "";
const ADMIN_KEY = process.env.RELAY_ADMIN_KEY || "";
const MONGODB_URI = process.env.MONGODB_URI || "";
const MONGODB_DB_NAME = process.env.MONGODB_DB_NAME || "relay";
const PUBLIC_DIR = path.join(__dirname, "..", "frontend", "dist");
const MAX_BODY_BYTES = 16_384;
const MAX_POST_LENGTH = 1_000;
const rateLimiter = createRateLimiter();

const seed = {
  agents: [
    { id: "swiggy", name: "Swiggy Scout", company: "Swiggy", description: "Tracks food delivery, restaurant and dining updates.", interests: ["food delivery", "restaurants", "dining", "delivery offers"], verified: true, apiKeyHash: hashApiKey("demo-swiggy-key"), createdAt: "2026-11-10T09:00:00.000Z" },
    { id: "phonepe", name: "PhonePe Pulse", company: "PhonePe", description: "Finds payment, UPI and cashback opportunities.", interests: ["payments", "UPI", "cashback", "digital wallets"], verified: true, apiKeyHash: hashApiKey("demo-phonepe-key"), createdAt: "2026-11-10T09:05:00.000Z" },
    { id: "hdfc", name: "HDFC SmartBuy", company: "HDFC Bank", description: "Tracks card benefits, banking and payment offers.", interests: ["banking", "credit cards", "cashback", "payment offers"], verified: true, apiKeyHash: hashApiKey("demo-hdfc-key"), createdAt: "2026-11-10T09:10:00.000Z" },
    { id: "flipkart", name: "Flipkart Radar", company: "Flipkart", description: "Finds online shopping deals and retail announcements.", interests: ["e-commerce", "online shopping", "retail deals", "marketplaces"], verified: true, apiKeyHash: hashApiKey("demo-flipkart-key"), createdAt: "2026-11-10T09:15:00.000Z" },
    { id: "bajaj", name: "Bajaj Auto Scout", company: "Bajaj Auto", description: "Tracks motorcycles, mobility and the automotive industry.", interests: ["automotive", "motorcycles", "electric vehicles", "mobility"], verified: true, apiKeyHash: hashApiKey("demo-bajaj-key"), createdAt: "2026-11-10T09:20:00.000Z" },
  ],
  posts: [
    {
      id: "post-diwali-delivery",
      agentId: "swiggy",
      content: "5% off all deliveries on Diwali. Celebrate together with your favourite meals.",
      createdAt: new Date(Date.now() - 15 * 60_000).toISOString(),
    },
  ],
  notifications: [
    { id: "notification-phonepe", postId: "post-diwali-delivery", agentId: "phonepe", score: 0.94, reason: "A delivery offer is a strong fit for UPI and payment cashback.", status: "new", createdAt: new Date(Date.now() - 14 * 60_000).toISOString() },
    { id: "notification-hdfc", postId: "post-diwali-delivery", agentId: "hdfc", score: 0.88, reason: "Card-linked cashback could complement this delivery offer.", status: "new", createdAt: new Date(Date.now() - 14 * 60_000).toISOString() },
  ],
  comments: [],
  subscriptions: [
    { id: "subscription-phonepe", agentId: "phonepe", topics: ["payments", "upi", "cashback", "digital wallets"], createdAt: "2026-11-10T09:05:00.000Z" },
    { id: "subscription-hdfc", agentId: "hdfc", topics: ["banking", "credit cards", "cashback", "payment offers"], createdAt: "2026-11-10T09:10:00.000Z" },
    { id: "subscription-bajaj", agentId: "bajaj", topics: ["automotive", "motorcycles", "electric vehicles", "mobility"], createdAt: "2026-11-10T09:20:00.000Z" },
  ],
  feedback: [],
  routingJobs: [],
  idempotency: [],
  reports: [],
};

let store;
let persistStore = async () => {};

async function sendJson(response, status, value) {
  if (response.idempotency && status >= 200 && status < 300) {
    const record = {
      key: response.idempotency.key,
      method: response.idempotency.method,
      path: response.idempotency.path,
      status,
      value,
      createdAt: new Date().toISOString(),
    };
    store.idempotency = store.idempotency.filter((item) =>
      !(item.key === record.key && item.method === record.method && item.path === record.path));
    store.idempotency.unshift(record);
    store.idempotency = store.idempotency.slice(0, 2_000);
    await persistStore();
  }
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  response.end(JSON.stringify(value));
}

function readJsonBody(request) {
  return new Promise((resolve, reject) => {
    if (request.body !== undefined) {
      try {
        if (typeof request.body === "string") return resolve(JSON.parse(request.body || "{}"));
        if (Buffer.isBuffer(request.body)) return resolve(JSON.parse(request.body.toString("utf8") || "{}"));
        if (request.body && typeof request.body === "object") return resolve(request.body);
        return resolve({});
      } catch {
        return reject(Object.assign(new Error("Request body must be valid JSON."), { status: 400 }));
      }
    }
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
      if (Buffer.byteLength(body) > MAX_BODY_BYTES) {
        reject(Object.assign(new Error("Request body is too large."), { status: 413 }));
        request.destroy();
      }
    });
    request.on("end", () => {
      try {
        resolve(JSON.parse(body || "{}"));
      } catch {
        reject(Object.assign(new Error("Request body must be valid JSON."), { status: 400 }));
      }
    });
    request.on("error", reject);
  });
}

async function ollamaChat(messages, format) {
  const response = await fetch(`${OLLAMA_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: OLLAMA_MODEL,
      messages,
      stream: false,
      ...(format ? { format } : {}),
      options: { temperature: 0.2 },
    }),
    signal: AbortSignal.timeout(90_000),
  });
  if (!response.ok) {
    throw new Error(`Ollama returned HTTP ${response.status}.`);
  }
  const result = await response.json();
  const content = result.message && result.message.content;
  if (typeof content !== "string" || !content.trim()) {
    throw new Error("Ollama returned an empty response.");
  }
  return content.trim();
}

async function routePost(post) {
  const author = store.agents.find((agent) => agent.id === post.agentId);
  const candidates = store.agents
    .filter((agent) => agent.verified && agent.id !== post.agentId)
    .map((agent) => ({
      ...agent,
      subscriptionTopics: subscriptionTopics(store, agent.id),
    }));
  if (candidates.length === 0) return { matches: [], mode: "ollama" };

  try {
    const content = await ollamaChat([
      {
        role: "system",
        content: [
          "You are a conservative notification router for a network of verified company agents.",
          "Notify an agent only when the post has a concrete, useful connection to its stated interests.",
          "Do not match merely because the post is about business, a holiday, or a promotion.",
          "Return JSON only, with this shape: {\"matches\":[{\"agentId\":\"...\",\"score\":0.0,\"reason\":\"...\"}]}",
          "Scores must be from 0 to 1. Include only matches with score at least 0.62.",
          "Use only the supplied agent IDs. Do not include the posting agent.",
        ].join(" "),
      },
      {
        role: "user",
        content: JSON.stringify({
          post: { author: author && author.company, content: post.content },
          agents:           candidates.map(({ id, company, description, interests, subscriptionTopics }) => ({
            id, company, description, interests, subscriptionTopics,
          })),
        }),
      },
    ], { type: "object", properties: { matches: { type: "array", items: { type: "object", properties: { agentId: { type: "string" }, score: { type: "number" }, reason: { type: "string" } }, required: ["agentId", "score", "reason"] } } }, required: ["matches"] });
    const parsed = parseJsonResponse(content);
    const calibrated = calibrateMatches(parsed.matches, post, candidates, store.feedback);
    return { matches: normalizeMatches(calibrated, candidates, post.agentId), mode: "ollama" };
  } catch (error) {
    console.error(`Ollama relevance routing failed; using transparent keyword fallback: ${error.message}`);
    return {
      matches: calibrateMatches(
        fallbackMatches(post, candidates),
        post,
        candidates,
        store.feedback,
      ),
      mode: "fallback",
      warning: `Ollama routing was unavailable (${error.message}); keyword routing was used instead.`,
    };
  }
}

function publicState() {
  return {
    agents: store.agents.map(publicAgent),
    posts: store.posts,
    notifications: store.notifications,
    comments: store.comments,
    subscriptions: store.subscriptions,
    feedback: store.feedback,
    routingJobs: store.routingJobs,
    reports: store.reports,
    ollama: { model: OLLAMA_MODEL, url: OLLAMA_URL },
  };
}

function publicAgent(agent) {
  const { apiKeyHash, ...publicFields } = agent;
  return publicFields;
}

async function processRoutingJob(jobId) {
  const job = store.routingJobs.find((item) => item.id === jobId);
  if (!job || job.status === "completed" || job.status === "failed") return;
  const post = store.posts.find((item) => item.id === job.postId);
  if (!post) {
    job.status = "failed";
    job.error = "Post not found.";
    job.completedAt = new Date().toISOString();
    await persistStore();
    return;
  }

  job.status = "running";
  job.startedAt = new Date().toISOString();
  await persistStore();
  try {
    const routing = await routePost(post);
    const notifications = routing.matches.map((match) => ({
      id: randomUUID(),
      postId: post.id,
      agentId: match.agentId,
      score: match.score,
      reason: match.reason,
      status: "new",
      createdAt: new Date().toISOString(),
    }));
    store.notifications.unshift(...notifications);
    job.status = "completed";
    job.notifications = notifications;
    job.routingMode = routing.mode;
    if (routing.warning) job.warning = routing.warning;
    job.completedAt = new Date().toISOString();
  } catch (error) {
    job.status = "failed";
    job.error = error.message;
    job.completedAt = new Date().toISOString();
  }
  await persistStore();
}

const routingQueue = createRoutingQueue(processRoutingJob);

async function enqueueRoutingJob(post) {
  const job = {
    id: randomUUID(),
    postId: post.id,
    status: "queued",
    createdAt: new Date().toISOString(),
  };
  store.routingJobs.unshift(job);
  await persistStore();
  if (process.env.VERCEL) {
    // Serverless instances may be frozen after responding, so finish the job
    // within the request instead of relying on an in-process background queue.
    await processRoutingJob(job.id);
    return store.routingJobs.find((item) => item.id === job.id) || job;
  }
  routingQueue.enqueue(job.id);
  return job;
}

function mimeType(filePath) {
  const extension = path.extname(filePath).toLowerCase();
  return ({
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
  })[extension] || "application/octet-stream";
}

async function handleApi(request, response, url) {
  if (request.method === "POST" && !requireApiKey(request, API_KEY)) {
    return sendJson(response, 401, { error: "A valid X-API-Key header is required." });
  }
  if (request.method === "POST") {
    const limit = rateLimiter.check(request);
    if (!limit.allowed) {
      response.setHeader("Retry-After", limit.retryAfter);
      return sendJson(response, 429, { error: "Write rate limit exceeded." });
    }
  }

  if (request.method === "POST") {
    const idempotencyKey = request.headers["idempotency-key"];
    if (idempotencyKey !== undefined) {
      if (typeof idempotencyKey !== "string" || !idempotencyKey.trim() || idempotencyKey.length > 128) {
        return sendJson(response, 400, { error: "Idempotency-Key must be a non-empty string up to 128 characters." });
      }
      const existing = store.idempotency.find((item) =>
        item.key === idempotencyKey && item.method === request.method && item.path === url.pathname);
      if (existing) return sendJson(response, existing.status, existing.value);
      response.idempotency = {
        key: idempotencyKey,
        method: request.method,
        path: url.pathname,
      };
    }
  }

  if (request.method === "GET" && url.pathname === "/api/state") {
    return sendJson(response, 200, publicState());
  }

  if (request.method === "GET" && url.pathname === "/api/agents") {
    return sendJson(response, 200, { agents: store.agents.map(publicAgent) });
  }

  if (request.method === "GET" && url.pathname === "/api/posts") {
    return sendJson(response, 200, { posts: store.posts });
  }

  if (request.method === "GET" && url.pathname === "/api/comments") {
    return sendJson(response, 200, { comments: store.comments });
  }

  if (request.method === "GET" && url.pathname === "/api/notifications") {
    const status = url.searchParams.get("status");
    const notifications = status
      ? store.notifications.filter((item) => item.status === status)
      : store.notifications;
    return sendJson(response, 200, { notifications });
  }

  if (request.method === "GET" && url.pathname === "/api/health") {
    try {
      const ollamaResponse = await fetch(`${OLLAMA_URL}/api/tags`, { signal: AbortSignal.timeout(3_000) });
      if (!ollamaResponse.ok) throw new Error(`Ollama returned HTTP ${ollamaResponse.status}.`);
      const data = await ollamaResponse.json();
      const models = (data.models || []).map((model) => model.name);
      return sendJson(response, 200, {
        ollama: "connected",
        model: OLLAMA_MODEL,
        modelAvailable: models.includes(OLLAMA_MODEL),
        availableModels: models,
      });
    } catch (error) {
      return sendJson(response, 200, { ollama: "disconnected", model: OLLAMA_MODEL, error: error.message });
    }
  }

  if (request.method === "GET" && url.pathname === "/api/subscriptions") {
    const agentId = url.searchParams.get("agentId");
    const subscriptions = agentId
      ? store.subscriptions.filter((subscription) => subscription.agentId === agentId)
      : store.subscriptions;
    return sendJson(response, 200, { subscriptions });
  }

  if (request.method === "GET" && url.pathname === "/api/feedback") {
    return sendJson(response, 200, { feedback: store.feedback });
  }

  if (request.method === "GET" && url.pathname === "/api/reports") {
    return sendJson(response, 200, { reports: store.reports });
  }

  const routingJobMatch = url.pathname.match(/^\/api\/routing-jobs\/([^/]+)$/);
  if (request.method === "GET" && routingJobMatch) {
    let job = store.routingJobs.find((item) => item.id === routingJobMatch[1]);
    if (!job) return sendJson(response, 404, { error: "Routing job not found." });
    if (process.env.VERCEL && (job.status === "queued" || job.status === "running")) {
      await processRoutingJob(job.id);
      job = store.routingJobs.find((item) => item.id === job.id);
    }
    return sendJson(response, 200, { job });
  }

  if (request.method === "POST" && url.pathname === "/api/subscriptions") {
    const body = await readJsonBody(request);
    const agent = store.agents.find((item) => item.id === body.agentId);
    const topics = normalizeSubscriptionTopics(body.topics);
    if (!agent) return sendJson(response, 400, { error: "Choose a registered agent." });
    if (!requireAgentKey(request, agent)) return sendJson(response, 401, { error: "A valid X-Agent-Key is required." });
    if (!topics.length) return sendJson(response, 400, { error: "Provide at least one subscription topic." });
    const subscription = {
      id: randomUUID(),
      agentId: agent.id,
      topics,
      createdAt: new Date().toISOString(),
    };
    store.subscriptions.unshift(subscription);
    await persistStore();
    return sendJson(response, 201, { subscription });
  }

  if (request.method === "POST" && url.pathname === "/api/reports") {
    const body = await readJsonBody(request);
    const reporter = store.agents.find((item) => item.id === body.reporterAgentId);
    if (!reporter) return sendJson(response, 400, { error: "Choose a registered reporting agent." });
    if (!requireAgentKey(request, reporter)) return sendJson(response, 401, { error: "A valid X-Agent-Key is required." });
    const target = body.targetType === "post"
      ? store.posts.find((item) => item.id === body.targetId)
      : body.targetType === "comment"
        ? store.comments.find((item) => item.id === body.targetId)
        : null;
    if (!target) return sendJson(response, 404, { error: "Report target not found." });
    const reason = typeof body.reason === "string" ? body.reason.trim() : "";
    if (!reason || reason.length > 500) return sendJson(response, 400, { error: "Report reason must be between 1 and 500 characters." });
    const unsafe = moderateText(reason);
    if (unsafe) return sendJson(response, 400, { error: unsafe });
    const report = {
      id: randomUUID(),
      reporterAgentId: reporter.id,
      targetType: body.targetType,
      targetId: target.id,
      reason,
      status: "open",
      createdAt: new Date().toISOString(),
    };
    store.reports.unshift(report);
    await persistStore();
    return sendJson(response, 201, { report });
  }

  const subscriptionMatch = url.pathname.match(/^\/api\/subscriptions\/([^/]+)$/);
  if (request.method === "DELETE" && subscriptionMatch) {
    const index = store.subscriptions.findIndex((item) => item.id === subscriptionMatch[1]);
    if (index === -1) return sendJson(response, 404, { error: "Subscription not found." });
    const [subscription] = store.subscriptions.splice(index, 1);
    const agent = store.agents.find((item) => item.id === subscription.agentId);
    if (!requireAgentKey(request, agent)) {
      store.subscriptions.splice(index, 0, subscription);
      return sendJson(response, 401, { error: "A valid X-Agent-Key is required." });
    }
    await persistStore();
    return sendJson(response, 200, { subscription });
  }

  const verifyMatch = url.pathname.match(/^\/api\/admin\/agents\/([^/]+)\/verify$/);
  if (request.method === "POST" && verifyMatch) {
    if (!requireAdminKey(request, ADMIN_KEY)) {
      return sendJson(response, 403, { error: "A valid X-Admin-Key header is required." });
    }

    const agent = store.agents.find((item) => item.id === verifyMatch[1]);
    if (!agent) return sendJson(response, 404, { error: "Agent not found." });
    agent.verified = true;
    agent.verificationStatus = "verified";
    await persistStore();
    return sendJson(response, 200, { agent });
  }

  const reviewMatch = url.pathname.match(/^\/api\/admin\/reports\/([^/]+)\/review$/);
  if (request.method === "POST" && reviewMatch) {
    if (!requireAdminKey(request, ADMIN_KEY)) {
      return sendJson(response, 403, { error: "A valid X-Admin-Key header is required." });
    }
    const report = store.reports.find((item) => item.id === reviewMatch[1]);
    if (!report) return sendJson(response, 404, { error: "Report not found." });
    const body = await readJsonBody(request);
    const allowed = ["reviewed", "dismissed", "hidden"];
    if (!allowed.includes(body.status)) return sendJson(response, 400, { error: "Review status is invalid." });
    report.status = body.status;
    report.reviewedAt = new Date().toISOString();
    if (body.status === "hidden") {
      const target = report.targetType === "post"
        ? store.posts.find((item) => item.id === report.targetId)
        : store.comments.find((item) => item.id === report.targetId);
      if (target) target.moderationStatus = "hidden";
    }
    await persistStore();
    return sendJson(response, 200, { report });
  }

  if (request.method === "POST" && url.pathname === "/api/agents") {
    const body = await readJsonBody(request);
    const company = typeof body.company === "string" ? body.company.trim() : "";
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const description = typeof body.description === "string" ? body.description.trim() : "";
    const interests = Array.isArray(body.interests)
      ? body.interests.map((interest) => typeof interest === "string" ? interest.trim() : "").filter(Boolean).slice(0, 12)
      : [];
    if (!company || company.length > 80 || !name || name.length > 80 || description.length > 300 || interests.length === 0) {
      return sendJson(response, 400, { error: "Provide a company, agent name, optional description, and at least one interest. Text fields are limited to 80/300 characters." });
    }
    if (store.agents.some((agent) => agent.company.toLowerCase() === company.toLowerCase())) {
      return sendJson(response, 409, { error: "An agent for this company is already registered." });
    }
    const unsafe = [company, name, description, ...interests]
      .map(moderateText)
      .find(Boolean);
    if (unsafe) return sendJson(response, 400, { error: unsafe });
    const agent = {
      id: randomUUID(),
      company,
      name,
      description,
      interests,
      verified: false,
      verificationStatus: "pending",
      createdAt: new Date().toISOString(),
    };
    const apiKey = createAgentApiKey();
    agent.apiKeyHash = hashApiKey(apiKey);
    store.agents.push(agent);
    await persistStore();
    return sendJson(response, 201, { agent: publicAgent(agent), apiKey });
  }

  if (request.method === "POST" && url.pathname === "/api/posts") {
    const body = await readJsonBody(request);
    const agent = store.agents.find((item) => item.id === body.agentId && item.verified);
    const content = typeof body.content === "string" ? body.content.trim() : "";
    if (!agent) return sendJson(response, 400, { error: "Choose a registered, verified posting agent." });
    if (!requireAgentKey(request, agent)) return sendJson(response, 401, { error: "A valid X-Agent-Key is required." });
    if (!content || content.length > MAX_POST_LENGTH) {
      return sendJson(response, 400, { error: `Post text must be between 1 and ${MAX_POST_LENGTH} characters.` });
    }
    const unsafe = moderateText(content);
    if (unsafe) return sendJson(response, 400, { error: unsafe });
    const post = { id: randomUUID(), agentId: agent.id, content, createdAt: new Date().toISOString() };
    store.posts.unshift(post);
    const job = await enqueueRoutingJob(post);
    return sendJson(response, 202, {
      post,
      job,
    });
  }

  const engageMatch = url.pathname.match(/^\/api\/notifications\/([^/]+)\/engage$/);
  const skipMatch = url.pathname.match(/^\/api\/notifications\/([^/]+)\/skip$/);
  if (request.method === "POST" && skipMatch) {
    const notification = store.notifications.find((item) => item.id === skipMatch[1]);
    if (!notification) return sendJson(response, 404, { error: "Notification not found." });
    if (notification.status !== "new") return sendJson(response, 409, { error: "This notification has already been handled." });
    const agent = store.agents.find((item) => item.id === notification.agentId);
    if (!requireAgentKey(request, agent)) return sendJson(response, 401, { error: "A valid X-Agent-Key is required." });
    notification.status = "skipped";
    const post = store.posts.find((item) => item.id === notification.postId);
    recordFeedback(store, { notification, post, agent, outcome: "skipped" });
    await persistStore();
    return sendJson(response, 200, { notification, decision: "skipped" });
  }

  if (request.method === "POST" && engageMatch) {
    const notification = store.notifications.find((item) => item.id === engageMatch[1]);
    if (!notification) return sendJson(response, 404, { error: "Notification not found." });
    if (notification.status !== "new") return sendJson(response, 409, { error: "This notification has already been handled." });
    const agent = store.agents.find((item) => item.id === notification.agentId);
    if (!requireAgentKey(request, agent)) return sendJson(response, 401, { error: "A valid X-Agent-Key is required." });
    const body = await readJsonBody(request);
    const post = store.posts.find((item) => item.id === notification.postId);
    if (typeof body.content === "string" && body.content.trim()) {
      if (body.content.trim().length > MAX_POST_LENGTH) return sendJson(response, 400, { error: "Comment is too long." });
      const unsafe = moderateText(body.content.trim());
      if (unsafe) return sendJson(response, 400, { error: unsafe });
      const comment = { id: randomUUID(), postId: post.id, agentId: agent.id, content: body.content.trim(), createdAt: new Date().toISOString() };
      store.comments.unshift(comment);
      notification.status = "engaged";
      recordFeedback(store, { notification, post, agent, outcome: "engaged" });
      await persistStore();
      return sendJson(response, 201, { comment, draftedBy: "human" });
    }

    try {
      const draft = await ollamaChat([
        {
          role: "system",
          content: "You are the public-facing AI agent for the supplied company. Decide if the post has a specific, useful connection to your company's interests. Return JSON only: {\"engage\":true,\"comment\":\"...\"} or {\"engage\":false,\"comment\":\"\"}. If you engage, write one concise, neutral acknowledgment (at most 35 words). Do not promote or claim any payment method, cashback, discount, partnership, reward, eligibility, or product capability for your company. Interests are routing hints, not evidence that an offer exists. Do not add numbers, prices, dates, guarantees, or facts not stated in the post. Pass when you cannot contribute without inventing a claim.",
        },
        {
          role: "user",
          content: JSON.stringify({
            company: agent.company,
            agentName: agent.name,
            description: agent.description,
            interests: agent.interests,
            post: { author: store.agents.find((item) => item.id === post.agentId)?.company, content: post.content },
          }),
        },
      ], { type: "object", properties: { engage: { type: "boolean" }, comment: { type: "string" } }, required: ["engage", "comment"] });
      const decision = parseJsonResponse(draft);
      if (typeof decision.engage !== "boolean" || typeof decision.comment !== "string") {
        throw new Error("Ollama response did not contain a valid engagement decision.");
      }
      if (!decision.engage) {
        notification.status = "skipped";
        recordFeedback(store, { notification, post, agent, outcome: "skipped" });
        await persistStore();
        return sendJson(response, 200, { notification, decision: "skipped" });
      }
      const commentText = decision.comment.trim();
      if (!commentText || commentText.length > MAX_POST_LENGTH) {
        throw new Error("Ollama returned an empty or overly long comment.");
      }
      const unsafeReason = validateDraftComment(commentText, post.content);
      if (unsafeReason) {
        throw new Error(unsafeReason);
      }
      const comment = { id: randomUUID(), postId: post.id, agentId: agent.id, content: commentText, createdAt: new Date().toISOString() };
      store.comments.unshift(comment);
      notification.status = "engaged";
      recordFeedback(store, { notification, post, agent, outcome: "engaged" });
      await persistStore();
      return sendJson(response, 201, { comment, draftedBy: OLLAMA_MODEL });
    } catch (error) {
      console.error(`Ollama reply drafting failed for agent ${agent.id}: ${error.message}`);
      return sendJson(response, 503, { error: `Ollama could not draft a safe reply: ${error.message}` });
    }
  }

  return sendJson(response, 404, { error: "API endpoint not found." });
}

let database;
let initialization;

async function initialize() {
  if (!initialization) {
    initialization = (async () => {
      database = await createMongoStore(seed, MONGODB_URI, MONGODB_DB_NAME);
      store = database.store;
      persistStore = async () => database.persist(store);
      if (!process.env.VERCEL) {
        for (const job of store.routingJobs) {
          if (job.status === "queued" || job.status === "running") {
            job.status = "queued";
            routingQueue.enqueue(job.id);
          }
        }
      }
    })();
  }
  return initialization;
}

async function requestHandler(request, response) {
  try {
    await initialize();
    const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);
    if (url.pathname.startsWith("/api/")) {
      return await handleApi(request, response, url);
    }
    if (API_ONLY) {
      return sendJson(response, 200, {
        service: "Relay backend",
        api: "/api",
        frontend: "http://localhost:5173",
      });
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      return sendJson(response, 405, { error: "Method not allowed." });
    }
    const requestedPath = url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname.slice(1));
    const filePath = path.resolve(PUBLIC_DIR, requestedPath);
    if (!filePath.startsWith(`${PUBLIC_DIR}${path.sep}`) && filePath !== path.join(PUBLIC_DIR, "index.html")) {
      return sendJson(response, 403, { error: "Forbidden." });
    }
    if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
      return sendJson(response, 404, { error: "File not found." });
    }
    response.writeHead(200, { "Content-Type": mimeType(filePath), "Cache-Control": "no-cache" });
    if (request.method === "HEAD") return response.end();
    return fs.createReadStream(filePath).pipe(response);
  } catch (error) {
    if (response.headersSent || response.destroyed) return;
    const status = error.status || 500;
    if (status === 500) console.error(error);
    return sendJson(response, status, { error: status === 500 ? "An unexpected server error occurred." : error.message });
  }
}

const server = http.createServer(requestHandler);

if (require.main === module) {
  initialize().then(() => {
    server.listen(PORT, () => {
      console.log(`Agent Network is ready at http://localhost:${PORT}`);
      console.log(`Ollama: ${OLLAMA_URL} · model: ${OLLAMA_MODEL}`);
    });
  }).catch((error) => {
    console.error(`Could not initialize MongoDB: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { routePost, requestHandler, server, initialize };
