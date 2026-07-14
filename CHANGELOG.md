# Changelog

## 0.1.1

- Fix: Restore all plugin slash commands (/cursor:review, /cursor:rescue, etc.) by correcting --stdin-args flag parsing.

## 0.1.0

- Initial Cursor Agent companion plugin for Claude Code.
- Add setup and model discovery with Grok 4.5 and Composer 2.5 aliases.
- Add read-only review, adversarial review, write-capable rescue, and readonly proposal modes.
- Add repository-scoped session resume, structured Cursor JSON parsing, and persistent background jobs.
- Add job status, result, cancellation, validation tests, and GitHub Actions CI.
