# Changelog

## 0.2.0

- **Changed exit-code contract:** the companion now exits `2` when the Cursor run itself fails, is unavailable, or a `--wait` times out (previously always `0`; `1` remains usage/internal error). Orchestrators can now rely on exit status instead of scraping `Succeeded:` from stdout. Background dispatch, `status`, and `result` still exit `0`.
- Add `--` end-of-flags separator: task text containing `--`-prefixed tokens (e.g. `rescue -- explain the --force flag`) no longer crashes the parser; the unknown-flag error now suggests it.
- Sync the plugin/marketplace manifests with the package version (they were stuck at 0.1.0 while the codebase was 0.1.1).

## 0.1.1

- Fix: Restore all plugin slash commands (/cursor:review, /cursor:rescue, etc.) by correcting --stdin-args flag parsing.

## 0.1.0

- Initial Cursor Agent companion plugin for Claude Code.
- Add setup and model discovery with Grok 4.5 and Composer 2.5 aliases.
- Add read-only review, adversarial review, write-capable rescue, and readonly proposal modes.
- Add repository-scoped session resume, structured Cursor JSON parsing, and persistent background jobs.
- Add job status, result, cancellation, validation tests, and GitHub Actions CI.
