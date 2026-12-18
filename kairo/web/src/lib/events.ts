// Mapping between server events/snapshots and the UI session reducer.

import { formatDuration, formatTokens } from "./format";
import type {
  ApiApproval,
  ApiSession,
  ApiVerification,
} from "./kairoClient";
import type { SessionAction } from "./session";
import type {
  ActivityItem,
  ApprovalRequest,
  Change,
  DiffLine,
  Mode,
  ResultCardData,
  SessionState,
  TimelineItem,
} from "./types";

const HIDDEN_TOOLS = new Set(["no_tool_call", "update_plan", "step", "thinking"]);
const NOISE_PATTERNS = [
  "duplicate read denied",
  "exact content already available",
  "phase_tool_denied",
  "authorization denied",
  "denied write_file",
  "denied_source_writes",
  "evidence_checkpoint",
  "ungrounded",
  "harness",
  "monitor",
  "[transition]",
  "[state]",
  "recovery_active",
  "legacy_decision",
  "candidate_decision",
];

/** Hide bookkeeping/harness tool noise from the main conversation timeline. */
export function isVisibleActivity(activity: ActivityItem): boolean {
  const tool = activity.tool.trim().toLowerCase();
  if (HIDDEN_TOOLS.has(tool)) return false;
  const text = `${activity.arg} ${activity.body ?? ""}`.toLowerCase();
  return !NOISE_PATTERNS.some((pattern) => text.includes(pattern));
}

export interface ApiRunResult {
  run_id: string;
  status: "completed" | "completed_unverified" | "stopped" | string;
  success: boolean;
  summary?: string | null;
  changed_files: string[];
  steps: number;
  model_turns: number;
  duration_ms: number;
  stop_reason: string;
  log_path: string;
  usage: {
    input_tokens: number;
    output_tokens: number;
    cached_input_tokens?: number | null;
    model_calls?: number;
  };
}

export type ApiAgentEvent =
  | {
      type: "started";
      run_id: string;
      mode: string;
      workspace: string;
      model: string;
    }
  | { type: "text_delta"; content: string }
  | {
      type: "plan_updated";
      version: number;
      objective: string;
      steps: { text: string; done: boolean }[];
    }
  | { type: "tool_started"; id: string; tool: string; summary: string }
  | {
      type: "tool_completed";
      id: string;
      tool: string;
      success: boolean;
      summary: string;
    }
  | { type: "file_changed"; path: string }
  | {
      type: "verification_completed";
      command: string;
      success: boolean;
      summary: string;
    }
  | { type: "approval_required"; request: ApiApproval }
  | { type: "error"; message: string }
  | { type: "finished"; result: ApiRunResult };

export interface ApiEnvelope {
  seq: number;
  ts: string;
  event: ApiAgentEvent;
}

/** Parse a unified diff (or approval preview) into renderable lines. */
export function parseDiff(text: string | null | undefined): DiffLine[] {
  if (!text) return [];
  const lines = text.split("\n");
  if (lines.length > 0 && lines[lines.length - 1] === "") {
    lines.pop();
  }

  return lines.map((line) => {
    if (
      line.startsWith("+++") ||
      line.startsWith("---") ||
      line.startsWith("@@") ||
      line.startsWith("diff ") ||
      line.startsWith("index ")
    ) {
      return { kind: "meta", text: line };
    }
    if (line.startsWith("+")) return { kind: "add", text: line };
    if (line.startsWith("-")) return { kind: "delete", text: line };
    return { kind: "context", text: line };
  });
}

export function countDiff(lines: DiffLine[]): { added: number; removed: number } {
  return {
    added: lines.filter((line) => line.kind === "add").length,
    removed: lines.filter((line) => line.kind === "delete").length,
  };
}

export function toApproval(request: ApiApproval): ApprovalRequest {
  const lines = parseDiff(request.preview);
  const counts = countDiff(lines);
  return {
    id: request.id,
    kind: request.kind.replace(/_/g, " "),
    summary: request.summary,
    reason: request.reason,
    path: request.paths[0] ?? "",
    added: counts.added,
    removed: counts.removed,
    diff: lines,
  };
}

function parseStats(stats: string): { added: number; removed: number } {
  const match = /\+(\d+)\s+-(\d+)/.exec(stats);
  if (!match) return { added: 0, removed: 0 };
  return { added: Number(match[1]), removed: Number(match[2]) };
}

export function toChange(change: { path: string; stats: string }): Change {
  return { path: change.path, ...parseStats(change.stats) };
}

