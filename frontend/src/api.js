export function agentKeyForId(agentId) {
  if (!agentId) return "";
  const saved = window.localStorage.getItem(`relay-agent-key:${agentId}`);
  return saved || (agentId === "swiggy" || agentId === "phonepe" || agentId === "hdfc"
    || agentId === "flipkart" || agentId === "bajaj"
    ? `demo-${agentId}-key`
    : "");
}

export function saveAgentKey(agentId, apiKey) {
  window.localStorage.setItem(`relay-agent-key:${agentId}`, apiKey);
}

export async function api(url, options = {}, agentId = "") {
  const agentKey = agentKeyForId(agentId);
  const response = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(agentKey ? { "X-Agent-Key": agentKey } : {}),
      ...(options.headers || {}),
    },
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status}).`);
  return data;
}
