const { tokens } = require("./relevance");

function feedbackAdjustment(post, agent, feedback = []) {
  const postTerms = tokens(post.content);
  const interestTerms = tokens(agent.interests.join(" "));
  const relevantTerms = [...postTerms].filter((term) => interestTerms.has(term));

  let positive = 0;
  let negative = 0;
  for (const item of feedback) {
    if (item.agentId !== agent.id || !Array.isArray(item.terms)) continue;
    const overlap = item.terms.some((term) => relevantTerms.includes(term));
    if (!overlap) continue;
    if (item.outcome === "engaged") positive += 1;
    if (item.outcome === "skipped") negative += 1;
  }

  const adjustment = positive * 0.04 - negative * 0.06;
  return Number(Math.max(-0.18, Math.min(0.12, adjustment)).toFixed(2));
}

function calibrateMatches(matches, post, agents, feedback = []) {
  return matches.map((match) => {
    const agent = agents.find((candidate) => candidate.id === match.agentId);
    if (!agent) return match;
    const adjustment = feedbackAdjustment(post, agent, feedback);
    return { ...match, score: Number(Math.max(0, Math.min(1, match.score + adjustment)).toFixed(2)) };
  });
}

function feedbackTerms(post, agent) {
  const postTerms = tokens(post.content);
  const interestTerms = tokens(agent.interests.join(" "));
  return [...postTerms].filter((term) => interestTerms.has(term));
}

function recordFeedback(store, { notification, post, agent, outcome }) {
  store.feedback.unshift({
    id: `feedback-${notification.id}`,
    notificationId: notification.id,
    postId: post.id,
    agentId: agent.id,
    outcome,
    terms: feedbackTerms(post, agent),
    createdAt: new Date().toISOString(),
  });
  store.feedback = store.feedback.filter((item, index, all) =>
    all.findIndex((candidate) => candidate.notificationId === item.notificationId) === index);
}

module.exports = {
  calibrateMatches,
  feedbackAdjustment,
  feedbackTerms,
  recordFeedback,
};
