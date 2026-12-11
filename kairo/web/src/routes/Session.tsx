import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { AppHeader } from "../components/AppHeader";
import { CommandPalette } from "../components/CommandPalette";
import { Composer } from "../components/Composer";
import { DiffDrawer } from "../components/DiffDrawer";
import { RailsDrawer, CompactPlan, RailPanel, SessionsDrawer } from "../components/Rails";
import { StepStrip } from "../components/StepStrip";
import { Transcript } from "../components/Transcript";
import {
  MOCK_BRANCH,
  MOCK_DIFF,
  MOCK_FILE,
  MOCK_MODEL,
  MOCK_PROMPT,
  MOCK_SESSIONS,
  MOCK_WORKSPACE,
} from "../lib/mock";
import { useSession } from "../lib/session";
import type { Mode, SidebarTab } from "../lib/types";

interface SessionProps {
  demo?: boolean;
}

export function Session({ demo: demoProp = false }: SessionProps) {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const demo = demoProp || id === "demo";
  const initialMode: Mode = params.get("mode") === "ask" ? "ask" : "agent";
  const session = useSession(initialMode);

  const [tab, setTab] = useState<SidebarTab>("plan");
  const [railOpen, setRailOpen] = useState(false);
  const [sessionsOpen, setSessionsOpen] = useState(false);
  const [diffOpen, setDiffOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  const sendRef = useRef(session.send);
  sendRef.current = session.send;

  useEffect(() => {
    if (!demo) return;
    const timer = window.setTimeout(() => sendRef.current(MOCK_PROMPT), 700);
    return () => window.clearTimeout(timer);
  }, [demo]);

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
          setPaletteOpen(false);
          setDiffOpen(false);
          setRailOpen(false);
          setSessionsOpen(false);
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
        setDiffOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    paletteOpen,
    diffOpen,
    railOpen,
    sessionsOpen,
    session.state.pendingApproval,
    session.state.phase,
    session.state.changes.length,
    session.approve,
    session.reject,
    session.stop,
  ]);

  const handleNew = () => {
    session.reset();
    setRailOpen(false);
    setSessionsOpen(false);
    setDiffOpen(false);
    setPaletteOpen(false);
  };

  const pending = session.state.pendingApproval;

  return (
    <div className="app-shell">
      <AppHeader
        workspace={MOCK_WORKSPACE}
        branch={MOCK_BRANCH}
        mode={session.state.mode}
        model={MOCK_MODEL}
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
          <div className="rail-title mono">wildlife-api</div>
          <div className="rail-sub mono">{MOCK_WORKSPACE}</div>
          <button className="new-session" onClick={handleNew}>
            New session<kbd>n</kbd>
          </button>
          <div style={{ marginTop: 14 }}>
            {MOCK_SESSIONS.map((item) => (
              <button
                key={item.id}
                className={`rail-session ${item.id === id ? "active" : ""}`}
                onClick={() => navigate(`/s/${item.id}`)}
              >
                {item.title}
              </button>
            ))}
          </div>
        </aside>

        <section className="center">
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
            onDiff={() => setDiffOpen(true)}
          />

          {pending && (
            <div className="pending-banner">
              <span>
                Kairo is blocked, waiting for approval to edit{" "}
                <span className="mono">{MOCK_FILE.split("/").pop()}</span>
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

          {session.state.error && (
            <div className="pending-banner danger">
              {session.state.error}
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
        </section>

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
        onClose={() => setSessionsOpen(false)}
        onSelect={(sessionId) => navigate(`/s/${sessionId}`)}
      />
      <DiffDrawer
        open={diffOpen}
        path={MOCK_FILE}
        added={2}
        removed={2}
        lines={MOCK_DIFF}
        onClose={() => setDiffOpen(false)}
      />
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onMode={session.setMode}
        onSessions={() => navigate("/sessions")}
        onNew={handleNew}
      />
    </div>
  );
}