function toVerification(entry: ApiVerification) {
  return {
    command: entry.command,
    success: entry.success,
    summary: entry.summary,
  };
}

function modeFromApi(mode: string): Mode {
  return mode === "ask" ? "ask" : "agent";
}

/** Rebuild the whole UI state from a server snapshot (refresh/reconnect). */
export function hydrateSession(snapshot: ApiSession): SessionState {
  const messages = snapshot.messages.filter(
    (message) => message.role === "user" || message.role === "assistant",
  );

  const timeline: TimelineItem[] = messages.map((message, index) => ({
    kind: "message",
    id: `snapshot-${snapshot.id}-${index}`,
    role: message.role === "user" ? "user" : "assistant",
    content: message.content,
  }));

  const pending = snapshot.pending_approval
    ? toApproval(snapshot.pending_approval)
    : null;

  if (pending) {
    timeline.push({
      kind: "approval",
      id: pending.id,
      request: pending,
    });
  }

  const usage = snapshot.usage ?? {
    input_tokens: 0,
    output_tokens: 0,
    elapsed_ms: 0,
  };

  return {
    mode: modeFromApi(snapshot.mode),
    phase: pending
      ? "awaiting_approval"
      : snapshot.running
        ? "running"
        : "idle",
    timeline,
    plan: snapshot.plan?.steps ?? [],
    changes: snapshot.changes.map(toChange),
    verification: snapshot.verification.map(toVerification),
    pendingApproval: pending,
    contextFiles: [],
    tokens: usage.input_tokens + usage.output_tokens,
    elapsed: Math.round(usage.elapsed_ms / 1000),
    current: null,
    error: snapshot.last_error ?? null,
  };
}

function resultFromFinished(
  result: ApiRunResult,
  state: SessionState,
): ResultCardData {
  const stop = result.stop_reason.toLowerCase();
  const status: ResultCardData["status"] =
    result.status === "completed_unverified"
      ? "unverified"
      : result.status === "completed" && result.success
        ? "completed"
        : stop.includes("cancel") || result.status === "stopped"
          ? "stopped"
          : result.status === "error"
            ? "error"
            : result.success
              ? "completed"
              : "error";

  const changed: Change[] = [...state.changes];

  const tokens =
    (result.usage?.input_tokens ?? 0) + (result.usage?.output_tokens ?? 0);
  const footer = [
    `${changed.length} file${changed.length === 1 ? "" : "s"} changed`,
    `${result.steps} steps`,
    `${result.model_turns} turns`,
    `${formatTokens(tokens)} tok`,
    formatDuration(Math.round(result.duration_ms / 1000)),
  ].join(" · ");

  const title =
    status === "completed"
      ? "completed"
      : status === "unverified"
        ? "completed · unverified"
        : status;

  return {
    status,
    title,
    summary: result.summary ?? "The run finished without a summary.",
    changed,
    verification: state.verification,
    footer,
  };
}

/** Convert one SSE envelope into reducer actions. */
export function eventActions(
  envelope: ApiEnvelope,
  state: SessionState,
): SessionAction[] {
  const event = envelope.event;
  switch (event.type) {
    case "started":
      return [{ type: "set_mode", mode: modeFromApi(event.mode) }];
    case "text_delta":
      return [{ type: "assistant_delta", content: event.content }];
    case "plan_updated":
      return [{ type: "plan", plan: event.steps }];
    case "tool_started":
      return [
        {
          type: "activity",
          activity: {
            id: event.id,
            tool: event.tool,
            arg: event.summary,
            status: "running",
          },
        },
      ];
    case "tool_completed":
      return [
        {
          type: "activity_done",
          id: event.id,
          status: event.success ? "done" : "failed",
          body: event.summary,
        },
      ];
    case "file_changed":
      return [{ type: "change", path: event.path }];
    case "verification_completed":
      return [
        {
          type: "verification",
          verification: {
            command: event.command,
            success: event.success,
            summary: event.summary,
          },
        },
      ];
    case "approval_required":
      return [{ type: "approval", request: toApproval(event.request) }];
    case "error":
      return [{ type: "error", message: event.message }];
    case "finished":
      return [
        {
          type: "tick",
          tokens:
            (event.result.usage?.input_tokens ?? 0) +
            (event.result.usage?.output_tokens ?? 0),
          elapsed: Math.round(event.result.duration_ms / 1000),
        },
        { type: "finish", result: resultFromFinished(event.result, state) },
      ];
    default:
      return [];
  }
}
