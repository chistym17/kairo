import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { emptySession } from "../lib/session";
import type { SessionState } from "../lib/types";
import { Transcript } from "./Transcript";

function renderTranscript(state: SessionState) {
  return render(
    <Transcript
      state={state}
      onApprove={() => {}}
      onReject={() => {}}
      onDiff={() => {}}
    />,
  );
}

describe("Transcript", () => {
  it("groups tool activity and hides internal noise", () => {
    const state: SessionState = {
      ...emptySession("agent"),
      timeline: [
        {
          kind: "activity",
          id: "a1",
          activity: {
            id: "a1",
            tool: "read_file",
            arg: "read_file src/a.ts",
            status: "done",
          },
        },
        {
          kind: "activity",
          id: "a2",
          activity: {
            id: "a2",
            tool: "search_code",
            arg: "search_code verify",
            status: "done",
          },
        },
        {
          kind: "activity",
          id: "a3",
          activity: {
            id: "a3",
            tool: "no_tool_call",
            arg: "no_tool_call",
            status: "failed",
          },
        },
      ],
    };
    const { container } = renderTranscript(state);
    expect(container.querySelectorAll(".activity-group")).toHaveLength(1);
    expect(screen.getByText("2 tools")).toBeTruthy();
    expect(screen.queryByText("no_tool_call")).toBeNull();
    expect(screen.getByText("src/a.ts")).toBeTruthy();
  });

  it("does not repeat the assistant answer in the result card", () => {
    const answer = "The change is ready.";
    const state: SessionState = {
      ...emptySession("agent"),
      timeline: [
        {
          kind: "message",
          id: "m1",
          role: "assistant",
          content: answer,
        },
        {
          kind: "result",
          id: "r1",
          result: {
            status: "unverified",
            title: "completed · unverified",
            summary: answer,
            changed: [{ path: "src/a.ts", added: 2, removed: 1 }],
            verification: [],
            footer: "1 file changed",
          },
        },
      ],
    };
    const { container } = renderTranscript(state);
    expect(screen.getAllByText(answer)).toHaveLength(1);
    expect(container.querySelector(".result-summary")).toBeNull();
    expect(screen.getByText("completed · unverified")).toBeTruthy();
    expect(container.querySelector(".result-card.unverified")).toBeTruthy();
  });
});
