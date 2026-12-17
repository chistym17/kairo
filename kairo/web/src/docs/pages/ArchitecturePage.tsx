import { Link } from "react-router-dom";
import { ArchitectureDiagram } from "../components/ArchitectureDiagram";
import { DocHeading } from "../components/DocHeading";
import { DocsTable } from "../components/DocsTable";

export function ArchitecturePage() {
  return (
    <>
      <header className="docs-page-header">
        <h1>Architecture</h1>
        <p className="docs-lede">
          One Rust runtime serves both the terminal UI and the local browser UI.
          Neither interface contains its own model loop.
        </p>
      </header>

      <DocHeading id="system-overview">System overview</DocHeading>
      <p>
        The runtime sits between the interfaces, the model provider, and the
        workspace. Typed events are the shared contract, and tool calls are
        classified before dispatch.
      </p>
      <ArchitectureDiagram />

      <DocHeading id="main-parts">Main runtime parts</DocHeading>
      <p>
        The shared runtime lives under <code>kairo/src/</code>; the browser
        client lives under <code>kairo/web/src/</code>.
      </p>
      <DocsTable
        caption="Main runtime parts and responsibilities"
        columns={["Part", "Responsibility"]}
        rowHeaders
        rows={[
          [
            "Interfaces",
            "Terminal UI (Ratatui) and local browser UI (React) share the same session API.",
          ],
          [
            "Agent runtime",
            "Context construction, model turns, tool dispatch, budgets, and recovery.",
          ],
          [
            "Repository context",
            "Symbol extraction, path and content search, ranking, and bounded snippets.",
          ],
          [
            "Policy and tools",
            "Effect classification, read-only/confirm/auto policy, approvals, and file, search, shell, and git tools.",
          ],
          [
            "Verification and persistence",
            "Project check selection with honest outcomes; sessions under $KAIRO_SESSION_DIR or ./sessions.",
          ],
          [
            "Model provider",
            "External API that receives selected code and conversation context.",
          ],
        ]}
      />

      <DocHeading id="request-and-event-flow">Request and event flow</DocHeading>
      <ol>
        <li>
          The CLI or local server opens an <code>AgentSession</code> with a
          workspace, mode, and edit policy.
        </li>
        <li>
          The agent loop builds context from the prompt, project instructions,
          recent history, and repository search tools.
        </li>
        <li>
          The provider returns text or tool calls. Tools are classified before
          dispatch; mutations may require approval, and read-only mode denies
          them.
        </li>
        <li>
          The loop emits typed events. The CLI renders them directly; the local
          server serves them over SSE. After an edit, verification reports
          passed, failed, unverified, or environment-blocked.
        </li>
      </ol>

      <DocHeading id="local-browser-server">Local browser server</DocHeading>
      <p>
        <code>kairo serve</code> is a local tool, not a hosted service:
      </p>
      <ul>
        <li>
          Binds to <code>127.0.0.1</code> only.
        </li>
        <li>
          Requires a loopback <code>Host</code> header and checks browser origin
          on state-changing requests.
        </li>
        <li>
          Exchanges the one-time URL token for an <code>HttpOnly</code>,{" "}
          <code>SameSite=Strict</code> cookie. API requests accept the cookie or{" "}
          <code>X-Kairo-Token</code>.
        </li>
        <li>
          Serves a per-session SSE stream with sequence IDs and snapshot replay
          on reconnect.
        </li>
        <li>
          Release binaries embed the built browser UI, so Node is not required
          to run them.
        </li>
      </ul>

      <DocHeading id="deliberate-boundaries">Deliberate boundaries</DocHeading>
      <p>
        <strong>Approval is policy, not OS isolation</strong>, and local-first
        is not offline: selected code and context go to your model provider.
        See <Link to="/docs/security">Security and data boundaries</Link> for
        the full boundary model.
      </p>
      <p>
        Scoped work is the target. See{" "}
        <Link to="/docs/scope">V1 scope and limitations</Link> for current
        failure modes and non-goals.
      </p>
    </>
  );
}
