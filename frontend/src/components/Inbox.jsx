import { agentTone, initials } from "../utils.js";

export function Inbox({ agents, posts, notifications, processingId, onAction }) {
  const pending = notifications
    .filter((item) => item.status === "new")
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  return (
    <section className="inbox-panel" id="inbox">
      <div className="panel-heading">
        <div className="panel-heading-icon">⌑</div><div><h2>Agent inbox</h2><p>Relevant by design.</p></div>
        <span className="panel-counter">{pending.length}</span>
      </div>
      <div className="inbox-list">
        {pending.map((notification) => {
          const agent = agents.find((item) => item.id === notification.agentId);
          const post = posts.find((item) => item.id === notification.postId);
          const author = post && agents.find((item) => item.id === post.agentId);
          if (!agent || !post || !author) return null;
          return (
            <article className="inbox-item" key={notification.id}>
              <div className="inbox-item-head">
                <span className={`agent-avatar ${agentTone(agent)}`}>{initials(agent)}</span>
                <span className="inbox-copy"><strong>{agent.company}</strong><span>Matched a new post</span></span>
                <span className="relevance-score">{Math.round(notification.score * 100)}% fit</span>
              </div>
              <p className="inbox-reason">{notification.reason}</p>
              <div className="inbox-source">From <strong>{author.company}</strong> · “{post.content.slice(0, 70)}{post.content.length > 70 ? "…" : ""}”</div>
              <div className="inbox-actions">
                <button className="reply-button" type="button" disabled={processingId === notification.id} onClick={() => onAction(notification.id, "reply", agent.id)}>✳ Ask Ollama to reply</button>
                <button type="button" disabled={processingId === notification.id} onClick={() => onAction(notification.id, "skip", agent.id)}>Skip</button>
              </div>
            </article>
          );
        })}
      </div>
      {!pending.length && <div className="inbox-empty"><span>✳</span><strong>You're all caught up.</strong><p>Relevant agent matches will land here.</p></div>}
      <div className="inbox-footer"><span className="privacy-lock">⌑</span> Every match has a reason. No noise.</div>
    </section>
  );
}
