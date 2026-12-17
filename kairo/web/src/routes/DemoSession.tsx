import {
  Check,
  CircleCheck,
  CircleX,
  LoaderCircle,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AppHeader } from "../components/AppHeader";
import { DiffView } from "../components/Approval";
import { Composer } from "../components/Composer";
import {
  MOCK_BRANCH,
  MOCK_MODEL,
  MOCK_PROMPT,
  MOCK_SESSIONS,
  MOCK_WORKSPACE,
} from "../lib/mock";
import { useSession } from "../lib/session";
import type {
  ActivityItem,
  ApprovalRequest,
  Mode,
  PlanStep,
  ResultCardData,
  SessionState,
} from "../lib/types";

const DEMO_STEPS = ["read", "propose", "approve", "verify"] as const;
type DemoStep = (typeof DEMO_STEPS)[number];

function currentDemoStep(state: SessionState): DemoStep {
  if (
    state.phase === "completed" ||
    state.phase === "rejected" ||
    state.phase === "stopped" ||
    state.phase === "error"
  ) {
    return "verify";
  }
  if (state.phase === "awaiting_approval") return "approve";
  if (state.changes.length > 0 || state.verification.length > 0) {
    return "verify";
  }
  const hasPatch = state.timeline.some(
    (item) => item.kind === "activity" && item.activity.tool === "apply_patch",
  );
  if (hasPatch) return "propose";
  return "read";
}

function activityLabel(activity: ActivityItem): string {
  switch (activity.tool) {
    case "read_file":
      return "Read iucn.py";
    case "search_code":
      return "Search call sites";
    case "apply_patch":
      return "Prepare patch";
    case "run":
      return "Run pytest";
    default:
      return activity.arg || activity.tool;
  }
}

function activityProgressLabel(activity: ActivityItem): string {
  return activity.status === "running"
    ? `${activityLabel(activity)}, in progress`
    : activityLabel(activity);
}

function DemoActivity({ activity }: { activity: ActivityItem }) {
  const running = activity.status === "running";
  return (
    <div
      className={`demo-activity${running ? " is-running" : ""}`}
      aria-label={activityProgressLabel(activity)}
    >
      {running ? (
        <LoaderCircle
          size={15}
          strokeWidth={1.75}
          className="demo-spinner"
          aria-hidden="true"
        />
      ) : (
        <Check size={15} strokeWidth={1.75} aria-hidden="true" />
      )}
      <span>{activityLabel(activity)}</span>
    </div>
  );
}

function DemoThinking() {
  return (
    <div className="demo-thinking" role="status" aria-label="Kairo is thinking">
      <span className="demo-dots" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
    </div>
  );
}

interface DemoSessionListProps {
  activeSessionId: string;
  onSelect: (id: string) => void;
  onNewSession: () => void;
}

