import { useState } from "react";
import { formatDuration, formatTokens } from "../lib/format";
import type { Mode, Phase } from "../lib/types";

interface ComposerProps {
  mode: Mode;
  phase: Phase;
  tokens: number;
  elapsed: number;
  onMode: (mode: Mode) => void;
  onSend: (text: string) => void;
  onStop: () => void;
}

export function Composer({
  mode,
  phase,
  tokens,
  elapsed,
  onMode,
  onSend,
  onStop,
}: ComposerProps) {
  const [text, setText] = useState("");
  const running = phase === "running" || phase === "awaiting_approval";

  const submit = () => {
    const value = text.trim();
    if (!value || running) return;
    onSend(value);
    setText("");
  };

  return (
    <div className="composer">
      <textarea
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            submit();
          }
        }}
        placeholder={
          mode === "ask"
            ? "Ask about your code (read-only)…"
            : "Describe a change. Kairo will ask before editing…"
        }
        aria-label="Message"
        disabled={phase === "awaiting_approval"}
      />
      <div className="composer-footer">
        <button
          className={`chip ${mode === "ask" ? "sel" : ""}`}
          onClick={() => onMode("ask")}
        >
          ask
        </button>
        <button
          className={`chip ${mode === "agent" ? "sel" : ""}`}
          onClick={() => onMode("agent")}
        >
          agent
        </button>
        <span className="composer-hints">
          <kbd>↵</kbd>send <kbd>shift+↵</kbd>newline <kbd>esc</kbd>
          {running ? "stop" : "close"}
        </span>
        <span className="spacer" />
        {running ? (
          <button className="stop-btn send-btn" onClick={onStop}>
            Stop<kbd>esc</kbd>
          </button>
        ) : (
          <button
            className="send-btn"
            onClick={submit}
            disabled={!text.trim()}
          >
            Send
          </button>
        )}
        <span className="token-meter">
          {formatTokens(tokens)} tok · {formatDuration(elapsed)}
        </span>
      </div>
    </div>
  );
}
