import {
  useEffect,
  useMemo,
  useState,
  type MouseEvent as ReactMouseEvent,
} from "react";
import type { TocEntry } from "./navigation";

function useActiveHeading(toc: TocEntry[]) {
  const ids = useMemo(() => toc.map((entry) => entry.id), [toc]);
  const [activeId, setActiveId] = useState(ids[0] ?? "");

  useEffect(() => {
    setActiveId(ids[0] ?? "");
    const headings = ids
      .map((id) => document.getElementById(id))
      .filter((element): element is HTMLElement => element !== null);

    if (!headings.length || typeof IntersectionObserver === "undefined") {
      return;
    }

    const narrow = window.matchMedia?.("(max-width: 1023px)").matches ?? false;
    const topOffset = narrow ? 148 : 100;
    const visible = new Set<string>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.add(entry.target.id);
          else visible.delete(entry.target.id);
        }
        const current = ids.find((id) => visible.has(id));
        if (current) setActiveId(current);
      },
      { rootMargin: `-${topOffset}px 0px -68% 0px`, threshold: 0 },
    );

    for (const heading of headings) observer.observe(heading);
    return () => observer.disconnect();
  }, [ids]);

  return activeId;
}

function TocLinks({
  toc,
  activeId,
  onNavigate,
}: {
  toc: TocEntry[];
  activeId: string;
  onNavigate?: (event: ReactMouseEvent<HTMLAnchorElement>) => void;
}) {
  return (
    <ul className="docs-toc-list">
      {toc.map((entry) => {
        const active = entry.id === activeId;
        return (
          <li key={entry.id}>
            <a
              className={
                active
                  ? "docs-toc-link is-active"
                  : entry.depth === 3
                    ? "docs-toc-link docs-toc-link--nested"
                    : "docs-toc-link"
              }
              href={`#${entry.id}`}
              aria-current={active ? "location" : undefined}
              onClick={onNavigate}
            >
              {entry.label}
            </a>
          </li>
        );
      })}
    </ul>
  );
}

export function DocsToc({ toc }: { toc: TocEntry[] }) {
  const activeId = useActiveHeading(toc);

  return (
    <nav className="docs-toc" aria-label="On this page">
      <p className="docs-toc-title">On this page</p>
      <TocLinks toc={toc} activeId={activeId} />
    </nav>
  );
}

export function DocsTocMobile({ toc }: { toc: TocEntry[] }) {
  const activeId = useActiveHeading(toc);

  if (!toc.length) return null;

  return (
    <details className="docs-toc-mobile">
      <summary>
        <span>On this page</span>
        <span className="docs-toc-mobile-count" aria-hidden="true">
          {toc.length}
        </span>
      </summary>
      <nav aria-label="On this page (mobile)">
        <TocLinks
          toc={toc}
          activeId={activeId}
          onNavigate={(event) => {
            const details = event.currentTarget.closest("details");
            if (details) details.removeAttribute("open");
          }}
        />
      </nav>
    </details>
  );
}
