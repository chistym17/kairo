import { Info, ShieldCheck, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../../lib/cn";

export type CalloutTone = "note" | "verified" | "warning";

interface CalloutProps {
  tone?: CalloutTone;
  title: string;
  children: ReactNode;
}

const ICONS = {
  note: Info,
  verified: ShieldCheck,
  warning: TriangleAlert,
} as const;

export function Callout({ tone = "note", title, children }: CalloutProps) {
  const Icon = ICONS[tone];
  return (
    <div
      className={cn("docs-callout", `docs-callout--${tone}`)}
      role="note"
    >
      <span className="docs-callout-icon" aria-hidden="true">
        <Icon size={16} strokeWidth={1.75} />
      </span>
      <div className="docs-callout-copy">
        <p className="docs-callout-title">{title}</p>
        <div className="docs-callout-body">{children}</div>
      </div>
    </div>
  );
}
