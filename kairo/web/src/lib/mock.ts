import type {
  ApprovalRequest,
  Change,
  DiffLine,
  PlanStep,
  ResultCardData,
  SessionSummary,
  Verification,
} from "./types";

export const MOCK_PROMPT =
  "when I search the IUCN form for Cervus elaphus I get the wrong taxon — genus and species look mixed up. can you fix it?";

export const MOCK_WORKSPACE = "~/projects/wildlife-api";
export const MOCK_BRANCH = "fix/iucn-search-args";
export const MOCK_MODEL = "deepseek-v4-flash";
export const MOCK_FILE = "backend/app/services/iucn.py";
export const MOCK_TEST = "backend/tests/test_iucn_service.py";

export const MOCK_CONTEXT_FILES = [
  "backend/app/services/iucn.py",
  "backend/app/api/routes/search.py",
  "backend/tests/test_iucn_service.py",
];

export const INITIAL_PLAN: PlanStep[] = [
  { text: "Read backend/app/services/iucn.py", done: false },
  { text: "Find search_taxon call sites", done: false },
  { text: "Patch argument order", done: false },
  { text: "Verify backend/tests/test_iucn_service.py", done: false },
];

export const MOCK_DIFF: DiffLine[] = [
  { kind: "meta", text: `--- a/${MOCK_FILE}` },
  { kind: "meta", text: `+++ b/${MOCK_FILE}` },
  {
    kind: "meta",
    text: "@@ -38,7 +38,7 @@ def lookup_taxon(genus: str, species: str):",
  },
  { kind: "context", text: '     """Query the IUCN taxa endpoint."""' },
  { kind: "delete", text: "-    params = build_taxon_query(species, genus)" },
  { kind: "add", text: "+    params = build_taxon_query(genus, species)" },
  { kind: "context", text: '     resp = _client().get("/taxa", params=params)' },
  {
    kind: "delete",
    text: "-    return parse_taxon_response(resp, species, genus)",
  },
  { kind: "add", text: "+    return parse_taxon_response(resp, genus, species)" },
];

export function makeApproval(): ApprovalRequest {
  return {
    id: "approval-iucn",
    kind: "file edit",
    summary: "Swap genus and species arguments in the taxon query",
    reason: "Call site passes species where genus is expected",
    path: MOCK_FILE,
    added: 2,
    removed: 2,
    diff: MOCK_DIFF,
  };
}

export function makeChanges(): Change[] {
  return [{ path: MOCK_FILE, added: 2, removed: 2 }];
}

export const MOCK_VERIFICATION: Verification = {
  command: `pytest ${MOCK_TEST} -q`,
  success: true,
  summary: "4 passed in 0.41s",
};

export function completedResult(): ResultCardData {
  return {
    status: "completed",
    title: "completed · verified",
    summary: "Fixed the argument order. pytest passed (4 tests).",
    changed: makeChanges(),
    verification: [MOCK_VERIFICATION],
    footer: "1 file changed · 7 turns · 9.4k tokens · 00:18",
  };
}

export function rejectedResult(): ResultCardData {
  return {
    status: "rejected",
    title: "rejected",
    summary: "Rejected, no changes were made to your files.",
    changed: [],
    verification: [],
    footer: "",
  };
}

export function stoppedResult(): ResultCardData {
  return {
    status: "stopped",
    title: "stopped",
    summary: "Stopped by you. No further changes were made.",
    changed: [],
    verification: [],
    footer: "",
  };
}

export function askResult(): ResultCardData {
  return {
    status: "completed",
    title: "answered",
    summary:
      "lookup_taxon builds the query from (species, genus), which looks reversed. Switch to Agent mode to fix it.",
    changed: [],
    verification: [],
    footer: "",
  };
}

export const MOCK_SESSIONS: SessionSummary[] = [
  {
    id: "fix-iucn-taxon",
    title: "Fix IUCN taxon argument order",
    workspace: "wildlife-api",
    status: "completed",
    updatedAt: "2 min ago",
    mode: "agent",
  },
  {
    id: "why-search-slow",
    title: "Why is /api/search slow?",
    workspace: "wildlife-api",
    status: "ask",
    updatedAt: "Today",
    mode: "ask",
  },
  {
    id: "species-pagination",
    title: "Add pagination to /species",
    workspace: "species-catalog",
    status: "completed",
    updatedAt: "Yesterday",
    mode: "agent",
  },
  {
    id: "rename-env",
    title: "Rename IUCN_API_KEY",
    workspace: "field-notes-api",
    status: "rejected",
    updatedAt: "Mon",
    mode: "agent",
  },
];

export const RECENT_WORKSPACES = [
  { path: MOCK_WORKSPACE, when: "2 min ago" },
  { path: "~/projects/species-catalog", when: "Yesterday" },
  { path: "~/projects/field-notes-api", when: "Mon" },
];
