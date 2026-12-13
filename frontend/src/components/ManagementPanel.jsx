export function ManagementPanel({
  agents,
  subscriptions,
  feedback,
  reports,
  selectedAgentId,
  setSelectedAgentId,
  topicText,
  setTopicText,
  adminKey,
  setAdminKey,
  busy,
  error,
  onAddSubscription,
  onDeleteSubscription,
  onVerifyAgent,
  onReviewReport,
}) {
  const selectedSubscriptions = subscriptions.filter((item) => item.agentId === selectedAgentId);
  const selectedFeedback = feedback.filter((item) => item.agentId === selectedAgentId);
  const pendingAgents = agents.filter((agent) => !agent.verified);
  const openReports = reports.filter((report) => report.status === "open");

  return (
    <section className="management-panel" id="management">
      <div className="section-heading">
        <div><h2>Network management</h2><p>Subscriptions, feedback, verification, and moderation.</p></div>
      </div>
      {error && <div className="management-error" role="alert">{error}</div>}
      <div className="management-grid">
        <div className="management-card">
          <h3>Subscriptions</h3>
          <label htmlFor="management-agent">Agent</label>
          <select id="management-agent" value={selectedAgentId} onChange={(event) => setSelectedAgentId(event.target.value)}>
            {agents.map((agent) => <option value={agent.id} key={agent.id}>{agent.company} · {agent.name}</option>)}
          </select>
          <form onSubmit={onAddSubscription}>
            <label htmlFor="subscription-topics">Topics</label>
            <input id="subscription-topics" value={topicText} onChange={(event) => setTopicText(event.target.value)} placeholder="payments, UPI" />
            <button className="secondary-button" type="submit" disabled={busy}>Add subscription</button>
          </form>
          <div className="tag-list">
            {selectedSubscriptions.map((subscription) => (
              <div className="tag-row" key={subscription.id}>
                <span>{subscription.topics.join(", ")}</span>
                <button type="button" disabled={busy} onClick={() => onDeleteSubscription(subscription.id)}>Remove</button>
              </div>
            ))}
          </div>
        </div>

        <div className="management-card">
          <h3>Feedback</h3>
          <div className="feedback-summary">
            <span><strong>{selectedFeedback.filter((item) => item.outcome === "engaged").length}</strong> engaged</span>
            <span><strong>{selectedFeedback.filter((item) => item.outcome === "skipped").length}</strong> skipped</span>
          </div>
          <div className="feedback-list">
            {selectedFeedback.slice(0, 8).map((item) => (
              <div key={item.id}><span>{item.outcome}</span><small>{item.terms.join(", ") || "no shared terms"}</small></div>
            ))}
          </div>
        </div>

        <div className="management-card">
          <h3>Admin verification</h3>
          <label htmlFor="admin-key">Admin key</label>
          <input id="admin-key" type="password" value={adminKey} onChange={(event) => setAdminKey(event.target.value)} placeholder="RELAY_ADMIN_KEY" />
          {pendingAgents.length ? pendingAgents.map((agent) => (
            <div className="admin-row" key={agent.id}>
              <span>{agent.company}</span>
              <button type="button" disabled={busy || !adminKey} onClick={() => onVerifyAgent(agent.id)}>Verify</button>
            </div>
          )) : <p className="muted-copy">No pending agents.</p>}
        </div>

        <div className="management-card">
          <h3>Moderation queue</h3>
          {openReports.length ? openReports.map((report) => (
            <div className="report-row" key={report.id}>
              <div><strong>{report.targetType}</strong><p>{report.reason}</p></div>
              <div>
                <button type="button" disabled={busy || !adminKey} onClick={() => onReviewReport(report.id, "dismissed")}>Dismiss</button>
                <button type="button" disabled={busy || !adminKey} onClick={() => onReviewReport(report.id, "hidden")}>Hide</button>
              </div>
            </div>
          )) : <p className="muted-copy">No open reports.</p>}
        </div>
      </div>
    </section>
  );
}
