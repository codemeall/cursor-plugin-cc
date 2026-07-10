---
description: Ask Cursor Agent for a read-only review of current changes and branch changes.
argument-hint: "[--base main] [--background] [--wait] [--model <id|alias>]"
disable-model-invocation: true
allowed-tools: Bash Read Grep Glob
---

# Cursor Review

Run the companion in read-only review mode. Do not modify files based on Cursor's output unless the user explicitly requests follow-up implementation.

```!
"${CLAUDE_PLUGIN_ROOT}/bin/cursor-companion" review --stdin-args <<'CURSOR_PLUGIN_ARGS'
$ARGUMENTS
CURSOR_PLUGIN_ARGS
```

Review Cursor's findings before presenting them. Prioritize concrete bugs and risks over stylistic preferences.
