import { describe, expect, it } from "vitest";
import type { ApiSession } from "./kairoClient";
import {
  countDiff,
  eventActions,
  hydrateSession,
  parseDiff,
  toApproval,
  type ApiEnvelope,
} from "./events";
import { emptySession, sessionReducer } from "./session";

const snapshot: ApiSession = {
  id: "s1",
  workspace: "/tmp/repo",
  mode: "agent",
  edit_policy: "confirm",
  model: "deepseek-v4-flash",
  running: false,
  pending_approval: null,
  messages: [
    { role: "user", content: "fix it", ts: "t1" },
    { role: "assistant", content: "done", ts: "t2" },
  ],
  plan: {
    objective: "fix tests",
    steps: [{ text: "patch", done: true }],
  },
  changes: [{ path: "a.txt", stats: "+2 -1" }],
  verification: [{ command: "cargo test", success: true, summary: "ok" }],
  usage: { input_tokens: 100, output_tokens: 20, elapsed_ms: 1500 },
  last_seq: 7,
  created_at: "t0",
  updated_at: "t2",
};

describe("parseDiff", () => {
  it("classifies unified diff lines", () => {
    const lines = parseDiff(
      "--- a/a.txt\n+++ b/a.txt\n@@ -1 +1,2 @@\n same\n-old\n+new\n",
    );
    expect(lines.map((line) => line.kind)).toEqual([
      "meta",
      "meta",
      "meta",
      "context",
      "delete",
      "add",
    ]);
    expect(countDiff(lines)).toEqual({ added: 1, removed: 1 });
  });

  it("handles empty previews", () => {
    expect(parseDiff(undefined)).toEqual([]);
    expect(parseDiff("")).toEqual([]);
  });
});

describe("hydrateSession", () => {
  it("restores messages, plan, changes and usage", () => {
    const state = hydrateSession(snapshot);
    expect(state.mode).toBe("agent");
    expect(state.phase).toBe("idle");
    expect(state.timeline).toHaveLength(2);
    expect(state.plan[0]).toMatchObject({ text: "patch", done: true });
    expect(state.changes[0]).toEqual({ path: "a.txt", added: 2, removed: 1 });
    expect(state.verification).toHaveLength(1);
    expect(state.tokens).toBe(120);
  });

  it("restores a pending approval", () => {
    const state = hydrateSession({
      ...snapshot,
      running: true,
      pending_approval: {
        id: "a1",
        kind: "file_edit",
        summary: "write a.txt",
        reason: "needs approval",
        paths: ["a.txt"],
        preview: "-old\n+new\n",
      },
    });
    expect(state.phase).toBe("awaiting_approval");
    expect(state.pendingApproval?.id).toBe("a1");
    expect(state.pendingApproval?.added).toBe(1);
    expect(state.pendingApproval?.removed).toBe(1);
    expect(state.timeline.at(-1)?.kind).toBe("approval");
  });
});

describe("toApproval", () => {
  it("maps kind, path and diff counts", () => {
    const approval = toApproval({
      id: "a1",
      kind: "file_edit",
      summary: "patch",
      reason: "why",
      paths: ["src/lib.rs"],
      preview: "--- /dev/null\n+++ proposed\n+one\n+two\n",
    });
    expect(approval.kind).toBe("file edit");
    expect(approval.path).toBe("src/lib.rs");
    expect(approval.added).toBe(2);
    expect(approval.removed).toBe(0);
  });
});

describe("eventActions", () => {
  const envelope = (event: ApiEnvelope["event"]): ApiEnvelope => ({
    seq: 1,
    ts: "t1",
    event,
  });

  it("merges text deltas through the reducer", () => {
    const state = emptySession("agent");
    let next = sessionReducer(
      state,
      eventActions(
        envelope({ type: "text_delta", content: "hel" }),
        state,
      )[0],
    );
    next = sessionReducer(
      next,
      eventActions(
        envelope({ type: "text_delta", content: "lo" }),
        next,
      )[0],
    );
    expect(next.timeline).toHaveLength(1);
    expect(next.timeline[0]).toMatchObject({
      kind: "message",
      role: "assistant",
      content: "hello",
    });
  });

  it("maps tool lifecycle events", () => {
    const state = emptySession("agent");
    const [started] = eventActions(
      envelope({
        type: "tool_started",
        id: "3",
        tool: "write_file",
        summary: "write a.txt",
      }),
      state,
    );
    const running = sessionReducer(state, started);
    expect(running.current).toBe("write_file write a.txt");

    const [completed] = eventActions(
      envelope({
        type: "tool_completed",
        id: "3",
        tool: "write_file",
        success: true,
        summary: "write_file ok",
      }),
      running,
    );
    const done = sessionReducer(running, completed);
    expect(done.timeline[0]).toMatchObject({
      kind: "activity",
      activity: { status: "done" },
    });
  });

  it("reports completed_unverified honestly", () => {
    const state = emptySession("agent");
    const actions = eventActions(
      envelope({
        type: "finished",
        result: {
          run_id: "r",
          status: "completed_unverified",
          success: true,
          summary: "done without checks",
          changed_files: [],
          steps: 2,
          model_turns: 1,
          duration_ms: 1000,
          stop_reason: "CompletedUnverified",
          log_path: "log",
          usage: { input_tokens: 10, output_tokens: 5 },
        },
      }),
      state,
    );
    const next = sessionReducer(
      sessionReducer(state, actions[0]),
      actions[1],
    );
    expect(next.phase).toBe("completed");
    expect(next.timeline.at(-1)).toMatchObject({
      kind: "result",
      result: { status: "unverified", title: "completed · unverified" },
    });
  });

  it("finishes with a result card and usage", () => {
    const state = {
      ...emptySession("agent"),
      phase: "running" as const,
      changes: [{ path: "a.txt", added: 1, removed: 0 }],
    };
    const actions = eventActions(
      envelope({
        type: "finished",
        result: {
          run_id: "r",
          status: "completed",
          success: true,
          summary: "done",
          changed_files: ["a.txt"],
          steps: 2,
          model_turns: 1,
          duration_ms: 1500,
          stop_reason: "TaskComplete",
          log_path: "log",
          usage: { input_tokens: 100, output_tokens: 20 },
        },
      }),
      state,
    );
    let next = sessionReducer(state, actions[0]);
    next = sessionReducer(next, actions[1]);
    expect(next.phase).toBe("completed");
    expect(next.tokens).toBe(120);
    expect(next.elapsed).toBe(2);
    expect(next.timeline.at(-1)).toMatchObject({
      kind: "result",
      result: { status: "completed", summary: "done" },
    });
    const result = next.timeline.at(-1);
    expect(result?.kind === "result" ? result.result.changed : []).toEqual([
      { path: "a.txt", added: 1, removed: 0 },
    ]);
  });
});
