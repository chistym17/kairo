import { ArrowLeft, ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { getPager, type DocPageId } from "../navigation";

interface DocsPagerProps {
  pageId: DocPageId;
}

export function DocsPager({ pageId }: DocsPagerProps) {
  const { previous, next } = getPager(pageId);
  if (!previous && !next) return null;

  return (
    <nav className="docs-pager" aria-label="Documentation pagination">
      {previous ? (
        <Link className="docs-pager-link" to={previous.path} rel="prev">
          <span className="docs-pager-kicker">
            <ArrowLeft size={13} strokeWidth={1.75} aria-hidden="true" />
            Previous
          </span>
          <span className="docs-pager-title">{previous.title}</span>
        </Link>
      ) : (
        <span className="docs-pager-spacer" aria-hidden="true" />
      )}
      {next ? (
        <Link
          className="docs-pager-link docs-pager-link--next"
          to={next.path}
          rel="next"
        >
          <span className="docs-pager-kicker">
            Next
            <ArrowRight size={13} strokeWidth={1.75} aria-hidden="true" />
          </span>
          <span className="docs-pager-title">{next.title}</span>
        </Link>
      ) : null}
    </nav>
  );
}
