import { useEffect, useRef } from "react";
import type { Mode } from "../lib/types";

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onMode: (mode: Mode) => void;
  onSessions: () => void;
  onNew: () => void;
}

export function CommandPalette({
  open,
  onClose,
  onMode,
  onSessions,
  onNew,
}: CommandPaletteProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="overlay" onClick={onClose}>
      <div
        className="palette"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-label="Command palette"
      >
        <input ref={inputRef} placeholder="Type a command…" aria-label="Command" />
        <div className="palette-list">
          <button
            className="palette-item"
            onClick={() => {
              onMode("ask");
              onClose();
            }}
          >
            <span>Switch to ask mode</span>
            <kbd>⌘1</kbd>
          </button>
          <button
            className="palette-item"
            onClick={() => {
              onMode("agent");
              onClose();
            }}
          >
            <span>Switch to agent mode</span>
            <kbd>⌘2</kbd>
          </button>
          <button
            className="palette-item"
            onClick={() => {
              onSessions();
              onClose();
            }}
          >
            <span>View sessions</span>
            <kbd>g s</kbd>
          </button>
          <button
            className="palette-item"
            onClick={() => {
              onNew();
              onClose();
            }}
          >
            <span>New session</span>
            <kbd>n</kbd>
          </button>
        </div>
      </div>
    </div>
  );
}
