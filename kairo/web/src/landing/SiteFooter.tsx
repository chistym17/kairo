import { Link } from "react-router-dom";
import { LINKS, REPO_URL } from "./links";

export function SiteFooter() {
  return (
    <footer className="landing-footer">
      <div className="landing-wrap landing-footer-inner">
        <span className="landing-footer-brand">
          <span aria-hidden="true">◆</span> Kairo, MIT licensed
        </span>
        <nav aria-label="Footer">
          <Link to="/docs">Docs</Link>
          <Link to="/docs/scope">Limitations</Link>
          <Link to="/demo">Open demo</Link>
          <a href={REPO_URL} target="_blank" rel="noreferrer">
            Source
          </a>
          <a href={LINKS.releases} target="_blank" rel="noreferrer">
            Releases
          </a>
        </nav>
      </div>
    </footer>
  );
}
