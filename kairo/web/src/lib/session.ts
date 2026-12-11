import { useCallback, useEffect, useReducer, useRef } from "react";
import {
  completedResult,
  INITIAL_PLAN,
  makeApproval,
  makeChanges,
  MOCK_CONTEXT_FILES,
  MOCK_VERIFICATION,
  rejectedResult,
  stoppedResult,
} from "./mock";
import {
  type ActivityItem,
  type ApprovalRequest,
  type Change,
  type Mode,
  type PlanStep,
  type ResultCardData,
  type SessionState,
  type TimelineItem,
  type Verification,
  uid,
} from "./types";

export function emptySession(mode: Mode = "agent"): SessionState {
  return {
    mode,
    phase: "idle",
    timeline: [],
    plan: [],
    changes: [],
    verification: [],
    pendingApproval: null,
    contextFiles: MOCK_CONTEXT_FILES,
    tokens: 0,
    elapsed: 0,
    current: null,
    error: null,
  };
}

export type SessionAction =
  | { type: "set_mode"; mode: Mode }
  | { type: "hydrate"; state: SessionState }
  | { type: "send"; content: string }
  | { type: "assistant"; content: string }
  | { type: "assistant_delta"; content: string }
  | { type: "activity"; activity: ActivityItem }
  | {
      type: "activity_done";
      id: string;
      body?: string;
      status?: "done" | "failed";
    }
  | { type: "plan"; plan: PlanStep[] }
  | { type: "change"; path: string }
  | { type: "approval"; request: ApprovalRequest }
  | { type: "resolve_approval"; resolution: string }
  | { type: "changes"; changes: Change[] }
  | { type: "verification"; verification: Verification }
  | { type: "complete" }
  | { type: "finish"; result: ResultCardData }
  | { type: "error"; message: string }
  | { type: "tick"; tokens?: number; elapsed?: number }
  | { type: "reset" };

export function sessionReducer(
  state: SessionState,
  action: SessionAction,
): SessionState {
  switch (action.type) {
    case "set_mode":
      return { ...state, mode: action.mode };
    case "hydrate":
      return action.state;
    case "send":
      return {
        ...state,
        phase: "running",
        timeline: [
          ...state.timeline,
          { kind: "message", id: uid(), role: "user", content: action.content },
        ],
        plan: [],
        changes: [],
        verification: [],
        pendingApproval: null,
        tokens: 0,
        elapsed: 0,
        current: null,
        error: null,
      };
    case "assistant":
      return {
        ...state,
        timeline: [
          ...state.timeline,
          {
            kind: "message",
            id: uid(),
            role: "assistant",
            content: action.content,
          },
        ],
      };
    case "assistant_delta": {
      const timeline = [...state.timeline];
      const last = timeline[timeline.length - 1];
      if (last?.kind === "message" && last.role === "assistant") {
        timeline[timeline.length - 1] = {
          ...last,
          content: last.content + action.content,
        };
      } else {
        timeline.push({
          kind: "message",
          id: uid(),
          role: "assistant",
          content: action.content,
        });
      }
      return { ...state, timeline };
    }
    case "activity":
      return {
        ...state,
        current: `${action.activity.tool} ${action.activity.arg}`,
        timeline: [
          ...state.timeline,
          { kind: "activity", id: action.activity.id, activity: action.activity },
        ],
      };
    case "activity_done":
      return {
        ...state,
        current: null,
        timeline: state.timeline.map((item) => {
          if (item.kind !== "activity" || item.activity.id !== action.id) {
            return item;
          }
          return {
            ...item,
            activity: {
              ...item.activity,
              status: action.status ?? "done",
              body: action.body ?? item.activity.body,
            },
          };
        }),
      };
    case "plan":
      return { ...state, plan: action.plan };
    case "change":
      return state.changes.some((change) => change.path === action.path)
        ? state
        : {
            ...state,
            changes: [
              ...state.changes,
              { path: action.path, added: 0, removed: 0 },
            ],
          };
    case "approval":
      return {
        ...state,
        phase: "awaiting_approval",
        pendingApproval: action.request,
        current: null,
        timeline: [
          ...state.timeline,
          {
            kind: "approval",
            id: action.request.id,
            request: action.request,
          },
        ],
      };
    case "resolve_approval":
      return {
        ...state,
        phase: "running",
        pendingApproval: null,
        timeline: state.timeline.map((item) =>
          item.kind === "approval" && !item.resolution
            ? { ...item, resolution: action.resolution }
            : item,
        ),
      };
    case "changes":
      return {
        ...state,
        changes: action.changes,
        timeline: state.timeline.map((item) => {
          if (item.kind !== "result") return item;
          const changed = item.result.changed.map((change) => {
            const match = action.changes.find(
              (candidate) => candidate.path === change.path,
            );
            return match ?? change;
          });
          return { ...item, result: { ...item.result, changed } };
        }),
      };
    case "verification":
      return {
        ...state,
        verification: [...state.verification, action.verification],
      };
    case "complete":
      return {
        ...state,
        phase: "completed",
        pendingApproval: null,
        current: null,
      };
    case "finish":
      return {
        ...state,
        phase:
          action.result.status === "completed"
            ? "completed"
            : action.result.status === "error"
              ? "error"
              : action.result.status,
        pendingApproval: null,
        current: null,
        timeline: [
          ...state.timeline,
          { kind: "result", id: uid(), result: action.result },
        ],
      };
    case "error":
      return {
        ...state,
        phase: "error",
        error: action.message,
        current: null,
      };
    case "tick":
      return {
        ...state,
        tokens: action.tokens ?? state.tokens,
        elapsed: action.elapsed ?? state.elapsed + 1,
      };
    case "reset":
      return emptySession(state.mode);
    default:
      return state;
  }
}

