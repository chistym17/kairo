import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AppHeader } from "../components/AppHeader";
import { CommandPalette } from "../components/CommandPalette";
import {
  MOCK_BRANCH,
  MOCK_MODEL,
  MOCK_WORKSPACE,
  RECENT_WORKSPACES,
} from "../lib/mock";
import type { Mode } from "../lib/types";

export function Welcome() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("agent");
  const [workspace, setWorkspace] = useState(MOCK_WORKSPACE);
  const [paletteOpen, setPaletteOpen] = useState(false);

  const open = () => navigate(`/s/demo?mode=${mode}`);

  return (
    <div className="app-shell">
      <AppHeader
        workspace={workspace}
        branch={MOCK_BRANCH}
        mode={mode}
        model={MOCK_MODEL}
        onSearch={() => setPaletteOpen(true)}
      />
      <main className="welcome">
        <div className="welcome-inner">
          <div className="eyebrow">
            <span className="pulse" />
            v0.2.1 · local-first agent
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
              onChange={(event) => setWorkspace(event.target.value)}
              spellCheck={false}
            />
            <button className="btn-primary" onClick={open}>
              Open<kbd>↵</kbd>
            </button>
          </div>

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

          <h2 className="section-label">Recent workspaces</h2>
          <div className="recent-list">
            {RECENT_WORKSPACES.map((recent) => (
              <button
                key={recent.path}
                className="recent-item"
                onClick={open}
              >
                <span className="path mono">{recent.path}</span>
                <span className="when">{recent.when}</span>
                <span className="arrow">→</span>
              </button>
            ))}
          </div>
        </div>
      </main>
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onMode={setMode}
        onSessions={() => navigate("/sessions")}
        onNew={open}
      />
    </div>
  );
}
