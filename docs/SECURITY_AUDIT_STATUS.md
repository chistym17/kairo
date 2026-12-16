# Security audit status

Status of the findings recorded in the earlier
`Security_Correctness_Audit_Formatted.md` report, checked against the current
checkout on 2026-12-17. This is a triage record, not a new independent audit or
a claim of complete security.

## Resolved in current code

| Finding | Current state | Evidence |
|---|---|---|
| 1. `run_command` symlink cwd escape | Uses shared `resolve_workspace_cwd` containment check | `kairo/src/tools/run_command.rs`; `run_command::tests::rejects_symlink_outside_workspace` |
| 2. Compound shell bypasses destructive/secret gates | `safety.rs` classifies each shell segment | `kairo/src/tools/safety.rs`; `blocks_chained_destructive_shells`, `blocks_chained_secret_probes` |
| 3. Non-read git subcommands treated as read-only | Explore classification allows known read-only git subcommands; others fall through to external effect | `kairo/src/tools/shell_cache.rs`; `classifies_git_as_explore_and_npm_as_not`; authorization tests |
| 4. Network command with “test”/“lint” in URL treated as verification | Verification family matching requires command patterns and rejects network tools | `kairo/src/governance/fingerprint.rs`; `rejects_network_commands_masquerading_as_verify` |
| 5. `run_command` allowlist interpreted as containment | Documented boundary, not a sandbox: interpreters/project tools still execute code | README and `docs/ARCHITECTURE.md` safety sections |
| 6. Chained env probes | Covered by segment-aware secret-probe checks; child processes clear inherited environment anyway | `safety.rs`, `run_shell.rs::env_clear_hides_parent_secrets` |
| 7. TOCTOU window after cwd check | Mitigated in operation, not eliminated; still no fd-relative chdir or OS sandbox | `kairo/src/tools/mod.rs::resolve_workspace_cwd` |
| 8. Dead no-op branch in write preview | Removed | `kairo/src/authorization/types.rs::format_write_preview` |
| 9. Reversed/zero sed range silently degraded | Returns no read intent for zero or reversed ranges | `kairo/src/tools/shell_read.rs`; `ignores_reversed_or_zero_sed_range` |
| 10. Duplicated primary-binary logic | Shared helpers are used by safety, mutation, and cache paths; one small local helper remains in `shell_cache.rs` | `kairo/src/tools/shell_mutation.rs`, `safety.rs`, `shell_cache.rs` |

## Residual boundaries

- Tool and command policies run in-process and are not an OS sandbox.
- The model provider is an external data boundary and receives code context.
- Shell command classification is parser/pattern-based; it should not be relied
  on as containment against deliberately hostile repositories.
- Running untrusted project build/test commands can execute arbitrary code with
  the user's permissions.
- The local web server is loopback-only with token/cookie and Host/Origin
  checks; do not expose it through a public proxy or bind it publicly.

## Verification

The current unit suite includes regression tests for the shell, workspace
path, authorization, and verification findings listed above. Live/provider tests
are separate from these credential-free checks.
