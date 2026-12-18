import { Link } from "react-router-dom";
import type { Mode } from "../lib/types";

interface AppHeaderProps {
  workspace: string;
  branch: string;
  mode: Mode;
  model: string;
  connected?: boolean;
  simulated?: boolean;
  onReplay?: () => void;
  onMenu?: () => void;
  onSearch?: () => void;
}

export function AppHeader({
  workspace,
  branch,
  mode,
  model,
  connected = true,
  simulated = false,
  onReplay,
  onMenu,
  onSearch,
}: AppHeaderProps) {
  const projectUrl = import.meta.env.VITE_PROJECT_URL;

  return (
    <>
      <header className="app-header">
        {onMenu && (
          <button
            type="button"
            className="menu-btn"
            onClick={onMenu}
            aria-label="Sessions"
          >
            Sessions
          </button>
        )}
        <Link className="logo" to="/" aria-label="Kairo home">
          <span className="mark" aria-hidden="true">
            ◆
          </span>
          <em aria-hidden="true">kairo</em>
        </Link>
        {!simulated && (
          <>
            {workspace && (
              <span className="header-meta mono hide-md">{workspace}</span>
            )}
            {branch && branch !== "—" && (
              <span className="header-meta mono hide-md">⎇ {branch}</span>
            )}
          </>
        )}
        <span className="badge">{mode}</span>
        {!simulated && (
          <span className="header-meta mono hide-md">{model}</span>
        )}
        <span className="spacer" />
        {!simulated && (
          <nav className="header-nav hide-sm">
            <Link to="/sessions">Sessions</Link>
            <Link to="/settings">Settings</Link>
          </nav>
        )}
        <span className="header-status hide-sm">
          <span className="dot" aria-hidden="true" />
          {simulated ? "simulated" : connected ? "connected" : "offline"}
        </span>
        {!simulated && onSearch && (
          <button type="button" className="search-btn hide-sm" onClick={onSearch}>
            Search
            <kbd>⌘K</kbd>
          </button>
        )}
      </header>
      {simulated && (
        <div className="demo-banner">
          <span className="demo-banner-text">
            Interactive demo · simulated run · no files or API calls
          </span>
          <div className="demo-banner-actions">
            {onReplay && (
              <button
                type="button"
                className="demo-banner-btn"
                onClick={onReplay}
              >
                Replay
              </button>
            )}
            {projectUrl && (
              <a className="demo-banner-link" href={projectUrl}>
                About Kairo
              </a>
            )}
          </div>
        </div>
      )}
    </>
  );
}
