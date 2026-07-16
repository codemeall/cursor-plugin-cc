---
description: Delegate investigation or a fix to Cursor Agent. Rescue may edit the repository by default; use --readonly for a proposal only.
argument-hint: "<task> [--background] [--resume] [--fresh] [--wait] [--readonly] [--model <id|alias>]"
disable-model-invocation: true
allowed-tools: Bash Read Grep Glob
---

# Cursor Rescue

Delegate the task to Cursor Agent. The default is write-capable and uses `--trust --force --sandbox enabled`. Pass `--readonly` to use Ask mode without edits. If the task text itself contains `--`-prefixed tokens, put it after a literal `--` separator (for example `rescue -- explain the --force flag`).

```!
"${CLAUDE_PLUGIN_ROOT}/bin/cursor-companion" rescue --stdin-args <<'CURSOR_PLUGIN_ARGS'
$ARGUMENTS
CURSOR_PLUGIN_ARGS
```

After Cursor returns, inspect the workspace and verification before reporting completion. Preserve unrelated user changes.
