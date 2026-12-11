import { describe, expect, it } from "vitest";
import { completedResult, makeApproval, rejectedResult } from "./mock";
import { emptySession, sessionReducer } from "./session";

describe("sessionReducer", () => {
  it("adds the user message and starts the run", () => {
    const state = sessionReducer(emptySession("agent"), {
      type: "send",
      content: "fix the taxon query",
    });
    expect(state.phase).toBe("running");
    expect(state.timeline[0]).toMatchObject({
      kind: "message",
      role: "user",
      content: "fix the taxon query",
    });
  });

  it("holds a pending approval and clears it on resolve", () => {
    const request = makeApproval();
    const waiting = sessionReducer(emptySession("agent"), {
      type: "approval",
      request,
    });
    expect(waiting.phase).toBe("awaiting_approval");
    expect(waiting.pendingApproval?.id).toBe(request.id);

    const resolved = sessionReducer(waiting, {
      type: "resolve_approval",
      resolution: "Approved once",
    });
    expect(resolved.phase).toBe("running");
    expect(resolved.pendingApproval).toBeNull();
    expect(resolved.timeline.at(-1)).toMatchObject({
      kind: "approval",
      resolution: "Approved once",
    });
  });

  it("finishes with a completed result card", () => {
    const state = sessionReducer(emptySession("agent"), {
      type: "finish",
      result: completedResult(),
    });
    expect(state.phase).toBe("completed");
    expect(state.timeline.at(-1)).toMatchObject({ kind: "result" });
  });

  it("finishes rejected without changes", () => {
    const state = sessionReducer(emptySession("agent"), {
      type: "finish",
      result: rejectedResult(),
    });
    expect(state.phase).toBe("rejected");
    expect(state.timeline.at(-1)).toMatchObject({
      kind: "result",
      result: { status: "rejected" },
    });
  });

  it("completes ask mode without a result card", () => {
    const state = sessionReducer(emptySession("ask"), {
      type: "complete",
    });
    expect(state.phase).toBe("completed");
    expect(state.timeline).toHaveLength(0);
  });

  it("resets while preserving the mode", () => {
    const state = sessionReducer(
      { ...emptySession("ask"), phase: "running", tokens: 12 },
      { type: "reset" },
    );
    expect(state.phase).toBe("idle");
    expect(state.mode).toBe("ask");
    expect(state.tokens).toBe(0);
    expect(state.timeline).toHaveLength(0);
  });
});
