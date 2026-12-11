import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AppHeader } from "../components/AppHeader";
import {
  MOCK_BRANCH,
  MOCK_MODEL,
  MOCK_SESSIONS,
  MOCK_WORKSPACE,
} from "../lib/mock";

export function Sessions() {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const filtered = MOCK_SESSIONS.filter((session) =>
    `${session.title} ${session.workspace}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );

  return (
    <div className="app-shell">
      <AppHeader
        workspace={MOCK_WORKSPACE}
        branch={MOCK_BRANCH}
        mode="agent"
        model={MOCK_MODEL}
      />
      <main className="page">
        <h1>Sessions</h1>
        <input
          className="field"
          placeholder="Search sessions"
          aria-label="Search sessions"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          style={{ fontFamily: "var(--sans)" }}
        />
        <div className="session-list">
          {filtered.length === 0 && (
            <p className="muted">No sessions match.</p>
          )}
          {filtered.map((session) => (
            <button
              key={session.id}
              className="session-row"
              onClick={() => navigate(`/s/${session.id}`)}
            >
              <span className="title">{session.title}</span>
              <span className="meta">
                {session.workspace} · {session.status} · {session.updatedAt}
              </span>
            </button>
          ))}
        </div>
      </main>
    </div>
  );
}
