import { useEffect, useState } from "react";
import { AppHeader } from "../components/AppHeader";
import { frontendMode, kairoClient, type ApiHealth } from "../lib/kairoClient";
import { MOCK_BRANCH, MOCK_MODEL, MOCK_WORKSPACE } from "../lib/mock";

export function Settings() {
  const [health, setHealth] = useState<ApiHealth | null>(null);

  useEffect(() => {
    if (frontendMode === "mock") return;
    let cancelled = false;
    void kairoClient
      .health()
      .then((value) => {
        if (!cancelled) setHealth(value);
      })
      .catch(() => {
        // The page stays useful with the static values below.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const workspace = health?.workspace ?? MOCK_WORKSPACE;
  const model = health?.model ?? MOCK_MODEL;

  return (
    <div className="app-shell">
      <AppHeader
        workspace={workspace}
        branch={frontendMode === "mock" ? MOCK_BRANCH : "—"}
        mode="agent"
        model={model}
        connected={frontendMode === "mock" || health !== null}
        simulated={frontendMode === "mock"}
      />
      <main className="page">
        <h1>Settings</h1>
        <div className="settings-card">
          <div className="settings-row">
            <span className="muted">Provider</span>
            <span className="mono">DeepSeek</span>
          </div>
          <div className="settings-row">
            <span className="muted">Model</span>
            <span className="mono">{model}</span>
          </div>
          <div className="settings-row">
            <span className="muted">Edit policy</span>
            <span className="mono">Confirm edits</span>
          </div>
          <div className="settings-row">
            <span className="muted">Workspace</span>
            <span className="mono">{workspace}</span>
          </div>
          <div className="settings-row">
            <span className="muted">Server</span>
            <span className="mono">
              {frontendMode === "mock" ? "demo (mock)" : "127.0.0.1 · local"}
            </span>
          </div>
          <div className="settings-row">
            <span className="muted">Protocol</span>
            <span className="mono">{health?.protocol ?? "—"}</span>
          </div>
        </div>
        <p className="dim" style={{ marginTop: 16, fontSize: 12 }}>
          Read-only. The local server owns these values.
        </p>
      </main>
    </div>
  );
}
