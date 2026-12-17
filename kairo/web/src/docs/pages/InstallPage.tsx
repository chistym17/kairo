import { Link } from "react-router-dom";
import { LINKS, REPO_URL } from "../../landing/links";
import { Callout } from "../components/Callout";
import { CodeBlock } from "../components/CodeBlock";
import { DocHeading } from "../components/DocHeading";
import { DocsTable } from "../components/DocsTable";

const INSTALL_COMMAND = `curl -fsSL ${LINKS.installer} | sh`;

export function InstallPage() {
  const sourceBuild = `git clone ${REPO_URL}.git
cd kairo
(cd kairo/web && npm ci && VITE_KAIRO_MODE=http npm run build)
cargo build --release -p kairo --bin kairo
./target/release/kairo --help`;

  const verifyCommands = `cd /path/to/a/small-trusted-repo
kairo health
kairo ask "Give a short overview of this repo and identify its test command."`;

  const browserCommands = `kairo serve
# If the port is already in use:
kairo serve --port 0`;

  return (
    <>
      <header className="docs-page-header">
        <h1>Install</h1>
        <p className="docs-lede">
          Install a prebuilt binary, configure a model provider, verify the CLI,
          and start the local browser interface.
        </p>
      </header>

      <DocHeading id="requirements">Platform and requirements</DocHeading>
      <p>
        Prebuilt binaries are available for Linux x86_64, macOS Apple Silicon,
        and macOS Intel. Rust and Node are not required for a release binary.
      </p>
      <p>
        <strong>You need:</strong> a supported model-provider API key. DeepSeek
        (<code>deepseek-v4-flash</code>) is recommended; Groq and AgentRouter are
        also supported. Provider usage may cost money.
      </p>

      <DocHeading id="install">Install command</DocHeading>
      <p>
        The installer places Kairo in <code>~/.local/bin</code>.
      </p>
      <CodeBlock label="install command" code={INSTALL_COMMAND} />

      <DocHeading id="path">PATH troubleshooting</DocHeading>
      <p>
        If the installer prints a PATH line, run it first. You can also add{" "}
        <code>~/.local/bin</code> to your shell profile:
      </p>
      <CodeBlock
        label="PATH export"
        code={'export PATH="$HOME/.local/bin:$PATH"'}
      />

      <DocHeading id="configure">Configure a provider</DocHeading>
      <p>
        Run <code>kairo config</code> to choose the provider, model, and API key.
        Settings are stored in <code>~/.config/kairo/config.toml</code>.
      </p>
      <CodeBlock label="provider setup" code={"kairo config"} />
      <p>
        For a missing or invalid API key, you can also set{" "}
        <code>LLM_PROVIDER=deepseek</code> and <code>DEEPSEEK_API_KEY</code> in
        the environment.
      </p>
      <Callout tone="note" title="Provider context leaves your machine.">
        <p>
          Model requests send relevant code and conversation context to your
          chosen provider. See{" "}
          <Link to="/docs/security">Security and data boundaries</Link>.
        </p>
      </Callout>

      <DocHeading id="verify">Verify the install</DocHeading>
      <p>
        Start in a small, trusted repository and check provider health, then ask
        a read-only question.
      </p>
      <CodeBlock label="verify install" code={verifyCommands} />
      <p>
        If a check cannot run, Kairo reports blocked or unverified instead of a
        pass.
      </p>

      <DocHeading id="browser-ui">Local browser UI</DocHeading>
      <p>
        <code>kairo serve</code> starts a local server on <code>127.0.0.1</code>{" "}
        and opens a tokenized URL. Stop it with <kbd>Ctrl-C</kbd>.
      </p>
      <CodeBlock label="local browser UI" code={browserCommands} />
      <Callout tone="warning" title="Keep the server local.">
        <p>
          <code>kairo serve</code> is loopback-only. Do not expose it through a
          public proxy or bind it publicly.
        </p>
      </Callout>

      <DocHeading id="build-from-source">Build from source</DocHeading>
      <p>
        Building from source requires Rust and Node.js 22+. Build the browser UI
        before the binary so it is embedded.
      </p>
      <CodeBlock label="build from source" code={sourceBuild} />

      <DocHeading id="troubleshooting">Troubleshooting</DocHeading>
      <DocsTable
        caption="Common installation and setup issues and their fixes"
        columns={["Issue", "Fix"]}
        rowHeaders
        rows={[
          [
            <code>kairo: command not found</code>,
            <>
              Run the <code>export PATH=&quot;$HOME/.local/bin:$PATH&quot;</code>{" "}
              line printed by the installer, or add it to your shell profile.
            </>,
          ],
          [
            "API key or provider error",
            <>
              Run <code>kairo config</code> and confirm the selected model is
              available to your provider account.
            </>,
          ],
          [
            "Web port already in use",
            <>
              Run <code>kairo serve --port 0</code>.
            </>,
          ],
        ]}
      />
    </>
  );
}
