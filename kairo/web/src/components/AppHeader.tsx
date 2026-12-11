import { Link } from "react-router-dom";
import type { Mode } from "../lib/types";

interface AppHeaderProps {
  workspace: string;
  branch: string;
  mode: Mode;
  model: string;
  connected?: boolean;
  onMenu?: () => void;
  onSearch?: () => void;
}

export function AppHeader({
  workspace,
  branch,
  mode,
  model,
  connected = true,
  onMenu,
  onSearch,
}: AppHeaderProps) {
  return (
    <header className="app-header">
      {onMenu && (
        <button className="menu-btn" onClick={onMenu} aria-label="Sessions">
          Menu
        </button>
      )}
      <Link className="logo" to="/">
        <span className="mark">◆</span>
        <em>kairo</em>
      </Link>
      <span className="header-meta mono hide-md">{workspace}</span>
      <span className="header-meta mono hide-md">⎇ {branch}</span>
      <span className="badge">{mode}</span>
      <span className="header-meta mono hide-md">{model}</span>
      <span className="spacer" />
      <nav className="header-nav hide-sm">
        <Link to="/sessions">Sessions</Link>
        <Link to="/settings">Settings</Link>
      </nav>
      <span className="header-status hide-sm">
        <span className="dot" />
        {connected ? "connected" : "offline"}
      </span>
      {onSearch && (
        <button className="search-btn hide-sm" onClick={onSearch}>
          Search
          <kbd>⌘K</kbd>
        </button>
      )}
    </header>
  );
}