const markPlan = (completed: number): PlanStep[] =>
  INITIAL_PLAN.map((step, index) => ({
    ...step,
    done: index < completed,
  }));

const activity = (
  tool: string,
  arg: string,
  body?: string,
  open = false,
): ActivityItem => ({
  id: uid(),
  tool,
  arg,
  body,
  open,
  status: "running",
});

export function useSession(initialMode: Mode = "agent") {
  const [state, dispatch] = useReducer(
    sessionReducer,
    initialMode,
    emptySession,
  );
  const timers = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
  }, []);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timers.current.push(id);
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  useEffect(() => {
    if (state.phase !== "running") return;
    const id = window.setInterval(() => {
      dispatch({ type: "tick" });
    }, 1000);
    return () => window.clearInterval(id);
  }, [state.phase]);

  const send = useCallback(
    (text: string) => {
      const content = text.trim();
      if (
        !content ||
        state.phase === "running" ||
        state.phase === "awaiting_approval"
      ) {
        return;
      }
      clearTimers();
      dispatch({ type: "send", content });

      if (state.mode === "ask") {
        const read = activity("read_file", "backend/app/services/iucn.py", "read 212 lines");
        schedule(() => dispatch({ type: "activity", activity: read }), 400);
        schedule(() => dispatch({ type: "activity_done", id: read.id }), 1000);
        schedule(
          () =>
            dispatch({
              type: "assistant",
              content:
                "Ask mode is read-only. `lookup_taxon` in `backend/app/services/iucn.py` builds the query from `(species, genus)`, which looks reversed. Switch to Agent mode to fix it.",
            }),
          1400,
        );
        schedule(() => dispatch({ type: "complete" }), 1800);
        return;
      }

      const read = activity(
        "read_file",
        "backend/app/services/iucn.py",
        "def lookup_taxon(genus, species):\n    params = build_taxon_query(species, genus)\n    …",
        true,
      );
      const search = activity(
        "search_code",
        "“search_taxon”",
        "backend/app/api/routes/search.py:88  search_taxon(...)\nbackend/app/services/iucn.py:41  def lookup_taxon",
      );
      const patch = activity(
        "apply_patch",
        "backend/app/services/iucn.py",
        "awaiting approval",
      );

      schedule(() => {
        dispatch({ type: "plan", plan: markPlan(0) });
        dispatch({
          type: "assistant",
          content: "I’ll start by reading the IUCN service.",
        });
        dispatch({ type: "activity", activity: read });
      }, 400);

      schedule(() => {
        dispatch({ type: "activity_done", id: read.id });
        dispatch({ type: "plan", plan: markPlan(1) });
        dispatch({ type: "activity", activity: search });
        dispatch({ type: "tick", tokens: 3200, elapsed: 5 });
      }, 1300);

      schedule(() => {
        dispatch({ type: "activity_done", id: search.id });
        dispatch({ type: "plan", plan: markPlan(2) });
        dispatch({
          type: "assistant",
          content:
            "I found the argument order in `backend/app/services/iucn.py`: the search call passes species where genus is expected.",
        });
        dispatch({ type: "tick", tokens: 6100, elapsed: 9 });
      }, 2300);

      schedule(() => {
        dispatch({ type: "activity", activity: patch });
        dispatch({ type: "tick", tokens: 7400, elapsed: 11 });
      }, 3200);

      schedule(() => {
        dispatch({ type: "approval", request: makeApproval() });
      }, 3700);
    },
    [state.phase, state.mode, clearTimers, schedule],
  );

  const approve = useCallback(
    (kind: "once" | "task") => {
      if (!state.pendingApproval) return;
      clearTimers();
      dispatch({
        type: "resolve_approval",
        resolution: kind === "task" ? "Approved for task" : "Approved once",
      });
      dispatch({ type: "changes", changes: makeChanges() });
      dispatch({ type: "plan", plan: markPlan(3) });

      const verify = activity(
        "run",
        "pytest backend/tests/test_iucn_service.py -q",
        "collecting …",
        true,
      );
      schedule(() => {
        dispatch({ type: "activity", activity: verify });
        dispatch({ type: "tick", tokens: 9400, elapsed: 14 });
      }, 400);
      schedule(() => {
        dispatch({
          type: "activity_done",
          id: verify.id,
          body: "collected 4 items\nbackend/tests/test_iucn_service.py ....   [100%]\n4 passed in 0.41s",
        });
        dispatch({ type: "verification", verification: MOCK_VERIFICATION });
        dispatch({ type: "plan", plan: markPlan(4) });
        dispatch({ type: "tick", tokens: 9400, elapsed: 18 });
        dispatch({ type: "finish", result: completedResult() });
      }, 1500);
    },
    [state.pendingApproval, clearTimers, schedule],
  );

  const reject = useCallback(() => {
    if (!state.pendingApproval) return;
    clearTimers();
    dispatch({ type: "resolve_approval", resolution: "Rejected" });
    dispatch({ type: "finish", result: rejectedResult() });
  }, [state.pendingApproval, clearTimers]);

  const stop = useCallback(() => {
    clearTimers();
    dispatch({ type: "finish", result: stoppedResult() });
  }, [clearTimers]);

  const reset = useCallback(() => {
    clearTimers();
    dispatch({ type: "reset" });
  }, [clearTimers]);

  const setMode = useCallback((mode: Mode) => {
    dispatch({ type: "set_mode", mode });
  }, []);

  return {
    state,
    send,
    approve,
    reject,
    stop,
    reset,
    setMode,
  };
}
