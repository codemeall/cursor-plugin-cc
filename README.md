# cursor-plugin-cc

Claude Code plugin for delegating repository-aware review and implementation tasks to the official Cursor Agent CLI. It makes Cursor-hosted Grok 4.5 and Composer 2.5 available from a Claude Code workflow without requiring a separate Grok account.

Claude remains the orchestrator: it plans the task, invokes Cursor for a focused pass, and reviews the result before presenting it.

## Install

Install Cursor Agent:

```bash
curl https://cursor.com/install -fsS | bash
```

Authenticate with an existing Cursor account:

```bash
cursor-agent login
```

For non-interactive environments, set `CURSOR_API_KEY` instead.

In Claude Code, add the GitHub marketplace and install the plugin:

```text
/plugin marketplace add codemeall/cursor-plugin-cc
/plugin install cursor@cursor-plugin-cc
/reload-plugins
```

Then verify the local CLI, authentication, and model access:

```text
/cursor:setup
/cursor:models
```

## Update

If the plugin is already installed, refresh the marketplace and update to the latest release, then reload:

```text
/plugin marketplace update cursor-plugin-cc
/plugin update cursor@cursor-plugin-cc
/reload-plugins
```

If plugin update is not available, uninstall and reinstall instead:

```text
/plugin uninstall cursor@cursor-plugin-cc
/plugin install cursor@cursor-plugin-cc
/reload-plugins
```

See [CHANGELOG.md](CHANGELOG.md) for what changed in each release.

## Commands

```text
/cursor:review --base main --model grok --background
/cursor:adversarial-review --model composer challenge caching and retry design
/cursor:rescue --model composer-fast fix failing tests --background
/cursor:rescue --readonly diagnose a flaky test
/cursor:status
/cursor:result <job-id>
/cursor:cancel <job-id>
```

- `/cursor:review` performs a read-only review of staged, unstaged, and branch changes.
- `/cursor:adversarial-review` challenges architecture, security, reliability, scale, and assumptions without editing.
- `/cursor:rescue <task>` delegates investigation and implementation. It is write-capable by default and runs with Cursor's sandbox enabled.
- `/cursor:rescue --readonly <task>` produces a diagnosis or proposal without edits.
- `/cursor:status`, `/cursor:result`, and `/cursor:cancel` manage detached background jobs.

Common options:

- `--base <ref>` selects the comparison base for review commands.
- `--background` starts a detached job; `--wait` waits for it to finish.
- `--model <id|alias>` chooses any model returned by `cursor-agent --list-models`.
- `--resume` continues the latest successful rescue session for the same repository.
- `--fresh` explicitly starts a new rescue session.
- `--readonly` makes rescue proposal-only.

## Model selection

If `--model` is omitted, Cursor chooses its normal Auto model. The plugin provides these conveniences:

| Alias | Cursor model ID |
| --- | --- |
| `grok` | `grok-4.5-xhigh` |
| `grok-fast` | `grok-4.5-fast-xhigh` |
| `composer` | `composer-2.5` |
| `composer-fast` | `composer-2.5-fast` |

Raw model IDs remain supported. Availability depends on the signed-in Cursor account and may change; `/cursor:models` queries the local CLI dynamically.

## Safety and sessions

Reviews and readonly rescue use Cursor Ask mode with `--sandbox enabled`. Write-capable rescue uses `--trust --force --sandbox enabled`, allowing unattended edits while retaining Cursor's sandbox.

Every structured result stores the Cursor session ID. `--resume` selects only a completed rescue session from the current repository, avoiding Cursor's global “continue latest” behavior.

Background job state is stored under `~/.cursor-plugin/jobs/`.

## Requirements

- Claude Code with plugin support.
- Node.js 18.18 or newer.
- Git available on `PATH`.
- Official Cursor Agent CLI available as `cursor-agent`.
- A Cursor account with access to the selected model.

If needed, point the plugin at a specific binary:

```bash
export CURSOR_PLUGIN_CURSOR_COMMAND="$HOME/.local/bin/cursor-agent"
```

The plugin intentionally never invokes the shorter `agent` command because other CLIs may claim that name.
