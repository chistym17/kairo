import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { LINKS } from "../../landing/links";
import { Callout } from "../components/Callout";
import { CodeBlock } from "../components/CodeBlock";
import { DocHeading } from "../components/DocHeading";
import { DOC_PAGES } from "../navigation";

const INSTALL_COMMAND = `curl -fsSL ${LINKS.installer} | sh`;

export function OverviewPage() {
  const quickstart = `${INSTALL_COMMAND}
kairo config
cd /path/to/a/small-trusted-repo
kairo health
kairo ask "Give a short overview of this repo and identify its test command."`;

  return (
    <>
      <header className="docs-page-header">
        <h1>Kairo documentation</h1>
        <p className="docs-lede">
          Kairo is a local coding agent that reads a repository, proposes a
          scoped change, waits for approval, then reports what it verified.
        </p>
      </header>

      <DocHeading id="what-is-kairo">What Kairo is</DocHeading>
      <p>
        Kairo asks before editing and works best on focused changes. One Rust
        runtime powers both a terminal UI and a local browser UI; tools, files,
        sessions, and approvals stay on your machine.
      </p>
      <p>
        Relevant code and conversation context are sent to your configured
        model provider, so local-first is not offline.
      </p>

      <Callout tone="warning" title="The hosted demo is simulated.">
        <p>
          The public <Link to="/demo">demo</Link> is a static mock build that
          replays a scripted scenario with no backend requests, model calls, or
          file edits.
        </p>
      </Callout>

      <DocHeading id="core-workflow">Core workflow</DocHeading>
      <ol>
        <li>
          <strong>Read.</strong> Search code and symbols, inspect relevant
          files, and detect project setup.
        </li>
        <li>
          <strong>Propose.</strong> Explain the scoped edit and prepare a
          reviewable patch.
        </li>
        <li>
          <strong>Approve.</strong> Confirm policy pauses before the first edit;
          read-only mode denies writes.
        </li>
        <li>
          <strong>Verify.</strong> Run relevant project checks when available
          and report the result honestly.
        </li>
      </ol>

      <DocHeading id="quickstart">Quickstart</DocHeading>
      <p>
        Install a prebuilt binary, configure a provider, and try a read-only
        question in a small, trusted repository.
      </p>
      <CodeBlock label="quickstart" code={quickstart} />
      <p>
        Next: <Link to="/docs/install">Install</Link>,{" "}
        <Link to="/docs/usage">Usage</Link>, or{" "}
        <Link to="/docs/architecture">Architecture</Link>.
      </p>

      <DocHeading id="documentation-index">Documentation index</DocHeading>
      <div className="docs-index-grid">
        {DOC_PAGES.filter((page) => page.id !== "overview").map((page) => (
          <Link className="docs-index-card" to={page.path} key={page.id}>
            <span className="docs-index-group">{page.group}</span>
            <span className="docs-index-title">{page.navLabel}</span>
            <span className="docs-index-description">{page.description}</span>
            <span className="docs-index-arrow" aria-hidden="true">
              Read {page.navLabel}
              <ArrowRight size={14} strokeWidth={1.75} />
            </span>
          </Link>
        ))}
      </div>
    </>
  );
}
