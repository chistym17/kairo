import { ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";
import { LINKS, REPO_URL } from "../../landing/links";
import { DocHeading } from "../components/DocHeading";
import { DocsTable } from "../components/DocsTable";

export function ScopePage() {
  return (
    <>
      <header className="docs-page-header">
        <h1>V1 scope and limitations</h1>
        <p className="docs-lede">
          What Kairo is good at today, where it still fails, and explicit
          non-goals.
        </p>
      </header>

      <DocHeading id="good-at">What Kairo is good at now</DocHeading>
      <ul>
        <li>
          <strong>Read-only ask</strong> over a real repository.
        </li>
        <li>
          <strong>Scoped bugfixes</strong> such as a wrong field, an inverted
          check, or a one-file contract mismatch.
        </li>
        <li>
          <strong>Interactive confirm edits</strong> with a reviewable diff.
        </li>
        <li>
          <strong>Honest stopping</strong> when verification cannot run, such as{" "}
          <code>CompletedUnverified</code> or an environment-blocked result.
        </li>
      </ul>

      <DocHeading id="known-limitations">Known limitations</DocHeading>
      <DocsTable
        caption="Known limitations, symptoms, and advice"
        columns={["Limitation", "Symptom", "Advice"]}
        rowHeaders
        rows={[
          [
            "Act thrash",
            <>
              Finds the right file, re-reads or hits denied tools, and stops
              with no edit (<code>NoProgress</code>).
            </>,
            "Narrow the task; point at the file; retry once.",
          ],
          [
            "Wrong target",
            "Edits a related but wrong module.",
            "Be explicit in the prompt; review git diff.",
          ],
          [
            "Multi-file / new-file work",
            <>
              Partial fixes, or <code>apply_patch</code> on missing paths.
            </>,
            "Split tasks; create files yourself when needed.",
          ],
          [
            "Headerless first patch",
            "First ApplyPatch rejected, second succeeds.",
            "Usually self-recovers in one turn.",
          ],
          [
            "Verify environment",
            "Missing lint/pytest/npm blocks or times out verification.",
            "Install project tools, or verify locally after the edit.",
          ],
          [
            "Provider flakes",
            "DNS or API errors mid-run.",
            "Retry; check network and API key.",
          ],
        ]}
      />

      <DocHeading id="safety-boundaries">Safety and data boundaries</DocHeading>
      <p>
        Default policy is <code>confirm</code>; <code>auto</code> skips prompts
        and is only for trusted repositories or CI. Approval is not an OS
        sandbox, local execution is not offline, and <code>kairo serve</code>{" "}
        stays loopback-only. See{" "}
        <Link to="/docs/security">Security and data boundaries</Link>.
      </p>

      <DocHeading id="non-goals">V1 non-goals</DocHeading>
      <ul>
        <li>No OS or container sandbox claim.</li>
        <li>No offline or local-model claim.</li>
        <li>No hosted agent service.</li>
        <li>No claim of unattended, broad multi-file reliability.</li>
      </ul>

      <DocHeading id="related">Related documents</DocHeading>
      <div className="docs-related-list">
        <a href={LINKS.limitations} target="_blank" rel="noreferrer">
          <span>Known limitations</span>
          <ArrowUpRight size={14} strokeWidth={1.75} aria-hidden="true" />
        </a>
        <a
          href={`${REPO_URL}/blob/main/docs/SECURITY_AUDIT_STATUS.md`}
          target="_blank"
          rel="noreferrer"
        >
          <span>Security audit status</span>
          <ArrowUpRight size={14} strokeWidth={1.75} aria-hidden="true" />
        </a>
        <a
          href={`${REPO_URL}/blob/main/docs/RELEASE_CHECKLIST.md`}
          target="_blank"
          rel="noreferrer"
        >
          <span>Release checklist</span>
          <ArrowUpRight size={14} strokeWidth={1.75} aria-hidden="true" />
        </a>
        <a
          href={`${REPO_URL}/blob/main/kairo/CHANGELOG.md`}
          target="_blank"
          rel="noreferrer"
        >
          <span>Changelog</span>
          <ArrowUpRight size={14} strokeWidth={1.75} aria-hidden="true" />
        </a>
      </div>
    </>
  );
}
