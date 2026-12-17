import { ArrowRight, Menu, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Button } from "../components/ui/button";
import { REPO_URL } from "./links";

const NAV_ITEMS = [
  { hash: "#how-it-works", label: "How it works" },
  { hash: "#install", label: "Install" },
];

export function SiteHeader() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const onLanding = pathname === "/" || pathname === "";
  const onDocs = pathname === "/docs" || pathname.startsWith("/docs/");
  const resolveHref = (hash: string) => (onLanding ? hash : `/${hash}`);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const close = () => setOpen(false);

  return (
    <header className="landing-header">
      <div className="landing-wrap landing-header-inner">
        <Link className="landing-brand" to="/" aria-label="Kairo home">
          <span aria-hidden="true">◆</span>
          <em>kairo</em>
        </Link>

        <nav className="landing-nav" aria-label="Main">
          {NAV_ITEMS.map((item) => (
            <a key={item.hash} href={resolveHref(item.hash)}>
              {item.label}
            </a>
          ))}
          <Link to="/docs" aria-current={onDocs ? "page" : undefined}>
            Docs
          </Link>
          <a href={REPO_URL} target="_blank" rel="noreferrer">
            GitHub
          </a>
        </nav>

        <div className="landing-header-actions">
          <Button to="/demo" size="sm" className="landing-header-cta">
            Open demo
            <ArrowRight size={14} strokeWidth={1.75} aria-hidden="true" />
          </Button>
          <button
            ref={menuButtonRef}
            type="button"
            className="landing-menu-btn"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            aria-controls="landing-mobile-nav"
            aria-label={open ? "Close navigation" : "Open navigation"}
          >
            {open ? (
              <X size={18} strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Menu size={18} strokeWidth={1.75} aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {open && (
        <nav
          id="landing-mobile-nav"
          className="landing-mobile-nav"
          aria-label="Mobile"
        >
          {NAV_ITEMS.map((item) => (
            <a
              key={item.hash}
              href={resolveHref(item.hash)}
              onClick={close}
            >
              {item.label}
            </a>
          ))}
          <Link
            to="/docs"
            aria-current={onDocs ? "page" : undefined}
            onClick={close}
          >
            Docs
          </Link>
          <a href={REPO_URL} target="_blank" rel="noreferrer" onClick={close}>
            GitHub
          </a>
          <Link to="/demo" className="landing-mobile-demo" onClick={close}>
            Open demo
            <ArrowRight size={14} strokeWidth={1.75} aria-hidden="true" />
          </Link>
        </nav>
      )}
    </header>
  );
}
