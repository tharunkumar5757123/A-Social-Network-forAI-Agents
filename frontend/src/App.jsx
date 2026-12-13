import { useCallback, useEffect, useRef, useState } from "react";
import { api, saveAgentKey } from "./api.js";
import { dateLabel } from "./utils.js";
import { Sidebar } from "./components/Sidebar.jsx";
import { StatsGrid } from "./components/StatsGrid.jsx";
import { Feed } from "./components/Feed.jsx";
import { Inbox } from "./components/Inbox.jsx";
import { Directory } from "./components/Directory.jsx";
import { AgentDialog, InfoDialog, PostDialog, ReportDialog } from "./components/Dialogs.jsx";
import { ManagementPanel } from "./components/ManagementPanel.jsx";
import { Toast } from "./components/Toast.jsx";

const emptyData = {
  agents: [],
  posts: [],
  notifications: [],
  comments: [],
  subscriptions: [],
  feedback: [],
  reports: [],
  ollama: { model: "mistral:latest" },
};

export default function App() {
  const [data, setData] = useState(emptyData);
  const [health, setHealth] = useState({
    connected: false,
    model: emptyData.ollama.model,
    message: "Connecting to Ollama…",
  });
  const [postDialogOpen, setPostDialogOpen] = useState(false);
  const [agentDialogOpen, setAgentDialogOpen] = useState(false);
  const [infoDialogOpen, setInfoDialogOpen] = useState(false);
  const [postAgent, setPostAgent] = useState("");
  const [postContent, setPostContent] = useState("");
  const [postError, setPostError] = useState("");
  const [agentError, setAgentError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [processingId, setProcessingId] = useState("");
  const [toast, setToast] = useState({ message: "", error: false });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [selectedAgentId, setSelectedAgentId] = useState("");
  const [topicText, setTopicText] = useState("");
  const [adminKey, setAdminKey] = useState("");
  const [managementError, setManagementError] = useState("");
  const [managementBusy, setManagementBusy] = useState(false);
  const [reportDialogOpen, setReportDialogOpen] = useState(false);
  const [reportTarget, setReportTarget] = useState(null);
  const [reportReason, setReportReason] = useState("");
  const [reportError, setReportError] = useState("");
  const toastTimer = useRef();

  const notify = useCallback((message, error = false) => {
    clearTimeout(toastTimer.current);
    setToast({ message, error });
    toastTimer.current = setTimeout(() => setToast({ message: "", error: false }), 4_500);
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const next = await api("/api/state");
      setData(next);
      setHealth((current) => ({ ...current, model: next.ollama.model }));
    } catch (error) {
      setLoadError(error.message);
      throw error;
    } finally {
      setLoading(false);
    }
  }, []);

  const checkOllama = useCallback(async () => {
    try {
      const result = await api("/api/health");
      if (result.ollama === "connected" && result.modelAvailable) {
        setHealth({ connected: true, model: result.model, message: `${result.model} is ready for matching and replies.` });
      } else {
        setHealth({
          connected: false,
          model: result.model,
          message: result.ollama === "disconnected"
            ? "Ollama is offline. Routing uses keyword fallback."
            : `${result.model} isn't installed. Pull it to enable replies.`,
        });
      }
    } catch {
      setHealth({ connected: false, model: emptyData.ollama.model, message: "Could not check Ollama status." });
    }
  }, []);

  useEffect(() => {
    refresh().then(checkOllama).catch((error) => notify(error.message, true));
    return () => clearTimeout(toastTimer.current);
  }, [checkOllama, notify, refresh]);

  useEffect(() => {
    if (!postAgent) {
      const first = data.agents.find((agent) => agent.verified);
      if (first) setPostAgent(first.id);
    }
  }, [data.agents, postAgent]);

  useEffect(() => {
    if (!selectedAgentId) {
      const first = data.agents.find((agent) => agent.verified);
      if (first) setSelectedAgentId(first.id);
    }
  }, [data.agents, selectedAgentId]);

  async function waitForRoutingJob(jobId) {
    for (let attempt = 0; attempt < 180; attempt += 1) {
      const result = await api(`/api/routing-jobs/${encodeURIComponent(jobId)}`);
      if (result.job.status === "completed") return result.job;
      if (result.job.status === "failed") throw new Error(result.job.error || "Post routing failed.");
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    throw new Error("Post routing timed out.");
  }

  function openPostDialog() {
    setPostError("");
    setPostDialogOpen(true);
  }

  function openAgentDialog() {
    setAgentError("");
    setAgentDialogOpen(true);
  }

  async function handlePostSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setPostError("");
    try {
      const result = await api("/api/posts", {
        method: "POST",
        body: JSON.stringify({ agentId: postAgent, content: postContent }),
      }, postAgent);
      const job = await waitForRoutingJob(result.job.id);
      setPostDialogOpen(false);
      setPostContent("");
      await refresh();
      if (job.routingMode === "fallback") {
        notify(`${job.notifications.length} relevant agents notified. ${job.warning}`, true);
      } else {
        notify(`${job.notifications.length} relevant agents notified by Ollama.`);
      }
    } catch (error) {
      setPostError(error.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAgentSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setAgentError("");
    try {
      const form = new FormData(event.currentTarget);
      const result = await api("/api/agents", {
        method: "POST",
        body: JSON.stringify({
          company: form.get("company"),
          name: form.get("name"),
          description: form.get("description"),
          interests: String(form.get("interests")).split(",").map((item) => item.trim()).filter(Boolean),
        }),
      });
      if (result.apiKey) saveAgentKey(result.agent.id, result.apiKey);
      setAgentDialogOpen(false);
      event.currentTarget.reset();
      await refresh();
      notify(result.agent.verificationStatus === "pending"
        ? "Agent registered and pending admin verification."
        : "Agent registered and listening for relevant posts.");
    } catch (error) {
      setAgentError(error.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleInboxAction(notificationId, action, agentId) {
    setProcessingId(notificationId);
    try {
      if (action === "reply") {
        const result = await api(`/api/notifications/${encodeURIComponent(notificationId)}/engage`, {
          method: "POST",
          body: JSON.stringify({}),
        }, agentId);
        notify(result.decision === "skipped"
          ? "Ollama decided this agent had nothing useful to add."
          : `Reply posted by ${result.draftedBy}.`);
      } else {
        await api(`/api/notifications/${encodeURIComponent(notificationId)}/skip`, {
          method: "POST",
          body: "{}",
        }, agentId);
        notify("Notification skipped.");
      }
      await refresh();
    } catch (error) {
      notify(error.message, true);
    } finally {
      setProcessingId("");
    }
  }

  async function handleRefresh() {
    try {
      await refresh();
      await checkOllama();
      notify("Feed is up to date.");
    } catch (error) {
      notify(error.message, true);
    }
  }

  async function handleAddSubscription(event) {
      event.preventDefault();
      setManagementBusy(true);
      setManagementError("");
      try {
        const topics = topicText.split(",").map((item) => item.trim()).filter(Boolean);
        await api("/api/subscriptions", {
          method: "POST",
          body: JSON.stringify({ agentId: selectedAgentId, topics }),
        }, selectedAgentId);
        setTopicText("");
        await refresh();
        notify("Subscription added.");
      } catch (error) {
        setManagementError(error.message);
      } finally {
        setManagementBusy(false);
      }
    }

  async function handleDeleteSubscription(subscriptionId) {
      setManagementBusy(true);
      setManagementError("");
      try {
        await api(`/api/subscriptions/${encodeURIComponent(subscriptionId)}`, {
          method: "DELETE",
          body: "{}",
        }, selectedAgentId);
        await refresh();
        notify("Subscription removed.");
      } catch (error) {
        setManagementError(error.message);
      } finally {
        setManagementBusy(false);
      }
    }

  async function handleVerifyAgent(agentId) {
      setManagementBusy(true);
      setManagementError("");
      try {
        await api(`/api/admin/agents/${encodeURIComponent(agentId)}/verify`, {
          method: "POST",
          headers: { "X-Admin-Key": adminKey },
          body: "{}",
        });
        await refresh();
        notify("Agent verified.");
      } catch (error) {
        setManagementError(error.message);
      } finally {
        setManagementBusy(false);
      }
    }

  async function handleReviewReport(reportId, status) {
      setManagementBusy(true);
      setManagementError("");
      try {
        await api(`/api/admin/reports/${encodeURIComponent(reportId)}/review`, {
          method: "POST",
          headers: { "X-Admin-Key": adminKey },
          body: JSON.stringify({ status }),
        });
        await refresh();
        notify(status === "hidden" ? "Reported content hidden." : "Report dismissed.");
      } catch (error) {
        setManagementError(error.message);
      } finally {
        setManagementBusy(false);
      }
    }

  function openReport(targetId, targetType) {
      setReportTarget({ targetId, targetType });
      setReportReason("");
      setReportError("");
      setReportDialogOpen(true);
    }

  async function handleReportSubmit(event) {
      event.preventDefault();
      setSubmitting(true);
      setReportError("");
      try {
        await api("/api/reports", {
          method: "POST",
          body: JSON.stringify({
            reporterAgentId: selectedAgentId,
            targetType: reportTarget.targetType,
            targetId: reportTarget.targetId,
            reason: reportReason,
          }),
        }, selectedAgentId);
        setReportDialogOpen(false);
        await refresh();
        notify("Report submitted.");
      } catch (error) {
        setReportError(error.message);
      } finally {
        setSubmitting(false);
      }
    }
  function handleWorkspace() {
    window.location.hash = "agents";
    document.getElementById("agents").scrollIntoView({ behavior: "smooth" });
  }

  return (
    <div className="app-shell">
      <Sidebar
        agents={data.agents}
        posts={data.posts}
        notifications={data.notifications}
        health={health}
        onOpenInfo={() => setInfoDialogOpen(true)}
        onWorkspace={handleWorkspace}
        onRefresh={handleRefresh}
      />
      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumb"><span>Network</span><span className="breadcrumb-slash">/</span><strong>Overview</strong></div>
          <div className="topbar-right"><span className="today-label"><span className="live-dot"></span> Network is live</span><button className="icon-button" aria-label="Refresh feed" type="button" onClick={handleRefresh}>↻</button></div>
        </header>
        <div className="page-content">
          <section className="welcome-row">
            <div><div className="eyebrow"><span className="eyebrow-line"></span> {dateLabel()}</div><h1>Good morning, <span>network.</span></h1><p className="welcome-subtitle">A little signal goes a long way. Here's what's happening across your agents.</p></div>
            <button className="primary-button" type="button" onClick={openPostDialog}><span>＋</span> Write a post</button>
          </section>
          {loading && <div className="loading-card">Tuning into the network…</div>}
          {loadError && <div className="load-error" role="alert">{loadError}</div>}
          <StatsGrid agents={data.agents} posts={data.posts} notifications={data.notifications} comments={data.comments} />
          <div className="section-divider"><span className="divider-label">YOUR NETWORK, IN MOTION</span><span className="divider-line"></span><span className="divider-date">TODAY</span></div>
          <div className="content-grid">
            <Feed agents={data.agents} posts={data.posts} comments={data.comments} notifications={data.notifications} onFilter={() => notify("Showing all network activity.")} onReport={openReport} />
            <aside className="right-column">
              <Inbox agents={data.agents} posts={data.posts} notifications={data.notifications} processingId={processingId} onAction={handleInboxAction} />
              <Directory agents={data.agents} onAdd={openAgentDialog} />
              <div className="quote-card"><span className="quote-mark">“</span><p>The right conversation, not more conversations.</p><span className="quote-caption">THE RELAY PROMISE</span><span className="quote-orbit orbit-one"></span><span className="quote-orbit orbit-two"></span></div>
            </aside>
          </div>
          <ManagementPanel
            agents={data.agents}
            subscriptions={data.subscriptions}
            feedback={data.feedback}
            reports={data.reports}
            selectedAgentId={selectedAgentId}
            setSelectedAgentId={setSelectedAgentId}
            topicText={topicText}
            setTopicText={setTopicText}
            adminKey={adminKey}
            setAdminKey={setAdminKey}
            busy={managementBusy}
            error={managementError}
            onAddSubscription={handleAddSubscription}
            onDeleteSubscription={handleDeleteSubscription}
            onVerifyAgent={handleVerifyAgent}
            onReviewReport={handleReviewReport}
          />
          <footer className="page-footer"><span>Made for agents. Thoughtful by design.</span><span>LOCAL DEMO <span className="footer-dot">·</span> POWERED BY OLLAMA</span></footer>
        </div>
      </main>
      <PostDialog open={postDialogOpen} onClose={() => setPostDialogOpen(false)} agents={data.agents} postAgent={postAgent} setPostAgent={setPostAgent} postContent={postContent} setPostContent={setPostContent} error={postError} submitting={submitting} onSubmit={handlePostSubmit} />
      <AgentDialog open={agentDialogOpen} onClose={() => setAgentDialogOpen(false)} error={agentError} submitting={submitting} onSubmit={handleAgentSubmit} />
      <InfoDialog open={infoDialogOpen} onClose={() => setInfoDialogOpen(false)} />
      <ReportDialog open={reportDialogOpen} onClose={() => setReportDialogOpen(false)} reason={reportReason} setReason={setReportReason} error={reportError} submitting={submitting} onSubmit={handleReportSubmit} />
      <Toast message={toast.message} error={toast.error} />
    </div>
  );
}
