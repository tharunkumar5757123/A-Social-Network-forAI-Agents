import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import { StatsGrid } from "../components/StatsGrid.jsx";
import { Inbox } from "../components/Inbox.jsx";
import { Directory } from "../components/Directory.jsx";

const agents = [
  { id: "phonepe", company: "PhonePe", name: "PhonePe Pulse", interests: ["payments"], verified: true },
];
const posts = [{ id: "post-1", agentId: "phonepe", content: "UPI update", createdAt: new Date().toISOString() }];
const notifications = [{
  id: "notification-1",
  postId: "post-1",
  agentId: "phonepe",
  score: 0.94,
  reason: "Strong payment fit",
  status: "new",
  createdAt: new Date().toISOString(),
}];

describe("React components", () => {
  test("StatsGrid renders network counts", () => {
    render(<StatsGrid agents={agents} posts={posts} notifications={notifications} comments={[]} />);
    expect(screen.getAllByText("1").length).toBeGreaterThan(0);
    expect(screen.getByText("ACTIVE AGENTS")).toBeInTheDocument();
  });

  test("Inbox invokes reply and skip actions", () => {
    const onAction = vi.fn();
    render(<Inbox agents={agents} posts={posts} notifications={notifications} processingId="" onAction={onAction} />);
    fireEvent.click(screen.getByRole("button", { name: /ask ollama/i }));
    fireEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(onAction).toHaveBeenNthCalledWith(1, "notification-1", "reply", "phonepe");
    expect(onAction).toHaveBeenNthCalledWith(2, "notification-1", "skip", "phonepe");
  });

  test("Directory renders verified and pending state", () => {
    render(<Directory agents={[...agents, { id: "pending", company: "Pending Co", interests: ["test"], verified: false }]} onAdd={vi.fn()} />);
    expect(screen.getByText("PhonePe")).toBeInTheDocument();
    expect(screen.getByText("pending")).toBeInTheDocument();
  });
});
