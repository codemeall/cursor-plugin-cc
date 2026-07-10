---
description: Cancel a running Cursor background job.
argument-hint: "<job-id>"
disable-model-invocation: true
allowed-tools: Bash
---

# Cursor Cancel

```!
"${CLAUDE_PLUGIN_ROOT}/bin/cursor-companion" cancel --stdin-args <<'CURSOR_PLUGIN_ARGS'
$ARGUMENTS
CURSOR_PLUGIN_ARGS
```
