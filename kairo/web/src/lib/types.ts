export type Mode = "ask" | "agent";

export type SidebarTab = "plan" | "changes" | "context";

export type Phase =
  | "idle"
  | "running"
  | "awaiting_approval"
  | "completed"
  | "rejected"
  | "stopped"
  | "error";

export type DiffKind = "add" | "delete" | "context" | "meta";

export interface DiffLine {
  kind: DiffKind;
  text: string;
}

export interface ApprovalRequest {
  id: string;
  kind: string;
  summary: string;
  reason: string;
  path: string;
  added: number;
  removed: number;
  diff: DiffLine[];
}

export interface PlanStep {
  text: string;
  done: boolean;
}

export interface Change {
  path: string;
  added: number;
  removed: number;
}

export interface Verification {
  command: string;
  success: boolean;
  summary: string;
}

export interface ResultCardData {
  status: "completed" | "unverified" | "rejected" | "stopped" | "error";
  title: string;
  summary: string;
  changed: Change[];
  verification: Verification[];
  footer: string;
}

export interface ActivityItem {
  id: string;
  tool: string;
  arg: string;
  body?: string;
  open?: boolean;
  status: "running" | "done" | "failed";
}

export type TimelineItem =
  | { kind: "message"; id: string; role: "user" | "assistant"; content: string }
  | { kind: "activity"; id: string; activity: ActivityItem }
  | {
      kind: "approval";
      id: string;
      request: ApprovalRequest;
      resolution?: string;
    }
  | { kind: "result"; id: string; result: ResultCardData };

export interface SessionState {
  mode: Mode;
  phase: Phase;
  timeline: TimelineItem[];
  plan: PlanStep[];
  changes: Change[];
  verification: Verification[];
  pendingApproval: ApprovalRequest | null;
  contextFiles: string[];
  tokens: number;
  elapsed: number;
  current: string | null;
  error: string | null;
}

export interface SessionSummary {
  id: string;
  title: string;
  workspace: string;
  status: string;
  updatedAt: string;
  mode: Mode;
}

export const uid = (): string =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2);
