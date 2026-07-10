---
description: Show a Cursor background job result, session metadata, output, and log locations.
argument-hint: "<job-id>"
disable-model-invocation: true
allowed-tools: Bash Read
---

# Cursor Result

```!
"${CLAUDE_PLUGIN_ROOT}/bin/cursor-companion" result --stdin-args <<'CURSOR_PLUGIN_ARGS'
$ARGUMENTS
CURSOR_PLUGIN_ARGS
```

Claude must review the result and any workspace edits before presenting them as final.
