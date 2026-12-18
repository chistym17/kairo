// Live session hook: snapshot hydration + SSE event pump into the reducer.

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { emptySession, sessionReducer } from "./session";
import {
  errorMessage,
  eventsUrl,
  kairoClient,
  type ApiSession,
} from "./kairoClient";
import {
  eventActions,
  hydrateSession,
  toChange,
  type ApiEnvelope,
} from "./events";
import type { Mode } from "./types";

export type ConnectionStatus =
  | "connecting"
  | "live"
  | "reconnecting"
  | "offline";

export interface LiveSessionInfo {
  sessionId: string;
  workspace: string;
  model: string;
  editPolicy: string;
}

export function useLiveSession(id: string | undefined, initialMode: Mode = "agent") {
  const [state, dispatch] = useReducer(sessionReducer, initialMode, emptySession);
  const [status, setStatus] = useState<ConnectionStatus>("connecting");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<LiveSessionInfo>({
    sessionId: id ?? "",
    workspace: "",
    model: "",
    editPolicy: "",
  });

  const stateRef = useRef(state);
  stateRef.current = state;
  const idRef = useRef(id);
  idRef.current = id;
  const lastSeq = useRef(0);

  const applySnapshot = useCallback((snapshot: ApiSession) => {
    dispatch({ type: "hydrate", state: hydrateSession(snapshot) });
    lastSeq.current = Math.max(lastSeq.current, snapshot.last_seq);
    setInfo({
      sessionId: snapshot.id,
      workspace: snapshot.workspace,
      model: snapshot.model,
      editPolicy: snapshot.edit_policy,
    });
    setError(null);
  }, []);

  const refresh = useCallback(async () => {
    if (!id) return;
    try {
      const snapshot = await kairoClient.getSession(id);
      if (idRef.current !== id) return;
      applySnapshot(snapshot);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [id, applySnapshot]);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    let source: EventSource | null = null;

    setStatus("connecting");
    setError(null);
    lastSeq.current = 0;

    const syncChanges = async () => {
      try {
        const changes = await kairoClient.changes(id);
        if (!cancelled) {
          dispatch({ type: "changes", changes: changes.map(toChange) });
        }
      } catch {
        // Best effort: file_changed events already carry the paths.
      }
    };

    const handleAgent = (message: MessageEvent<string>) => {
      let envelope: ApiEnvelope;
      try {
        envelope = JSON.parse(message.data) as ApiEnvelope;
      } catch {
        return;
      }
      if (envelope.seq <= lastSeq.current) return;
      lastSeq.current = envelope.seq;
      for (const action of eventActions(envelope, stateRef.current)) {
        dispatch(action);
      }
      if (envelope.event.type === "finished") {
        void syncChanges();
      }
    };

    const handleTruncated = () => {
      void refresh();
    };

    const handleEnd = () => {
      setStatus("offline");
      source?.close();
    };

    const connect = async () => {
      let since = 0;
      try {
        const snapshot = await kairoClient.getSession(id);
        if (cancelled) return;
        applySnapshot(snapshot);
        since = snapshot.last_seq;
      } catch (err) {
        if (!cancelled) {
          setError(errorMessage(err));
          setStatus("offline");
        }
        return;
      }

      if (cancelled) return;
      source = new EventSource(eventsUrl(id, since));
      source.onopen = () => {
        if (!cancelled) {
          setStatus("live");
          setError(null);
        }
      };
      source.onerror = () => {
        if (cancelled) return;
        setStatus("reconnecting");
        void refresh();
      };
      source.addEventListener("agent", handleAgent);
      source.addEventListener("replay_truncated", handleTruncated);
      source.addEventListener("end", handleEnd);
    };

    void connect();

    return () => {
      cancelled = true;
      source?.close();
    };
  }, [id, applySnapshot, refresh]);

  const send = useCallback(
    (text: string) => {
      const content = text.trim();
      if (!id || !content) return;
      dispatch({ type: "send", content });
      void kairoClient.send(id, content).catch((err) => {
        dispatch({ type: "error", message: errorMessage(err) });
        void refresh();
      });
    },
    [id, refresh],
  );

  const approve = useCallback(
    (kind: "once" | "task") => {
      const pending = stateRef.current.pendingApproval;
      if (!id || !pending) return;
      dispatch({
        type: "resolve_approval",
        resolution: kind === "task" ? "Approved for task" : "Approved once",
      });
      void kairoClient.decide(id, pending.id, kind).catch((err) => {
        dispatch({ type: "error", message: errorMessage(err) });
        void refresh();
      });
    },
    [id, refresh],
  );

  const reject = useCallback(() => {
    const pending = stateRef.current.pendingApproval;
    if (!id || !pending) return;
    dispatch({ type: "resolve_approval", resolution: "Rejected" });
    void kairoClient.decide(id, pending.id, "reject").catch((err) => {
      dispatch({ type: "error", message: errorMessage(err) });
      void refresh();
    });
  }, [id, refresh]);

  const stop = useCallback(() => {
    if (!id) return;
    void kairoClient.stop(id).catch((err) => {
      dispatch({ type: "error", message: errorMessage(err) });
    });
  }, [id]);

  const reset = useCallback(() => {
    dispatch({ type: "reset" });
  }, []);

  const setMode = useCallback(
    (mode: Mode) => {
      dispatch({ type: "set_mode", mode });
      if (!id) return;
      void kairoClient.setMode(id, mode).catch((err) => {
        dispatch({ type: "error", message: errorMessage(err) });
        void refresh();
      });
    },
    [id, refresh],
  );

  return {
    state,
    status,
    error,
    info,
    send,
    approve,
    reject,
    stop,
    reset,
    setMode,
  };
}
