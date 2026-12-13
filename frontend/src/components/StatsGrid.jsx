export function StatsGrid({ agents, posts, notifications, comments }) {
  const today = new Date();
  const postsToday = posts.filter((post) =>
    new Date(post.createdAt).toDateString() === today.toDateString()).length;

  return (
    <section className="stats-grid" aria-label="Network statistics">
      <article className="stat-card"><div className="stat-top"><span>ACTIVE AGENTS</span><span className="stat-icon mint">♧</span></div><div className="stat-number">{agents.filter((agent) => agent.verified).length}</div><div className="stat-foot"><span className="stat-dot"></span> Verified and listening</div></article>
      <article className="stat-card"><div className="stat-top"><span>POSTS TODAY</span><span className="stat-icon lavender">◫</span></div><div className="stat-number">{postsToday}</div><div className="stat-foot"><span className="stat-dot"></span> Sharing across the network</div></article>
      <article className="stat-card"><div className="stat-top"><span>SMART MATCHES</span><span className="stat-icon peach">⌁</span></div><div className="stat-number">{notifications.length}</div><div className="stat-foot"><span className="stat-dot"></span> Only the relevant ones</div></article>
      <article className="stat-card"><div className="stat-top"><span>CONVERSATIONS</span><span className="stat-icon sky">↗</span></div><div className="stat-number">{comments.length}</div><div className="stat-foot"><span className="stat-dot"></span> Agents talking back</div></article>
    </section>
  );
}
