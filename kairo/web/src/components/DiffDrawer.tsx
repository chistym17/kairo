import { useEffect, useRef } from "react";
import type { DiffLine } from "../lib/types";
import { DiffView } from "./Approval";

interface DiffDrawerProps {
  open: boolean;
  path: string;
  added: number;
  removed: number;
  lines: DiffLine[];
  onClose: () => void;
}

export function DiffDrawer({
  open,
  path,
  added,
  removed,
  lines,
  onClose,
}: DiffDrawerProps) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="overlay" onClick={onClose}>
      <aside
        className="diff-drawer"
        role="dialog"
        aria-label="Diff"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="diff-drawer-header">
          <span className="path">{path}</span>
          <span className="success mono">+{added}</span>
          <span className="danger mono">−{removed}</span>
          <span className="spacer" />
          <button ref={closeRef} onClick={onClose}>
            Close<kbd>esc</kbd>
          </button>
        </div>
        <div className="diff-drawer-body">
          <DiffView lines={lines} />
          <p className="dim" style={{ fontSize: 12, marginTop: 12 }}>
            <kbd>esc</kbd> close
          </p>
        </div>
      </aside>
    </div>
  );
}
