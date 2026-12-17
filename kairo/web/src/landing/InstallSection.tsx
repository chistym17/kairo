import { ArrowRight, Check, Copy, Terminal } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { LINKS } from "./links";

type CopyState = "idle" | "copied" | "error";

const INSTALL_COMMAND = `curl -fsSL ${LINKS.installer} | sh`;

// Display lines are shell-continued so they stay readable on narrow screens.
// The copy button still writes the single-line INSTALL_COMMAND above.
const TERMINAL_LINES: Array<{ text: string; tone?: "comment" | "accent" }> = [
  { text: "# 1. Install (no Rust or Node)", tone: "comment" },
  { text: "curl -fsSL \\", tone: "accent" },
  { text: "  https://github.com/chistym17/\\", tone: "accent" },
  { text: "kairo/releases/latest/download/\\", tone: "accent" },
  { text: "install.sh | sh", tone: "accent" },
  { text: "" },
  { text: "# 2. Configure a provider", tone: "comment" },
  { text: "kairo config" },
  { text: "" },
  { text: "# 3. Ask a read-only question", tone: "comment" },
  { text: "cd /path/to/a/small-trusted-repo" },
  { text: "kairo health" },
  { text: 'kairo ask "Give a short \\' },
  { text: "overview of this repo and \\" },
  { text: 'identify its test command."' },
];

export function InstallSection() {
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
      await navigator.clipboard.writeText(INSTALL_COMMAND);
      setCopyState("copied");
    } catch {
      setCopyState("error");
    }
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopyState("idle"), 1800);
  };

  const copyLabel =
    copyState === "copied"
      ? "Copied"
      : copyState === "error"
        ? "Select to copy"
        : "Copy install command";

  const copyStatus =
    copyState === "copied"
      ? "Install command copied to clipboard."
      : copyState === "error"
        ? "Clipboard unavailable. Select the command to copy it."
        : "";

  return (
    <section
      id="install"
      className="landing-section landing-install"
      aria-labelledby="install-title"
    >
      <div className="landing-wrap">
        <div className="install-shell">
          <div className="install-copy">
            <h2 id="install-title">Run it on your own machine.</h2>
            <ol className="install-steps">
              <li>
                <span className="install-step-number" aria-hidden="true">
                  1
                </span>
                <div>
                  <strong>Install the prebuilt binary</strong>
                  <p>Linux x86_64, macOS Intel, or Apple Silicon.</p>
                </div>
              </li>
              <li>
                <span className="install-step-number" aria-hidden="true">
                  2
                </span>
                <div>
                  <strong>Configure a provider</strong>
                  <p>Add your own API key; DeepSeek is recommended.</p>
                </div>
              </li>
              <li>
                <span className="install-step-number" aria-hidden="true">
                  3
                </span>
                <div>
                  <strong>Ask in a small, trusted repo</strong>
                  <p>Then run the terminal UI or local browser UI.</p>
                </div>
              </li>
            </ol>

            <div className="landing-link-row">
              <Link to="/docs/install">
                Full install guide
                <ArrowRight size={13} strokeWidth={1.75} aria-hidden="true" />
              </Link>
              <Link to="/docs/security">
                Security and data
                <ArrowRight size={13} strokeWidth={1.75} aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="install-terminal-wrap">
            <div className="install-terminal">
              <div className="install-terminal-head">
                <span className="install-terminal-label">
                  <Terminal size={13} strokeWidth={1.75} aria-hidden="true" />
                  install
                </span>
                <button
                  type="button"
                  className="install-copy-btn"
                  onClick={() => void copy()}
                >
                  {copyState === "copied" ? (
                    <Check size={13} strokeWidth={2} aria-hidden="true" />
                  ) : (
                    <Copy size={13} strokeWidth={1.75} aria-hidden="true" />
                  )}
                  {copyLabel}
                </button>
              </div>
              <pre className="install-terminal-body" aria-label="Install commands">
                <code>
                  {TERMINAL_LINES.map((line, index) => (
                    <span
                      key={`${index}-${line.text}`}
                      className={line.tone ? `terminal-${line.tone}` : undefined}
                    >
                      {line.text}
                      {"\n"}
                    </span>
                  ))}
                </code>
              </pre>
            </div>
            <p className="install-note">
              Start the terminal UI with <code>kairo</code>, or the local browser
              UI with <code>kairo serve</code> on <code>127.0.0.1</code>. Stop
              it with Ctrl-C.
            </p>
            <span className="sr-only" role="status" aria-live="polite">
              {copyStatus}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
