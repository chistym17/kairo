import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AppHeader } from "../components/AppHeader";
import { CommandPalette } from "../components/CommandPalette";
import {
  errorMessage,
  frontendMode,
  KairoApiError,
  kairoClient,
} from "../lib/kairoClient";
import {
  MOCK_BRANCH,
  MOCK_MODEL,
  MOCK_WORKSPACE,
  RECENT_WORKSPACES,
} from "../lib/mock";
import { toSessionSummary } from "../lib/summaries";
import type { Mode, SessionSummary } from "../lib/types";

export function Welcome() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("agent");
  const [workspace, setWorkspace] = useState(MOCK_WORKSPACE);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recent, setRecent] = useState<SessionSummary[]>([]);
  const touched = useRef(false);

  useEffect(() => {
    if (frontendMode === "mock") return;
    let cancelled = false;

    void kairoClient
      .health()
      .then((health) => {
        if (!cancelled && !touched.current) {
          setWorkspace(health.workspace);
        }
      })
      .catch(() => {
        // The Open action will surface the real error.
      });

    void kairoClient
      .listSessions()
      .then((list) => {
        if (!cancelled) setRecent(list.map(toSessionSummary));
      })
      .catch(() => {
        // Recent sessions are optional here.
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const open = async (targetMode: Mode = mode, targetWorkspace = workspace) => {
    if (frontendMode === "mock") {
      navigate(`/s/demo?mode=${targetMode}`);
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const session = await kairoClient.createSession({
        workspace: targetWorkspace,
        mode: targetMode,
      });
      navigate(`/s/${session.id}`);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  const resume = async (sessionId: string) => {
    setBusy(true);
    setError(null);
    try {
      await kairoClient.createSession({ sessionId });
    } catch (err) {
      if (!(err instanceof KairoApiError && err.code === "session_running")) {
        setError(errorMessage(err));
        setBusy(false);
        return;
      }
    }
    navigate(`/s/${sessionId}`);
  };

  return (
    <div className="app-shell">
      <AppHeader
        workspace={workspace}
        branch={frontendMode === "mock" ? MOCK_BRANCH : "—"}
        mode={mode}
        model={MOCK_MODEL}
        connected={frontendMode === "mock" || !error}
        simulated={frontendMode === "mock"}
        onSearch={() => setPaletteOpen(true)}
      />
      <main className="welcome">
        <div className="welcome-inner">
          <div className="eyebrow">
            <span className="pulse" />
            v0.2.2 · local-first agent
          </div>
          <h1>
            A coding agent
            <br />
            that <em>asks first.</em>
          </h1>
          <p className="lede">
            Local-first. Reads your repo, proposes an edit, waits for your
            approval, then verifies the result.
          </p>

          <label className="muted" htmlFor="workspace">
            Workspace
          </label>
          <div className="workspace-row">
            <input
              id="workspace"
              className="field"
              value={workspace}
              onChange={(event) => {
                touched.current = true;
                setWorkspace(event.target.value);
              }}
              spellCheck={false}
            />
            <button
              className="btn-primary"
              onClick={() => void open()}
              disabled={busy}
            >
              {busy ? "Opening…" : "Open"}
              <kbd>↵</kbd>
            </button>
          </div>

          {error && <div className="pending-banner danger">{error}</div>}

          <div className="mode-row">
            <button
              className={`chip ${mode === "ask" ? "sel" : ""}`}
              onClick={() => setMode("ask")}
            >
              ask
            </button>
            <button
              className={`chip ${mode === "agent" ? "sel" : ""}`}
              onClick={() => setMode("agent")}
            >
              agent
            </button>
            <span className="mode-hint">
              read-only vs. edits with approval
            </span>
          </div>

          {frontendMode === "mock" ? (
            <>
              <h2 className="section-label">Recent workspaces</h2>
              <div className="recent-list">
                {RECENT_WORKSPACES.map((item) => (
                  <button
                    key={item.path}
                    className="recent-item"
                    onClick={() => void open(mode, item.path)}
                  >
                    <span className="path mono">{item.path}</span>
                    <span className="when">{item.when}</span>
                    <span className="arrow">→</span>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <h2 className="section-label">Recent sessions</h2>
              <div className="recent-list">
                {recent.length === 0 && (
                  <p className="dim">No saved sessions yet.</p>
                )}
                {recent.slice(0, 6).map((item) => (
                  <button
                    key={item.id}
                    className="recent-item"
                    onClick={() => void resume(item.id)}
                    disabled={busy}
                  >
                    <span className="path mono">{item.title}</span>
                    <span className="when">{item.workspace}</span>
                    <span className="arrow">→</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </main>
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onMode={(next) => setMode(next)}
        onSessions={() => navigate("/sessions")}
        onNew={() => void open()}
      />
    </div>
  );
}
