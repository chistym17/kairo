import { Check, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "../../lib/cn";

type CopyState = "idle" | "copied" | "error";

interface CodeBlockProps {
  code: string;
  label?: string;
  className?: string;
}

export function CodeBlock({
  code,
  label = "code",
  className,
}: CodeBlockProps) {
  const [copyState, setCopyState] = useState<CopyState>("idle");
  const timer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
  }, []);

  const copy = async () => {
    try {
      if (!navigator.clipboard) throw new Error("clipboard unavailable");
      await navigator.clipboard.writeText(code);
      setCopyState("copied");
    } catch {
      setCopyState("error");
    }
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopyState("idle"), 1800);
  };

  const buttonLabel =
    copyState === "copied"
      ? "Copied"
      : copyState === "error"
        ? "Select to copy"
        : "Copy";

  const buttonName =
    copyState === "copied"
      ? `${label} copied`
      : copyState === "error"
        ? `Clipboard unavailable. Copy ${label} manually`
        : `Copy ${label}`;

  const status =
    copyState === "copied"
      ? `${label} copied to clipboard.`
      : copyState === "error"
        ? `Clipboard unavailable. Select the ${label} block to copy it.`
        : "";

  return (
    <div className={cn("docs-code", className)}>
      <div className="docs-code-head">
        <span className="docs-code-label">{label}</span>
        <button
          type="button"
          className="docs-copy-btn"
          onClick={() => void copy()}
          aria-label={buttonName}
        >
          {copyState === "copied" ? (
            <Check size={13} strokeWidth={2} aria-hidden="true" />
          ) : (
            <Copy size={13} strokeWidth={1.75} aria-hidden="true" />
          )}
          <span>{buttonLabel}</span>
        </button>
      </div>
      <pre className="docs-code-body" tabIndex={0} aria-label={`${label} code`}>
        <code>{code}</code>
      </pre>
      <span className="sr-only" role="status" aria-live="polite">
        {status}
      </span>
    </div>
  );
}
