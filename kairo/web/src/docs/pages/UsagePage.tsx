import { Link } from "react-router-dom";
import { Callout } from "../components/Callout";
import { CodeBlock } from "../components/CodeBlock";
import { DocHeading } from "../components/DocHeading";
import { DocsTable } from "../components/DocsTable";

export function UsagePage() {
  const exampleCommands = `cd /path/to/a/small-trusted-repo
kairo ask "Where is the verification status decided?"
kairo
kairo serve --workspace . --port 0`;

  return (
    <>
      <header className="docs-page-header">
        <h1>Usage</h1>
        <p className="docs-lede">
          Modes, scoped workflow, approval controls, verification states, and
          local sessions.
        </p>
      </header>

      <DocHeading id="modes">Modes</DocHeading>
      <p>
        Default edit policy is <code>confirm</code>: approve before the first
        write.
      </p>
      <DocsTable
        caption="Kairo modes and edit policies"
        columns={["Mode", "Behavior"]}
        rowHeaders
        rows={[
          [
            <code>kairo ask</code>,
            "Read-only repository Q&amp;A; no edits.",
          ],
          [
            <>
              <code>kairo</code> / <code>kairo agent</code>
            </>,
            "Explore, propose, edit, verify; confirms before the first edit.",
          ],
          [
            <code>--edit-policy auto</code>,
            "Applies edits without prompts; use only in trusted repositories or CI.",
          ],
        ]}
      />
      <Callout tone="warning" title="Auto policy skips approval prompts.">
        <p>
          Use <code>auto</code> only in trusted repositories or CI. Approval is
          policy, not an OS sandbox; see{" "}
          <Link to="/docs/security">Security and data boundaries</Link>.
        </p>
      </Callout>

      <DocHeading id="walkthrough">Scoped change walkthrough</DocHeading>
      <ol>
        <li>
          <strong>Read.</strong> Search the repository, inspect relevant files,
          and detect project setup.
        </li>
        <li>
          <strong>Propose.</strong> Explain the scoped change and prepare a
          reviewable diff.
        </li>
        <li>
          <strong>Approve.</strong> Confirm mode pauses before the first edit so
          you can inspect or reject it.
        </li>
        <li>
          <strong>Verify.</strong> Apply the approved edit, run relevant project
          checks where possible, and report what was verified.
        </li>
      </ol>

      <DocHeading id="approval-controls">Approval controls</DocHeading>
      <p>Review the proposed diff before choosing.</p>
      <DocsTable
        caption="Approval controls in the terminal and browser interfaces"
        columns={["Interface", "Controls"]}
        rowHeaders
        rows={[
          [
            "Terminal UI",
            <>
              <kbd>Enter</kbd> / <code>t</code> for the task, <code>a</code>{" "}
              once, <code>r</code> reject.
            </>,
          ],
          [
            "Browser UI",
            <>
              Use the approval buttons, or <code>a</code> / <code>t</code> /{" "}
              <code>r</code>.
            </>,
          ],
        ]}
      />

      <DocHeading id="verification-states">Verification states</DocHeading>
      <p>Verification reports what actually ran. Kairo never fabricates a pass.</p>
      <ul>
        <li>
          <span className="docs-tag docs-tag--mint">Verified</span> A suitable
          project check ran and passed.
        </li>
        <li>
          <span className="docs-tag">Unverified</span> No suitable check was
          available (<code>CompletedUnverified</code>).
        </li>
        <li>
          <span className="docs-tag docs-tag--danger">Blocked</span> Environment
          or policy stopped the check, such as missing tooling.
        </li>
        <li>
          <span className="docs-tag docs-tag--danger">Failed</span> A selected
          check ran and failed.
        </li>
      </ul>

      <DocHeading id="sessions">Sessions</DocHeading>
      <p>
        Session history is stored locally as JSON under{" "}
        <code>$KAIRO_SESSION_DIR</code> or <code>./sessions</code>. The local
        browser UI restores the snapshot on refresh and reconnects to the SSE
        stream with replay of missed events.
      </p>

      <DocHeading id="example-commands">Example commands</DocHeading>
      <p>
        Start with a read-only question, then open an interactive session or the
        local browser UI.
      </p>
      <CodeBlock label="typical commands" code={exampleCommands} />
    </>
  );
}
