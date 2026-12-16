import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { AppHeader } from "../components/AppHeader";
import { CommandPalette } from "../components/CommandPalette";
import { Composer } from "../components/Composer";
import { DiffDrawer } from "../components/DiffDrawer";
import { RailsDrawer, CompactPlan, RailPanel, SessionsDrawer } from "../components/Rails";
import { StepStrip } from "../components/StepStrip";
import { Transcript } from "../components/Transcript";
import { countDiff, parseDiff } from "../lib/events";
import {
  errorMessage,
  frontendMode,
  KairoApiError,
  kairoClient,
} from "../lib/kairoClient";
import {
  MOCK_BRANCH,
  MOCK_DIFF,
  MOCK_FILE,
  MOCK_MODEL,
  MOCK_PROMPT,
  MOCK_SESSIONS,
  MOCK_WORKSPACE,
} from "../lib/mock";
import { useLiveSession } from "../lib/useLiveSession";
import { useSession } from "../lib/session";
import { toSessionSummary } from "../lib/summaries";
import type {
  DiffLine,
  Mode,
  SessionState,
  SessionSummary,
  SidebarTab,
} from "../lib/types";

interface SessionProps {
  demo?: boolean;
}

export function Session({ demo: demoProp = false }: SessionProps) {
  const { id } = useParams();
  const useMock = demoProp || id === "demo" || frontendMode === "mock";

  if (useMock) return <DemoSession />;
  if (!id) return <DemoSession />;
  return <LiveSession id={id} />;
}

interface SessionController {
  state: SessionState;
  send: (text: string) => void;
  approve: (kind: "once" | "task") => void;
  reject: () => void;
  stop: () => void;
  setMode: (mode: Mode) => void;
}

interface SessionScreenProps {
  session: SessionController;
  activeId?: string;
  workspace: string;
  branch: string;
  model: string;
  connected: boolean;
  notice: string | null;
  error: string | null;
  sessions: SessionSummary[];
  demo: boolean;
  onNew: () => void;
  onSelectSession: (id: string) => void;
  onSessionsPage: () => void;
  onDiffRequest?: (path: string) => Promise<DiffLine[]>;
}

function DemoSession() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const initialMode: Mode = params.get("mode") === "ask" ? "ask" : "agent";
  const session = useSession(initialMode);

  const sendRef = useRef(session.send);
  sendRef.current = session.send;

  useEffect(() => {
    const timer = window.setTimeout(() => sendRef.current(MOCK_PROMPT), 700);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <SessionScreen
      session={session}
      workspace={MOCK_WORKSPACE}
      branch={MOCK_BRANCH}
      model={MOCK_MODEL}
      connected
      notice={null}
      error={null}
      sessions={MOCK_SESSIONS}
      demo
      onNew={() => {
        session.reset();
        navigate("/s/demo");
      }}
      onSelectSession={(id) => navigate(`/s/${id}`)}
      onSessionsPage={() => navigate("/sessions")}
    />
  );
}

