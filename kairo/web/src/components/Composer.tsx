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
  demo?: boolean;
}

export function Composer({
  mode,
  phase,
  tokens,
  elapsed,
  onMode,
  onSend,
  onStop,
  demo = false,
}: ComposerProps) {
  const [text, setText] = useState("");
  const running = phase === "running" || phase === "awaiting_approval";
  const inputDisabled = demo || phase === "awaiting_approval";

  const submit = () => {
    if (demo) return;
    const value = text.trim();
    if (!value || running) return;
    onSend(value);
    setText("");
  };

  return (
    <div className={`composer${demo ? " composer--demo" : ""}`}>
      <textarea
        name="message"
        autoComplete="off"
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            submit();
          }
        }}
        placeholder={
          demo
            ? "Demo mode · input is disabled"
            : mode === "ask"
              ? "Ask about your code (read-only)…"
              : "Describe a change. Kairo will ask before editing…"
        }
        aria-label="Message"
        disabled={inputDisabled}
      />
      <div className="composer-footer">
        <button
          type="button"
          className={`chip ${mode === "ask" ? "sel" : ""}`}
          onClick={() => onMode("ask")}
          disabled={demo}
        >
          ask
        </button>
        <button
          type="button"
          className={`chip ${mode === "agent" ? "sel" : ""}`}
          onClick={() => onMode("agent")}
          disabled={demo}
        >
          agent
        </button>
        {!demo && (
          <>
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
          </>
        )}
      </div>
    </div>
  );
}
