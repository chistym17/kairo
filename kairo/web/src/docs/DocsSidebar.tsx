import { ArrowRight, ArrowUpRight, Home } from "lucide-react";
import { Link } from "react-router-dom";
import { DOC_NAV_GROUPS } from "./navigation";

interface DocsSidebarProps {
  activePath: string;
  onNavigate?: () => void;
}

export function DocsSidebar({ activePath, onNavigate }: DocsSidebarProps) {
  return (
    <nav className="docs-nav" aria-label="Documentation">
      {DOC_NAV_GROUPS.map((group) => (
        <div className="docs-nav-group" key={group.label}>
          <p className="docs-nav-group-label">{group.label}</p>
          <ul className="docs-nav-list">
            {group.items.map((item) => {
              if (item.href) {
                return (
                  <li key={item.label}>
                    <a
                      className="docs-nav-link"
                      href={item.href}
                      target="_blank"
                      rel="noreferrer"
                      onClick={onNavigate}
                    >
                      <span>{item.label}</span>
                      <ArrowUpRight
                        size={13}
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    </a>
                  </li>
                );
              }

              const active = item.to === activePath;
              return (
                <li key={item.label}>
                  <Link
                    className={
                      active ? "docs-nav-link is-active" : "docs-nav-link"
                    }
                    to={item.to ?? "/docs"}
                    aria-current={active ? "page" : undefined}
                    onClick={onNavigate}
                  >
                    <span>{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}

      <div className="docs-nav-group docs-nav-group--return">
        <p className="docs-nav-group-label">Kairo</p>
        <ul className="docs-nav-list">
          <li>
            <Link className="docs-nav-link" to="/" onClick={onNavigate}>
              <span className="docs-nav-link-inline">
                <Home size={14} strokeWidth={1.75} aria-hidden="true" />
                Home
              </span>
            </Link>
          </li>
          <li>
            <Link className="docs-nav-link" to="/demo" onClick={onNavigate}>
              <span className="docs-nav-link-inline">
                <ArrowRight size={14} strokeWidth={1.75} aria-hidden="true" />
                Open demo
              </span>
            </Link>
          </li>
        </ul>
      </div>
    </nav>
  );
}
