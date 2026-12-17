import { Menu, X } from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useLocation } from "react-router-dom";
import { SiteFooter } from "../landing/SiteFooter";
import { SiteHeader } from "../landing/SiteHeader";
import { DocsPager } from "./components/DocsPager";
import { DocsSidebar } from "./DocsSidebar";
import { DocsToc, DocsTocMobile } from "./DocsToc";
import type { DocPageId, DocPageMeta, TocEntry } from "./navigation";

interface DocsLayoutProps {
  page: Pick<DocPageMeta, "title" | "navLabel" | "toc">;
  pagerPageId?: DocPageId;
  children: ReactNode;
}

export function DocsLayout({ page, pagerPageId, children }: DocsLayoutProps) {
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);

  const currentPath =
    location.pathname.length > 1
      ? location.pathname.replace(/\/+$/, "")
      : location.pathname;

  useEffect(() => {
    const previousTitle = document.title;
    document.title = `${page.title} · Kairo docs`;
    return () => {
      document.title = previousTitle;
    };
  }, [page.title]);

  useEffect(() => {
    if (location.hash) {
      const id = decodeURIComponent(location.hash.slice(1));
      const target = document.getElementById(id);
      if (target) {
        target.scrollIntoView?.({ block: "start" });
        return;
      }
    }
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [location.pathname, location.hash]);

  const closeDrawer = useCallback((restoreFocus = true) => {
    if (restoreFocus) triggerRef.current?.focus();
    setDrawerOpen(false);
  }, []);

  useEffect(() => {
    if (!drawerOpen) return;
    const drawer = drawerRef.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const getFocusable = () =>
      drawer
        ? Array.from(
            drawer.querySelectorAll<HTMLElement>(
              'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
            ),
          ).filter((element) => !element.hasAttribute("hidden"))
        : [];

    const focusables = getFocusable();
    (focusables[0] ?? drawer)?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeDrawer(true);
        return;
      }
      if (event.key !== "Tab") return;

      const items = getFocusable();
      if (!items.length) {
        event.preventDefault();
        return;
      }

      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;

      if (event.shiftKey) {
        if (active === first || !drawer?.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !drawer?.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [drawerOpen, closeDrawer]);

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  return (
    <div className="landing docs">
      <a className="skip-link" href="#docs-content">
        Skip to documentation content
      </a>
      <SiteHeader />

      <div className="docs-mobile-bar">
        <div className="docs-mobile-bar-inner">
          <button
            ref={triggerRef}
            type="button"
            className="docs-menu-trigger"
            onClick={() => setDrawerOpen(true)}
            aria-expanded={drawerOpen}
            aria-controls="docs-drawer"
          >
            <Menu size={17} strokeWidth={1.75} aria-hidden="true" />
            <span>Docs menu</span>
          </button>
          <span className="docs-mobile-current">{page.navLabel}</span>
        </div>
      </div>

      <div className="docs-layout">
        <aside className="docs-sidebar">
          <DocsSidebar activePath={currentPath} />
        </aside>

        <main id="docs-content" className="docs-main" tabIndex={-1}>
          <article className="docs-article">
            <DocsTocMobile toc={page.toc} />
            {children}
            {pagerPageId ? <DocsPager pageId={pagerPageId} /> : null}
          </article>
        </main>

        <DocsToc toc={page.toc} />
      </div>

      <SiteFooter />

      {drawerOpen && (
        <>
          <button
            type="button"
            className="docs-drawer-backdrop"
            tabIndex={-1}
            aria-label="Close documentation menu"
            onClick={() => closeDrawer(true)}
          />
          <div
            ref={drawerRef}
            id="docs-drawer"
            className="docs-drawer"
            role="dialog"
            aria-modal="true"
            aria-labelledby="docs-drawer-title"
            tabIndex={-1}
          >
            <div className="docs-drawer-head">
              <p id="docs-drawer-title" className="docs-drawer-title">
                Documentation
              </p>
              <button
                type="button"
                className="docs-drawer-close"
                onClick={() => closeDrawer(true)}
                aria-label="Close documentation menu"
              >
                <X size={18} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
            <div className="docs-drawer-body">
              <DocsSidebar
                activePath={currentPath}
                onNavigate={() => setDrawerOpen(false)}
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