function DemoSessionList({
  activeSessionId,
  onSelect,
  onNewSession,
}: DemoSessionListProps) {
  return (
    <div className="demo-sessions">
      <div className="demo-workspace">
        <div className="demo-workspace-name mono">wildlife-api</div>
        <div className="demo-workspace-path mono">{MOCK_WORKSPACE}</div>
      </div>
      <button
        type="button"
        className="demo-new-session"
        onClick={onNewSession}
      >
        New session
      </button>
      <ul className="demo-session-list">
        {MOCK_SESSIONS.map((item) => {
          const active = item.id === activeSessionId;
          return (
            <li key={item.id}>
              <button
                type="button"
                className={`demo-session${active ? " is-active" : ""}`}
                aria-current={active ? "true" : undefined}
                onClick={() => onSelect(item.id)}
              >
                {item.title}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function DemoPlan({ plan }: { plan: PlanStep[] }) {
  if (plan.length === 0) {
    return <p className="demo-plan-empty">No plan yet.</p>;
  }
  const activeIndex = plan.findIndex((step) => !step.done);
  return (
    <ol className="demo-plan-list">
      {plan.map((step, index) => {
        const state = step.done
          ? "done"
          : index === activeIndex
            ? "active"
            : "pending";
        return (
          <li
            key={step.text}
            className={`demo-plan-item is-${state}`}
            aria-current={state === "active" ? "step" : undefined}
          >
            <span className="demo-plan-mark mono" aria-hidden="true">
              {step.done ? "✓" : index + 1}
            </span>
            <span>{step.text}</span>
          </li>
        );
      })}
    </ol>
  );
}

function demoPlanSummary(plan: PlanStep[], isAsk: boolean): string {
  if (plan.length === 0) return isAsk ? "read-only" : "No plan yet";
  const active = plan.find((step) => !step.done);
  return active ? active.text : "All steps complete";
}

interface DemoDrawerProps {
  title: string;
  side: "left" | "right";
  onClose: () => void;
  children: ReactNode;
}

function DemoDrawer({ title, side, onClose, children }: DemoDrawerProps) {
  const panelRef = useRef<HTMLElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const panel = panelRef.current;
    if (!panel) return;

    const focusable = () =>
      Array.from(
        panel.querySelectorAll<HTMLElement>(
          'button:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])',
        ),
      );

    focusable()[0]?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusable();
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      previous?.focus();
    };
  }, []);

  return (
    <div className="overlay demo-overlay" onClick={onClose}>
      <aside
        ref={panelRef}
        className={`rail-drawer demo-drawer demo-drawer--${side}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="rail-drawer-header demo-drawer-head">
          <span className="mono demo-drawer-title">{title}</span>
          <span className="spacer" />
          <button
            type="button"
            className="demo-drawer-close"
            onClick={onClose}
          >
            Close
          </button>
        </div>
        <div className="rail-drawer-body demo-drawer-body">{children}</div>
      </aside>
    </div>
  );
}

interface DemoApprovalProps {
  request: ApprovalRequest;
  pending: boolean;
  resolution?: string;
  onApprove: (kind: "once" | "task") => void;
  onReject: () => void;
}

function DemoApproval({
  request,
  pending,
  resolution,
  onApprove,
  onReject,
}: DemoApprovalProps) {
  if (!pending) {
    const rejected = resolution === "Rejected";
    return (
      <div className={`demo-resolved${rejected ? " is-rejected" : ""}`}>
        {rejected ? (
          <X size={14} strokeWidth={1.75} aria-hidden="true" />
        ) : (
          <Check size={14} strokeWidth={1.75} aria-hidden="true" />
        )}
        <span>{resolution}</span>
        <span className="demo-muted mono">
          ({request.path.split("/").pop()})
        </span>
      </div>
    );
  }

  return (
    <div className="demo-approval">
      <div className="demo-approval-head">
        <span className="demo-approval-label">Approval required</span>
        <span className="demo-muted mono">{request.path}</span>
      </div>
      <h2>{request.summary}</h2>
      <p className="demo-approval-reason">{request.reason}</p>
      <DiffView lines={request.diff} />
      <div className="demo-approval-actions">
        <button
          type="button"
          className="btn-primary"
          onClick={() => onApprove("once")}
        >
          Approve once
        </button>
        <button type="button" onClick={onReject}>
          Reject
        </button>
      </div>
    </div>
  );
}

function DemoResult({ result }: { result: ResultCardData }) {
  const success = result.status === "completed";
  return (
    <div className={`demo-result ${result.status}`}>
      <div className="demo-result-title">
        {success ? (
          <CircleCheck size={15} strokeWidth={1.75} aria-hidden="true" />
        ) : (
          <CircleX size={15} strokeWidth={1.75} aria-hidden="true" />
        )}
        <span>{result.title}</span>
      </div>
      <p>{result.summary}</p>
      {result.changed.map((change) => (
        <div key={change.path} className="demo-result-meta mono">
          M {change.path}{" "}
          <span className="success">+{change.added}</span>{" "}
          <span className="danger">-{change.removed}</span>
        </div>
      ))}
    </div>
  );
}

interface DemoRunProps {
  initialMode: Mode;
  activeSessionId: string;
  onReplay: () => void;
  onNewSession: () => void;
  onSelectSession: (id: string) => void;
}

function DemoRun({
  initialMode,
  activeSessionId,
  onReplay,
  onNewSession,
  onSelectSession,
}: DemoRunProps) {
  const session = useSession(initialMode);
  const scrollRef = useRef<HTMLDivElement>(null);
  const sendRef = useRef(session.send);
  sendRef.current = session.send;
  const [sessionsOpen, setSessionsOpen] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => sendRef.current(MOCK_PROMPT), 450);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    const reduceMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (typeof element.scrollTo === "function") {
      element.scrollTo({
        top: element.scrollHeight,
        behavior: reduceMotion ? "auto" : "smooth",
      });
    } else {
      element.scrollTop = element.scrollHeight;
    }
  }, [session.state.timeline.length, session.state.current, session.state.phase]);

  const selectSession = (id: string) => {
    setSessionsOpen(false);
    onSelectSession(id);
  };

  const createSession = () => {
    setSessionsOpen(false);
    onNewSession();
  };

  const activeStep = currentDemoStep(session.state);
  const finished =
    session.state.phase === "completed" ||
    session.state.phase === "rejected" ||
    session.state.phase === "stopped" ||
    session.state.phase === "error";
  const isAsk = session.state.mode === "ask";
  const progressSteps = isAsk ? ["read", "answer"] : DEMO_STEPS;
  const readDone = session.state.timeline.some(
    (item) => item.kind === "activity" && item.activity.status === "done",
  );
  const activeIndex = isAsk
    ? finished
      ? progressSteps.length - 1
      : readDone
        ? 1
        : 0
    : DEMO_STEPS.indexOf(activeStep);

  const hasUserPrompt = session.state.timeline.some(
    (item) => item.kind === "message" && item.role === "user",
  );
  const showThinking =
    session.state.phase === "running" &&
    session.state.current === null &&
    hasUserPrompt;

  const plan = session.state.plan;
  const planDone = plan.filter((step) => step.done).length;
  const planComplete = plan.length > 0 && planDone === plan.length;

  return (
    <div className="app-shell">
      <h1 className="sr-only">Kairo interactive demo</h1>
      <AppHeader
        workspace={MOCK_WORKSPACE}
        branch={MOCK_BRANCH}
        mode={session.state.mode}
        model={MOCK_MODEL}
        connected
        simulated
        onReplay={onReplay}
        onMenu={() => setSessionsOpen(true)}
      />
      <div className="workbench demo-workbench">
        <aside className="rail rail-left demo-rail-left" aria-label="Sessions">
          <DemoSessionList
            activeSessionId={activeSessionId}
            onSelect={selectSession}
            onNewSession={createSession}
          />
        </aside>

        <main className="center demo-center">
          <div className="demo-main" ref={scrollRef}>
            <div className="demo-column">
              <ol className="demo-progress" aria-label="Run progress">
                {progressSteps.map((step, index) => {
                  const state = finished
                    ? "done"
                    : index < activeIndex
                      ? "done"
                      : index === activeIndex
                        ? "active"
                        : undefined;
                  return (
                    <li
                      key={step}
                      className={state}
                      aria-current={state === "active" ? "step" : undefined}
                    >
                      {step}
                    </li>
                  );
                })}
              </ol>

              {session.state.timeline.length === 0 ? (
                <div className="demo-empty">
                  <LoaderCircle
                    size={15}
                    strokeWidth={1.75}
                    className="demo-spinner"
                    aria-hidden="true"
                  />
                  <span>Starting simulated run…</span>
                </div>
              ) : (
                <div className="demo-log" aria-live="polite">
                  {session.state.timeline.map((item) => {
                    if (item.kind === "message" && item.role === "user") {
                      return (
                        <div className="demo-prompt" key={item.id}>
                          {item.content}
                        </div>
                      );
                    }
                    if (item.kind === "message") {
                      return (
                        <p className="demo-assistant" key={item.id}>
                          {item.content}
                        </p>
                      );
                    }
                    if (item.kind === "activity") {
                      return (
                        <DemoActivity key={item.id} activity={item.activity} />
                      );
                    }
                    if (item.kind === "approval") {
                      return (
                        <DemoApproval
                          key={item.id}
                          request={item.request}
                          resolution={item.resolution}
                          pending={session.state.pendingApproval?.id === item.id}
                          onApprove={session.approve}
                          onReject={session.reject}
                        />
                      );
                    }
                    return <DemoResult key={item.id} result={item.result} />;
                  })}
                  {showThinking && <DemoThinking />}
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            className="demo-plan-summary"
            onClick={() => setPlanOpen(true)}
          >
            <span className="demo-plan-summary-label mono">plan</span>
            {plan.length > 0 && (
              <span className="demo-plan-summary-count mono">
                {planDone}/{plan.length}
              </span>
            )}
            <span className="demo-plan-summary-text">
              {demoPlanSummary(plan, isAsk)}
            </span>
            <span className="demo-plan-summary-action">View plan</span>
          </button>

          <Composer
            demo
            mode={session.state.mode}
            phase={session.state.phase}
            tokens={session.state.tokens}
            elapsed={session.state.elapsed}
            onMode={() => {}}
            onSend={() => {}}
            onStop={() => {}}
          />
        </main>

        <aside
          className="rail rail-right demo-rail-right"
          aria-label="Current plan"
        >
          <div className="demo-rail-head">
            <span>plan</span>
            {plan.length > 0 && (
              <span
                className={`demo-rail-count${planComplete ? " is-complete" : ""}`}
              >
                {planDone}/{plan.length}
              </span>
            )}
          </div>
          <div className="demo-plan-body">
            <DemoPlan plan={plan} />
          </div>
        </aside>
      </div>

      {sessionsOpen && (
        <DemoDrawer
          title="sessions"
          side="left"
          onClose={() => setSessionsOpen(false)}
        >
          <DemoSessionList
            activeSessionId={activeSessionId}
            onSelect={selectSession}
            onNewSession={createSession}
          />
        </DemoDrawer>
      )}

      {planOpen && (
        <DemoDrawer
          title="current plan"
          side="right"
          onClose={() => setPlanOpen(false)}
        >
          <DemoPlan plan={plan} />
        </DemoDrawer>
      )}
    </div>
  );
}

export function DemoSession() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const initialMode: Mode = params.get("mode") === "ask" ? "ask" : "agent";
  const [run, setRun] = useState(0);
  const [activeSessionId, setActiveSessionId] = useState(
    MOCK_SESSIONS[0]?.id ?? "fix-iucn-taxon",
  );

  useEffect(() => {
    const previousTitle = document.title;
    document.title = "Kairo demo - scripted run";
    return () => {
      document.title = previousTitle;
    };
  }, []);

  const startRun = (sessionId = activeSessionId) => {
    navigate(initialMode === "ask" ? "/s/demo?mode=ask" : "/s/demo");
    setActiveSessionId(sessionId);
    setRun((value) => value + 1);
  };

  return (
    <DemoRun
      key={run}
      initialMode={initialMode}
      activeSessionId={activeSessionId}
      onReplay={() => startRun()}
      onNewSession={() => startRun(MOCK_SESSIONS[0]?.id ?? "fix-iucn-taxon")}
      onSelectSession={(id) => startRun(id)}
    />
  );
}
