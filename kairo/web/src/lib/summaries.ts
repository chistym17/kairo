import type { ApiSessionSummary } from "./kairoClient";
import type { SessionSummary } from "./types";

export function toSessionSummary(summary: ApiSessionSummary): SessionSummary {
  return {
    id: summary.id,
    title: summary.title,
    workspace: summary.workspace,
    status: summary.status,
    updatedAt: summary.updated_at,
    mode: "agent",
  };
}
