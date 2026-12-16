# Kairo — known limitations (v2)

Honest limits for users and reviewers. Measured mainly with
`deepseek-v4-flash` on local fixtures (2026-08); these are regression baselines,
not a guarantee on another repository or provider.

## What Kairo is good at

- Read-only **ask** over a real repo
- **Scoped** bugfixes (wrong field, inverted check, one-file contract mismatch)
- Interactive **confirm** edits with a reviewable diff
- Stopping honestly when verify cannot run (`CompletedUnverified` / environment blocked)

## What still fails often

| Limitation | Symptom | Advice |
|---|---|---|
| **Act thrash** | Finds the right file, re-reads / denied tools, stops with **no edit** (`NoProgress`) | Narrow the task; point at the file; retry once |
| **Wrong target** | Edits a related but wrong module | Be explicit in the prompt; review `git diff` |
| **Multi-file / new-file work** | Partial fixes or `apply_patch` on missing paths | Split tasks; create files yourself when needed |
| **Headerless first patch** | First `ApplyPatch` rejected, second succeeds | Usually self-recovers in one turn |
| **Verify environment** | Lint/pytest/npm missing → blocked or timed out | Install project tools, or treat finish as “edit landed, verify locally” |
| **Provider flakes** | DNS / API errors mid-run | Retry; check network and API key |

## Safety and data boundaries

- Default edit policy is **`confirm`** — approve before the first write.
- **`auto`** applies edits without prompting — use only in trusted repos / CI.
- **`ask`** cannot write.
- Approval policies are **not an OS sandbox**. The agent can run shell commands
  and project scripts inside the workspace with your user permissions; do not
  point it at secrets-only trees or untrusted checkouts without review.
- **Local execution is not offline.** Workspace files, tools, and sessions stay
  local; relevant code and conversation context are sent to your selected model
  provider. Provider usage may cost money.
- `kairo serve` binds to `127.0.0.1` only and uses a token/cookie plus Host/Origin
  checks. Do not expose it through a public proxy.

## Evaluation baselines (approximate, not marketing guarantees)

| Fixture | Solid pass rate |
|---|---:|
| VerdictAI | ~90% (+1 near-miss) |
| CodeHack | ~80% |
| AnimalHack | ~70% |
| Annotaa (harder) | ~50% |

Task counts, full methodology, and reproducible artifacts are not packaged on
the project landing page. Treat these numbers as internal regression baselines,
not comparative benchmarks.

## Related

- [Architecture](./ARCHITECTURE.md)
- [Security audit status](./SECURITY_AUDIT_STATUS.md)
- [Release checklist](./RELEASE_CHECKLIST.md)
- [Changelog](../kairo/CHANGELOG.md)
