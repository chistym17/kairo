import { Link } from "react-router-dom";
import { REPO_URL } from "../../landing/links";
import { Callout } from "../components/Callout";
import { DocHeading } from "../components/DocHeading";

export function SecurityPage() {
  return (
    <>
      <header className="docs-page-header">
        <h1>Security and data boundaries</h1>
        <p className="docs-lede">
          What approval does and does not isolate, where code goes, and how the
          local server and hosted demo are separated.
        </p>
      </header>

      <DocHeading id="approval-policy">
        Approval is policy, not OS isolation
      </DocHeading>
      <p>
        Approval and tool-effect classification run in the application before
        tool execution. They decide what may run or write; they do not sandbox
        the process.
      </p>
      <ul>
        <li>
          Default policy is <code>confirm</code>: approve before the first
          write.
        </li>
        <li>
          <code>ask</code> is read-only; <code>auto</code> applies edits without
          prompting and is only for trusted repositories or CI.
        </li>
        <li>
          Shell command classification is pattern-based. Workspace checks
          mitigate path escapes, but this is not an OS or container sandbox.
        </li>
      </ul>

      <DocHeading id="project-scripts">
        Project scripts run with your permissions
      </DocHeading>
      <p>
        Build/test commands, interpreters, and project scripts run as your user.
        A repository&apos;s test, install, or build script can execute arbitrary
        code with your permissions, even after approval.
      </p>

      <DocHeading id="local-not-offline">
        Local execution is not offline
      </DocHeading>
      <p>
        Workspace reads, tool execution, and sessions stay on your machine.
        Model requests send selected source context, prompts, and conversation
        context to your configured provider, so local-first is not offline.
        Provider usage may cost money.
      </p>

      <DocHeading id="model-provider-context">
        Provider context and config
      </DocHeading>
      <p>
        Assume code relevant to the task is sent to your model provider.
        Repository search selects bounded snippets, but the provider is an
        external data boundary.
      </p>
      <p>
        Settings live in <code>~/.config/kairo/config.toml</code>;{" "}
        <code>kairo config</code> edits them. You can also set{" "}
        <code>LLM_PROVIDER</code> and the provider key such as{" "}
        <code>DEEPSEEK_API_KEY</code> in the environment. Keep credentials local
        and out of tracked files.
      </p>

      <DocHeading id="local-server">Local browser server</DocHeading>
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
          Do not expose it through a public proxy or bind it publicly.
        </li>
      </ul>

      <DocHeading id="hosted-demo">Hosted demo boundaries</DocHeading>
      <p>
        The public Vercel deployment is a static build: landing page and docs,
        plus a mock app at <code>/demo</code>. The mock schedules a scripted
        scenario with no backend or model calls, no provider credentials, and no
        file edits; it is not evidence of live model reliability. Live mode is
        the default for local builds and release binaries.
      </p>

      <DocHeading id="audit-status">Audit status</DocHeading>
      <p>
        See the{" "}
        <a
          href={`${REPO_URL}/blob/main/docs/SECURITY_AUDIT_STATUS.md`}
          target="_blank"
          rel="noreferrer"
        >
          security audit status
        </a>{" "}
        document for the current triage record; it is not a claim of complete
        security.
      </p>

      <DocHeading id="warnings">Warnings</DocHeading>
      <Callout tone="warning" title="Review before running on unfamiliar code.">
        <ul>
          <li>
            Do not point Kairo at secrets-only directories or untrusted
            checkouts without review.
          </li>
          <li>
            Use <code>auto</code> only in trusted repositories or CI.
          </li>
          <li>
            Review <code>git diff</code> before approving or merging changes.
          </li>
          <li>
            Keep <code>kairo serve</code> on <code>127.0.0.1</code>; never expose
            it publicly.
          </li>
        </ul>
      </Callout>
      <p>
        See <Link to="/docs/scope">V1 scope and limitations</Link> for
        reliability limits.
      </p>
    </>
  );
}
