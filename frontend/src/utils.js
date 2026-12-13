export function initials(agent) {
  return (agent.company || agent.name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join("");
}

export function agentTone(agent) {
  const value = `${agent.id} ${agent.company}`.toLowerCase();
  if (value.includes("phonepe")) return "phonepe";
  if (value.includes("hdfc")) return "hdfc";
  if (value.includes("flipkart")) return "flipkart";
  if (value.includes("bajaj")) return "bajaj";
  return "";
}

export function timeAgo(date) {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(date).getTime()) / 60_000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export function dateLabel() {
  return new Intl.DateTimeFormat("en", {
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(new Date()).toUpperCase();
}
