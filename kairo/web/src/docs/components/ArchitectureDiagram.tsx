export function ArchitectureDiagram() {
  return (
    <figure className="docs-figure docs-arch-figure">
      <div className="docs-arch-scroll">
        <div className="docs-arch" aria-hidden="true">
          <div className="docs-arch-top">
            <div className="docs-arch-column">
              <div className="docs-arch-node">
                <strong>Terminal UI</strong>
                <span>Ratatui</span>
              </div>
              <div className="docs-arch-path">
                <span className="docs-arch-arrow-label">
                  in-process AgentSession API
                </span>
                <span className="docs-arch-line docs-arch-line--stretch" />
              </div>
            </div>
            <div className="docs-arch-column">
              <div className="docs-arch-node">
                <strong>Browser UI</strong>
                <span>React</span>
              </div>
              <div className="docs-arch-path">
                <span className="docs-arch-arrow-label">HTTP + SSE</span>
                <span className="docs-arch-line docs-arch-line--short" />
                <div className="docs-arch-node docs-arch-node--flat">
                  <strong>Local Axum server</strong>
                  <span>127.0.0.1 · token/cookie · SSE replay</span>
                </div>
                <span className="docs-arch-line" />
              </div>
            </div>
          </div>

          <div className="docs-arch-node docs-arch-node--accent">
            <strong>Agent session / typed events</strong>
            <span>Agent runtime</span>
          </div>

          <div className="docs-arch-line docs-arch-line--center" />

          <div className="docs-arch-grid">
            <div className="docs-arch-node">
              <strong>Context + repo intelligence</strong>
              <span>symbols · search · ranking · snippets</span>
            </div>
            <div className="docs-arch-node">
              <strong>Authorization + governance</strong>
              <span>policy · approvals · verification families</span>
            </div>
            <div className="docs-arch-node">
              <strong>LLM provider API</strong>
              <span>external data boundary</span>
            </div>
          </div>

          <div className="docs-arch-line docs-arch-line--center" />

          <div className="docs-arch-node">
            <strong>Tool dispatch</strong>
            <span>read · search · shell · edit — classified before dispatch</span>
          </div>

          <div className="docs-arch-line docs-arch-line--center" />

          <div className="docs-arch-node docs-arch-node--mint">
            <strong>Workspace + verification</strong>
            <span>
              checks report passed, failed, unverified, or environment-blocked
            </span>
          </div>
        </div>
      </div>

      <figcaption>
        One runtime, two shells. The terminal UI drives the AgentSession API in
        process. The browser UI reaches the same API through the loopback server
        over HTTP and SSE.
      </figcaption>

      <div className="sr-only">
        <p>Text equivalent of the architecture diagram:</p>
        <ol>
          <li>
            The Terminal UI (Ratatui) and Browser UI (React) both use the same
            AgentSession API and typed events.
          </li>
          <li>
            The browser UI talks to a local Axum server on 127.0.0.1 over HTTP
            and SSE.
          </li>
          <li>
            The agent runtime coordinates context and repo intelligence,
            authorization and governance, and the external LLM provider API.
          </li>
          <li>
            Authorization decisions gate tool dispatch for read, search, shell,
            and edit actions.
          </li>
          <li>
            Tool dispatch operates on the workspace, and verification reports
            passed, failed, unverified, or environment-blocked outcomes.
          </li>
        </ol>
      </div>
    </figure>
  );
}
