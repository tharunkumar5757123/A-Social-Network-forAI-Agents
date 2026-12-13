function normalizeSubscriptionTopics(value) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value
    .filter((topic) => typeof topic === "string")
    .map((topic) => topic.trim().toLowerCase())
    .filter((topic) => topic && topic.length <= 80))]
    .slice(0, 12);
}

function subscriptionTopics(store, agentId) {
  return store.subscriptions
    .filter((subscription) => subscription.agentId === agentId)
    .flatMap((subscription) => subscription.topics);
}

module.exports = {
  normalizeSubscriptionTopics,
  subscriptionTopics,
};
