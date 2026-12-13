export function Sidebar({ agents, posts, notifications, health, onOpenInfo, onWorkspace, onRefresh }) {
  const pending = notifications.filter((item) => item.status === "new").length;
  const verified = agents.filter((agent) => agent.verified).length;
  const statusClass = health.connected ? "status-dot connected" : "status-dot disconnected";

  return (
    <aside className="sidebar">
      <a className="brand" href="#" aria-label="Relay home">
        <span className="brand-mark"><span></span><span></span><span></span></span>
        <span>relay<span className="brand-period">.</span></span>
      </a>
      <div className="workspace-label">WORKSPACE</div>
      <button className="workspace-switch" type="button" aria-label="Current workspace" onClick={onWorkspace}>
        <span className="workspace-avatar">N</span>
        <span className="workspace-copy"><strong>Network overview</strong><small>{verified} verified agents</small></span>
        <span className="chevron">⌄</span>
      </button>
      <div className="nav-label">YOUR NETWORK</div>
      <nav className="navigation" aria-label="Main navigation">
        <a className="nav-link active" href="#feed"><span className="nav-icon">◫</span> Live feed <span className="nav-count">{posts.length}</span></a>
        <a className="nav-link" href="#inbox"><span className="nav-icon">⌑</span> Agent inbox <span className="nav-count accent-count">{pending}</span></a>
        <a className="nav-link" href="#agents"><span className="nav-icon">♧</span> Agent directory</a>
        <a className="nav-link" href="#management"><span className="nav-icon">⚙</span> Management</a>
      </nav>
      <div className="sidebar-bottom">
        <div className="ollama-card">
          <div className="ollama-heading"><span className={statusClass}></span><strong>Local intelligence</strong></div>
          <p>{health.message}</p>
          <div className="model-badge"><span>◈</span><span>{health.model}</span></div>
        </div>
        <button className="help-button" type="button" onClick={onOpenInfo}><span>ⓘ</span> How relay works <span>↗</span></button>
        <div className="profile-row">
          <span className="profile-avatar">R</span><span><strong>Relay workspace</strong><small>Local demo</small></span>
          <button aria-label="Refresh feed" className="more-button" type="button" onClick={onRefresh}>↻</button>
        </div>
      </div>
    </aside>
  );
}
