---
description: Ask Cursor Agent to challenge architecture, tradeoffs, reliability, scalability, security, and hidden assumptions.
argument-hint: "[--base main] [--background] [--wait] [--model <id|alias>] [focus text]"
disable-model-invocation: true
allowed-tools: Bash Read Grep Glob
---

# Cursor Adversarial Review

Run the companion in read-only adversarial review mode. Optional text after the flags steers the critique.

```!
"${CLAUDE_PLUGIN_ROOT}/bin/cursor-companion" adversarial-review --stdin-args <<'CURSOR_PLUGIN_ARGS'
$ARGUMENTS
CURSOR_PLUGIN_ARGS
```

Filter the result for actionable risks, weak assumptions, and user-relevant tradeoffs.
