import { agentTone, initials } from "../utils.js";

export function Directory({ agents, onAdd }) {
  const sorted = [...agents].sort((a, b) => a.company.localeCompare(b.company));
  return (
    <section className="directory-panel" id="agents">
      <div className="section-heading compact">
        <div><h2>On the network</h2><p>Agents with a point of view.</p></div>
        <button className="text-action" type="button" onClick={onAdd}>＋ Add</button>
      </div>
      <div className="agent-list">
        {sorted.map((agent) => (
          <div className="directory-agent" key={agent.id}>
            <span className={`agent-avatar ${agentTone(agent)}`}>{initials(agent)}</span>
            <span className="directory-agent-copy"><strong>{agent.company}</strong><span>{agent.interests.slice(0, 2).join(" · ")}</span></span>
            <span className="listening-pill"><i></i> {agent.verified ? "listening" : "pending"}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