function LiveSession({ id }: { id: string }) {
  const navigate = useNavigate();
  const session = useLiveSession(id);
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [resumeError, setResumeError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void kairoClient
      .listSessions()
      .then((list) => {
        if (!cancelled) setSessions(list.map(toSessionSummary));
      })
      .catch(() => {
        // The session itself still works; the drawer just stays empty.
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  const openExisting = async (sessionId: string) => {
    if (sessionId === id) return;
    setResumeError(null);
    try {
      await kairoClient.createSession({ sessionId });
    } catch (error) {
      if (!(error instanceof KairoApiError && error.code === "session_running")) {
        setResumeError(errorMessage(error));
        return;
      }
    }
    navigate(`/s/${sessionId}`);
  };

  const notice =
    session.status === "connecting"
      ? "Connecting to session…"
      : session.status === "reconnecting"
        ? "Reconnecting…"
        : session.status === "offline"
          ? "Session offline. Is `kairo serve` still running?"
          : null;

  return (
    <SessionScreen
      session={session}
      activeId={id}
      workspace={session.info.workspace || "…"}
      branch="—"
      model={session.info.model || "…"}
      connected={session.status === "live"}
      notice={notice}
      error={resumeError ?? session.error}
      sessions={sessions}
      demo={false}
      onNew={() => navigate("/")}
      onSelectSession={(sessionId) => void openExisting(sessionId)}
      onSessionsPage={() => navigate("/sessions")}
      onDiffRequest={(path) => kairoClient.diff(id, path).then(parseDiff)}
    />
  );
}

function SessionScreen({
  session,
  activeId,
  workspace,
  branch,
  model,
  connected,
  notice,
  error,
  sessions,
  demo,
  onNew,
  onSelectSession,
  onSessionsPage,
  onDiffRequest,
}: SessionScreenProps) {
  const [tab, setTab] = useState<SidebarTab>("plan");
  const [railOpen, setRailOpen] = useState(false);
  const [sessionsOpen, setSessionsOpen] = useState(false);
  const [diffOpen, setDiffOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [diff, setDiff] = useState<{
    path: string;
    added: number;
    removed: number;
    lines: DiffLine[];
  } | null>(null);

  const closeOverlays = () => {
    setPaletteOpen(false);
    setDiffOpen(false);
    setRailOpen(false);
    setSessionsOpen(false);
  };

  const openDiff = async () => {
    const pending = session.state.pendingApproval;
    if (pending) {
      setDiff({
        path: pending.path || "proposed change",
        added: pending.added,
        removed: pending.removed,
        lines: pending.diff,
      });
      setDiffOpen(true);
      return;
    }

    const change = session.state.changes[0];
    if (!change) {
      setDiff(null);
      setDiffOpen(true);
      return;
    }

    if (onDiffRequest) {
      try {
        const lines = await onDiffRequest(change.path);
        const counts = countDiff(lines);
        setDiff({ path: change.path, ...counts, lines });
      } catch {
        setDiff({
          path: change.path,
          added: change.added,
          removed: change.removed,
          lines: [],
        });
      }
    } else {
      const counts = countDiff(MOCK_DIFF);
      setDiff({ path: MOCK_FILE, ...counts, lines: MOCK_DIFF });
    }
    setDiffOpen(true);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (
        (event.metaKey || event.ctrlKey) &&
        event.key.toLowerCase() === "k"
      ) {
        event.preventDefault();
        setPaletteOpen(true);
        return;
      }
      if (event.key === "Escape") {
        if (paletteOpen || diffOpen || railOpen || sessionsOpen) {
          closeOverlays();
          return;
        }
        if (session.state.phase === "running") {
          session.stop();
        }
        return;
      }
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA")
      ) {
        return;
      }
      const key = event.key.toLowerCase();
      if (key === "a" && session.state.pendingApproval) {
        session.approve("once");
      }
      if (key === "t" && session.state.pendingApproval) {
        session.approve("task");
      }
      if (key === "r" && session.state.pendingApproval) {
        session.reject();
      }
      if (
        key === "d" &&
        (session.state.changes.length > 0 || session.state.pendingApproval)
      ) {
        void openDiff();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const handleNew = () => {
    closeOverlays();
    onNew();
  };

  const pending = session.state.pendingApproval;
  const drawerDiff = diff ?? { path: "", added: 0, removed: 0, lines: [] };

  return (
    <div className="app-shell">
      <AppHeader
        workspace={workspace}
        branch={branch}
        mode={session.state.mode}
        model={model}
        connected={connected}
        simulated={demo}
        onReplay={demo ? handleNew : undefined}
        onMenu={() => {
          setPaletteOpen(false);
          setDiffOpen(false);
          setRailOpen(false);
          setSessionsOpen(true);
        }}
        onSearch={() => {
          setSessionsOpen(false);
          setRailOpen(false);
          setPaletteOpen(true);
        }}
      />
      <div className="workbench">
        <aside className="rail rail-left">
          <div className="rail-title mono">
            {demo ? "wildlife-api" : (workspace.split("/").pop() || "workspace")}
          </div>
          <div className="rail-sub mono">{workspace}</div>
          <button className="new-session" onClick={handleNew}>
            New session<kbd>n</kbd>
          </button>
          <div style={{ marginTop: 14 }}>
            {sessions.map((item) => (
              <button
                key={item.id}
                className={`rail-session ${item.id === activeId ? "active" : ""}`}
                onClick={() => onSelectSession(item.id)}
              >
                {item.title}
              </button>
            ))}
          </div>
        </aside>

        <main className="center">
          <StepStrip
            phase={session.state.phase}
            plan={session.state.plan}
            changes={session.state.changes}
            verificationCount={session.state.verification.length}
          />
          <Transcript
            state={session.state}
            onApprove={session.approve}
            onReject={session.reject}
            onDiff={() => void openDiff()}
          />

          {notice && <div className="pending-banner">{notice}</div>}

          {pending && (
            <div className="pending-banner">
              <span>
                Kairo is blocked, waiting for approval to edit{" "}
                <span className="mono">
                  {pending.path.split("/").pop() || "workspace"}
                </span>
              </span>
              <span className="spacer" />
              <button
                className="btn-primary"
                onClick={() => session.approve("once")}
              >
                Approve<kbd>a</kbd>
              </button>
              <button onClick={session.reject}>
                Reject<kbd>r</kbd>
              </button>
            </div>
          )}

          {(session.state.error || error) && (
            <div className="pending-banner danger">
              {session.state.error || error}
            </div>
          )}

          <CompactPlan state={session.state} onOpen={() => setRailOpen(true)} />
          <Composer
            mode={session.state.mode}
            phase={session.state.phase}
            tokens={session.state.tokens}
            elapsed={session.state.elapsed}
            onMode={session.setMode}
            onSend={session.send}
            onStop={session.stop}
          />
        </main>

        <aside className="rail rail-right">
          <RailPanel state={session.state} tab={tab} setTab={setTab} />
        </aside>
      </div>

      <RailsDrawer
        open={railOpen}
        state={session.state}
        tab={tab}
        setTab={setTab}
        onClose={() => setRailOpen(false)}
      />
      <SessionsDrawer
        open={sessionsOpen}
        sessions={sessions}
        onClose={() => setSessionsOpen(false)}
        onSelect={onSelectSession}
      />
      <DiffDrawer
        open={diffOpen}
        path={drawerDiff.path}
        added={drawerDiff.added}
        removed={drawerDiff.removed}
        lines={drawerDiff.lines}
        onClose={() => setDiffOpen(false)}
      />
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onMode={session.setMode}
        onSessions={onSessionsPage}
        onNew={handleNew}
      />
    </div>
  );
}
