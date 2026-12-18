import { useEffect, useRef, useState } from "react";
import { isVisibleActivity } from "../lib/events";
import type { ActivityItem, SessionState, TimelineItem } from "../lib/types";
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

function normalize(text: string): string {
  return text.replace(/\s+/g, " ").trim().toLowerCase();
}

function resultSummaryIsDuplicate(
  timeline: TimelineItem[],
  index: number,
  summary: string,
): boolean {
  const wanted = normalize(summary);
  if (!wanted) return false;
  for (let i = index - 1; i >= 0; i -= 1) {
    const item = timeline[i];
    if (item.kind === "message" && item.role === "user") break;
    if (item.kind === "message" && item.role === "assistant") {
      const existing = normalize(item.content);
      if (
        existing &&
        (existing === wanted ||
          existing.includes(wanted) ||
          wanted.includes(existing))
      ) {
        return true;
      }
    }
  }
  return false;
}

function ActivityGroup({ activities }: { activities: ActivityItem[] }) {
  const [open, setOpen] = useState(false);
  const running = activities.find((activity) => activity.status === "running");
  const failed = activities.some((activity) => activity.status === "failed");
  const status = running ? "running" : failed ? "failed" : "done";

  return (
    <details
      className="activity-group"
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>
        <span className="activity-group-title">Activity</span>
        <span className="activity-group-count">
          {activities.length} tool{activities.length === 1 ? "" : "s"}
        </span>
        {running && (
          <span className="activity-group-current">{running.tool}…</span>
        )}
        <span className={`activity-group-status ${status}`}>
          {running ? "running" : status}
        </span>
      </summary>
      <div className="activity-list">
        {activities.map((activity) => (
          <ActivityRow key={activity.id} activity={activity} />
        ))}
      </div>
    </details>
  );
}

type TranscriptBlock =
  | { kind: "item"; item: TimelineItem; index: number }
  | { kind: "activities"; items: ActivityItem[] };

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

  const blocks: TranscriptBlock[] = [];
  state.timeline.forEach((item, index) => {
    if (item.kind === "activity") {
      if (!isVisibleActivity(item.activity)) return;
      const last = blocks[blocks.length - 1];
      if (last?.kind === "activities") {
        last.items.push(item.activity);
      } else {
        blocks.push({ kind: "activities", items: [item.activity] });
      }
      return;
    }
    blocks.push({ kind: "item", item, index });
  });

  return (
    <div className="transcript" ref={scrollRef} aria-live="polite">
      {blocks.map((block) => {
        if (block.kind === "activities") {
          return (
            <div
              className="row row--activity"
              data-r="tools"
              key={`activity-${block.items[0].id}`}
            >
              <ActivityGroup activities={block.items} />
            </div>
          );
        }

        const { item, index } = block;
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
        if (item.kind === "result") {
          return (
            <div className="row" data-r="result" key={item.id}>
              <ResultCard
                result={item.result}
                onDiff={onDiff}
                showSummary={
                  !resultSummaryIsDuplicate(
                    state.timeline,
                    index,
                    item.result.summary,
                  )
                }
              />
            </div>
          );
        }
        return null;
      })}
    </div>
  );
}
