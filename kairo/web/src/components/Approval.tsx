import type { ApprovalRequest, DiffLine } from "../lib/types";

export function DiffView({ lines }: { lines: DiffLine[] }) {
  return (
    <div className="diff" role="region" aria-label="Proposed diff">
      {lines.map((line, index) => (
        <div key={`${index}-${line.text}`} className={`diff-line ${line.kind}`}>
          {line.text}
        </div>
      ))}
    </div>
  );
}

interface ApprovalCardProps {
  request: ApprovalRequest;
  resolution?: string;
  pending: boolean;
  onApprove: (kind: "once" | "task") => void;
  onReject: () => void;
  onDiff: () => void;
}

export function ApprovalCard({
  request,
  resolution,
  pending,
  onApprove,
  onReject,
  onDiff,
}: ApprovalCardProps) {
  return (
    <div className={`approval-card${pending ? "" : " resolved"}`}>
      <div className="approval-label">
        {pending ? "Approval required · waiting for you" : resolution}
      </div>
      <dl className="approval-dl">
        <dt>kind</dt>
        <dd>{request.kind}</dd>
        <dt>summary</dt>
        <dd>{request.summary}</dd>
        <dt>reason</dt>
        <dd>{request.reason}</dd>
        <dt>path</dt>
        <dd className="mono">
          {request.path} <span className="success">+{request.added}</span>{" "}
          <span className="danger">−{request.removed}</span>
        </dd>
      </dl>
      {pending && <DiffView lines={request.diff} />}
      {pending ? (
        <div className="approval-actions">
          <button className="btn-primary" onClick={() => onApprove("once")}>
            Approve once<kbd>a</kbd>
          </button>
          <button onClick={() => onApprove("task")}>
            Approve for task<kbd>t</kbd>
          </button>
          <button onClick={onReject}>
            Reject<kbd>r</kbd>
          </button>
          <button onClick={onDiff}>
            View diff<kbd>d</kbd>
          </button>
        </div>
      ) : (
        <div className="approval-actions">
          <button onClick={onDiff}>
            View diff<kbd>d</kbd>
          </button>
        </div>
      )}
    </div>
  );
}
