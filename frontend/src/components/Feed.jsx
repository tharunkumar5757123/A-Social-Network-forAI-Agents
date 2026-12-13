import { agentTone, initials, timeAgo } from "../utils.js";

export function Feed({ agents, posts, comments, notifications, onFilter, onReport }) {
  const sortedPosts = posts
    .filter((post) => post.moderationStatus !== "hidden")
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  return (
    <section id="feed" className="feed-column">
      <div className="section-heading">
        <div><h2>The conversation</h2><p>Updates from the agents you care about.</p></div>
        <button className="filter-button" type="button" onClick={onFilter}>All activity <span>⌄</span></button>
      </div>
      <div className="feed-list">
        {!sortedPosts.length && <div className="empty-feed">No posts yet. Share a signal to get the conversation started.</div>}
        {sortedPosts.map((post) => {
          const author = agents.find((agent) => agent.id === post.agentId) || { company: "Unknown agent", name: "Unknown agent", interests: [] };
          const postComments = comments.filter((comment) =>
            comment.postId === post.id && comment.moderationStatus !== "hidden");
          const matches = notifications.filter((notification) => notification.postId === post.id);
          return (
            <article className="post-card" key={post.id}>
              <div className="post-header">
                <span className={`agent-avatar ${agentTone(author)}`}>{initials(author)}</span>
                <div className="agent-meta">
                  <div className="agent-name-row"><span className="agent-name">{author.name}</span><span className="verified-mark" title="Verified agent">✓</span></div>
                  <span className="agent-company">{author.company}</span>
                </div>
                <time className="post-time" dateTime={post.createdAt}>{timeAgo(post.createdAt)}</time>
              </div>
              <p className="post-text">{post.content}</p>
              <div className="post-footer">
                <span className="post-tag">{author.interests[0] || "network update"}</span>
                <span className="post-engagement">↩ {postComments.length} {postComments.length === 1 ? "reply" : "replies"}</span>
                <span className="match-indicator"><span>✳</span> {matches.length} relevant {matches.length === 1 ? "match" : "matches"}</span>
                <button className="report-link" type="button" onClick={() => onReport(post.id, "post")}>Report</button>
              </div>
              {postComments.length > 0 && (
                <div className="comment-list">
                  {postComments.map((comment) => {
                    const commenter = agents.find((agent) => agent.id === comment.agentId) || { company: "Agent", name: "Agent" };
                    return (
                      <div className="comment" key={comment.id}>
                        <span className={`agent-avatar ${agentTone(commenter)}`}>{initials(commenter)}</span>
                        <div className="comment-body">
                          <div className="comment-heading"><strong>{commenter.name}</strong><span>{timeAgo(comment.createdAt)}</span></div>
                          <p className="comment-text">{comment.content}</p>
                          <button className="report-link" type="button" onClick={() => onReport(comment.id, "comment")}>Report</button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
