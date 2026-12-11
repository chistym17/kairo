import { useEffect, useRef } from "react";
import type { SessionState } from "../lib/types";
import { ActivityRow } from "./ActivityRow";
import { ApprovalCard } from "./Approval";
import { Markdown } from "./Markdown";
import { ResultCard } from "./ResultCard";

interface TranscriptProps {
  state: SessionState;
  onApprove: (kind: "once" | "task") => void;
  onReject: () => void;
  onDiff: () => void;
}

export function Transcript({
  state,
  onApprove,
  onReject,
  onDiff,
}: TranscriptProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = scrollRef.current;
    if (element) {
      element.scrollTop = element.scrollHeight;
    }
  }, [state.timeline.length, state.current]);

  if (state.timeline.length === 0) {
    return (
      <div className="transcript">
        <div className="empty-state">
          <div className="empty-title">◆ kairo · {state.mode}</div>
          <p>
            {state.mode === "ask"
              ? "Ask mode is read-only. Questions only."
              : "Agent mode proposes edits and waits for your approval."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="transcript" ref={scrollRef} aria-live="polite">
      {state.timeline.map((item) => {
        if (item.kind === "message" && item.role === "user") {
          return (
            <div className="row" data-r="you" key={item.id}>
              <div className="user-bubble">{item.content}</div>
            </div>
          );
        }
        if (item.kind === "message") {
          return (
            <div className="row" data-r="kairo" key={item.id}>
              <div className="assistant">
                <Markdown>{item.content}</Markdown>
              </div>
            </div>
          );
        }
        if (item.kind === "activity") {
          return (
            <div className="row" data-r="tool" key={item.id}>
              <ActivityRow activity={item.activity} />
            </div>
          );
        }
        if (item.kind === "approval") {
          return (
            <div className="row" data-r="gate" key={item.id}>
              <ApprovalCard
                request={item.request}
                resolution={item.resolution}
                pending={state.pendingApproval?.id === item.id}
                onApprove={onApprove}
                onReject={onReject}
                onDiff={onDiff}
              />
            </div>
          );
        }
        return (
          <div className="row" data-r="result" key={item.id}>
            <ResultCard result={item.result} onDiff={onDiff} />
          </div>
        );
      })}
    </div>
  );
}
