# Local Development

Start Claude Code with the local plugin:

```bash
claude --plugin-dir ./plugins/cursor
```

Install and authenticate Cursor Agent if needed:

```bash
curl https://cursor.com/install -fsS | bash
cursor-agent login
```

Run non-billable setup checks:

```text
/cursor:setup
/cursor:models
```

Example delegated work:

```text
/cursor:review --base main --model grok --background
/cursor:adversarial-review --model composer challenge the caching design
/cursor:rescue --model composer-fast fix the failing login test --background
/cursor:rescue --readonly diagnose the flaky test
/cursor:status
/cursor:result cursor-...
```

For marketplace testing from a local clone:

```text
/plugin marketplace add ./cursor-plugin-cc
/plugin install cursor@cursor-plugin-cc
/reload-plugins
```
