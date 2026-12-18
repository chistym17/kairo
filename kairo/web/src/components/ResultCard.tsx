import type { ResultCardData } from "../lib/types";
import { Markdown } from "./Markdown";

interface ResultCardProps {
  result: ResultCardData;
  onDiff: () => void;
  showSummary?: boolean;
}

export function ResultCard({
  result,
  onDiff,
  showSummary = true,
}: ResultCardProps) {
  return (
    <div className={`result-card ${result.status}`}>
      <div className="result-title mono">{result.title}</div>
      {showSummary && result.summary && (
        <div className="result-summary">
          <Markdown>{result.summary}</Markdown>
        </div>
      )}
      {result.changed.length > 0 && (
        <div className="result-changed">
          {result.changed.map((change) => (
            <div key={change.path} className="result-meta mono">
              M {change.path} <span className="success">+{change.added}</span>{" "}
              <span className="danger">−{change.removed}</span>
            </div>
          ))}
        </div>
      )}
      {result.verification.length > 0 && (
        <div className="result-changed">
          {result.verification.map((verification) => (
            <div
              key={verification.command}
              className="result-meta mono"
              style={{
                color: verification.success ? "var(--mint)" : "var(--danger)",
              }}
            >
              {verification.success ? "✓" : "✗"} {verification.command}
              {verification.summary ? ` — ${verification.summary}` : ""}
            </div>
          ))}
        </div>
      )}
      {result.footer && <div className="result-meta mono">{result.footer}</div>}
      {result.changed.length > 0 && (
        <div className="result-actions">
          <button onClick={onDiff}>
            View diff<kbd>d</kbd>
          </button>
        </div>
      )}
    </div>
  );
}
