import type { ReactNode } from "react";
import { cn } from "../../lib/cn";

interface DocHeadingProps {
  id: string;
  level?: 2 | 3;
  children: ReactNode;
}

export function DocHeading({ id, level = 2, children }: DocHeadingProps) {
  const Tag = level === 2 ? "h2" : "h3";
  const label = typeof children === "string" ? children : id;

  return (
    <Tag
      id={id}
      className={cn(
        "docs-heading",
        level === 2 ? "docs-heading--h2" : "docs-heading--h3",
      )}
    >
      <span>{children}</span>
      <a
        className="docs-anchor"
        href={`#${id}`}
        aria-label={`Link to section: ${label}`}
      >
        <span aria-hidden="true">#</span>
      </a>
    </Tag>
  );
}
