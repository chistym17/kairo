import { AppHeader } from "../components/AppHeader";
import { MOCK_BRANCH, MOCK_MODEL, MOCK_WORKSPACE } from "../lib/mock";

export function Settings() {
  return (
    <div className="app-shell">
      <AppHeader
        workspace={MOCK_WORKSPACE}
        branch={MOCK_BRANCH}
        mode="agent"
        model={MOCK_MODEL}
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
            <span className="mono">{MOCK_MODEL}</span>
          </div>
          <div className="settings-row">
            <span className="muted">Edit policy</span>
            <span className="mono">Confirm edits</span>
          </div>
          <div className="settings-row">
            <span className="muted">Server</span>
            <span className="mono">127.0.0.1:4317</span>
          </div>
        </div>
        <p className="dim" style={{ marginTop: 16, fontSize: 12 }}>
          Read-only in this demo. The local server will own these values.
        </p>
      </main>
    </div>
  );
}
