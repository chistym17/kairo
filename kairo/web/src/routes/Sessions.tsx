import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AppHeader } from "../components/AppHeader";
import {
  errorMessage,
  frontendMode,
  KairoApiError,
  kairoClient,
} from "../lib/kairoClient";
import {
  MOCK_BRANCH,
  MOCK_MODEL,
  MOCK_SESSIONS,
  MOCK_WORKSPACE,
} from "../lib/mock";
import { toSessionSummary } from "../lib/summaries";
import type { SessionSummary } from "../lib/types";

export function Sessions() {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [sessions, setSessions] = useState<SessionSummary[]>(
    frontendMode === "mock" ? MOCK_SESSIONS : [],
  );
  const [loading, setLoading] = useState(frontendMode === "http");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (frontendMode === "mock") return;
    let cancelled = false;

    void kairoClient
      .listSessions()
      .then((list) => {
        if (!cancelled) {
          setSessions(list.map(toSessionSummary));
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(errorMessage(err));
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const open = async (sessionId: string) => {
    if (frontendMode === "mock") {
      navigate(`/s/${sessionId}`);
      return;
    }
    setError(null);
    try {
      await kairoClient.createSession({ sessionId });
    } catch (err) {
      if (!(err instanceof KairoApiError && err.code === "session_running")) {
        setError(errorMessage(err));
        return;
      }
    }
    navigate(`/s/${sessionId}`);
  };

  const filtered = sessions.filter((session) =>
    `${session.title} ${session.workspace}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );

  return (
    <div className="app-shell">
      <AppHeader
        workspace={frontendMode === "mock" ? MOCK_WORKSPACE : sessions[0]?.workspace ?? "…"}
        branch={frontendMode === "mock" ? MOCK_BRANCH : "—"}
        mode="agent"
        model={MOCK_MODEL}
        connected={!error}
        simulated={frontendMode === "mock"}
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
        {error && <div className="pending-banner danger">{error}</div>}
        <div className="session-list">
          {loading && <p className="muted">Loading sessions…</p>}
          {!loading && filtered.length === 0 && (
            <p className="muted">No sessions match.</p>
          )}
          {filtered.map((session) => (
            <button
              key={session.id}
              className="session-row"
              onClick={() => void open(session.id)}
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
