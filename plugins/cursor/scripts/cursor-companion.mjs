#!/usr/bin/env node
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertCommandShape, parseArgs, tokenizeArguments, usage } from './lib/args.mjs';
import { gatherRepositoryContext } from './lib/context.mjs';
import {
  detectCursor,
  listCursorModels,
  MODEL_ALIASES,
  resolveModel,
  runCursorPrompt
} from './lib/cursor.mjs';
import { detectRepository } from './lib/git.mjs';
import { commandExists } from './lib/process.mjs';
import { buildPrompt } from './lib/prompts.mjs';
import { extractPatch } from './lib/parser.mjs';
import {
  createJob,
  latestRescueSession,
  outputFile,
  promptFile,
  readJob,
  readJobOutput,
  startJob,
  updateJob
} from './lib/jobs.mjs';
import { renderStatus } from './lib/tracked-jobs.mjs';

const SCRIPT_PATH = fileURLToPath(import.meta.url);
const PLUGIN_ROOT = resolve(dirname(SCRIPT_PATH), '..');
const MARKETPLACE_ROOT = resolve(PLUGIN_ROOT, '..', '..');

// Exit code contract: 0 = success, 1 = usage/internal error, 2 = the Cursor run
// itself failed, was unavailable, or timed out. Background dispatch, status, and
// result retrieval stay 0; job state lives in job.json.
const EXIT_RUN_FAILED = 2;

function markRunFailed() {
  process.exitCode = EXIT_RUN_FAILED;
}

async function main() {
  let parsed = parseArgs(process.argv.slice(2));
  if (parsed.flags.stdinArgs) {
    const raw = await readStdin();
    const reparsed = parseArgs([parsed.command, ...tokenizeArguments(raw)]);
    parsed = { ...reparsed, flags: { ...reparsed.flags, stdinArgs: true } };
  }

  if (!parsed.command || parsed.flags.help) {
    console.log(usage());
    return;
  }
  assertCommandShape(parsed);

  switch (parsed.command) {
    case 'setup':
      console.log(await setup());
      return;
    case 'models':
      console.log(await models());
      return;
    case 'review':
    case 'adversarial-review':
    case 'rescue':
      console.log(await runMode(parsed.command, parsed));
      return;
    case 'status':
      console.log(await renderStatus());
      return;
    case 'result':
      console.log(await result(parsed.positionals[0]));
      return;
    case 'cancel':
      console.log(await cancel(parsed.positionals[0]));
      return;
    case 'execute-job':
      await executeJob(parsed.flags.job);
      return;
    default:
      throw new Error(`Unknown command: ${parsed.command}\n\n${usage()}`);
  }
}

async function setup() {
  const node = process.version;
  const git = commandExists('git');
  const repo = detectRepository();
  const cursor = detectCursor();
  const requiredModels = modelAvailability(cursor.models.items);

  return [
    '# Cursor Plugin Setup',
    '',
    statusLine('Node.js', Boolean(node), node),
    statusLine('Git', Boolean(git), git || 'not found on PATH'),
    statusLine('Repository', repo.ok, repo.ok ? `${repo.root} (${formatRepoRef(repo)})` : repo.error),
    statusLine(
      'Cursor Agent CLI',
      cursor.ok,
      cursor.ok
        ? `${cursor.command} -> ${cursor.path} (${cursor.version})`
        : `${cursor.command} unavailable: ${cursor.fingerprint.detail}`
    ),
    statusLine('Cursor authentication', cursor.auth.ok, cursor.auth.detail),
    statusLine('Grok 4.5 models', requiredModels.grok, requiredModels.grok ? 'available' : 'not found for this account'),
    statusLine('Composer 2.5 models', requiredModels.composer, requiredModels.composer ? 'available' : 'not found for this account'),
    '',
    '## Install/setup notes',
    '',
    '- Install Cursor Agent: `curl https://cursor.com/install -fsS | bash`.',
    '- Authenticate with `cursor-agent login`, or set `CURSOR_API_KEY` for non-interactive environments.',
    '- This plugin always invokes `cursor-agent`, not the ambiguous `agent` command.',
    '- Override the binary with `CURSOR_PLUGIN_CURSOR_COMMAND=/absolute/path/to/cursor-agent`.',
    '- Reviews and readonly rescue use Cursor Ask mode with sandboxing enabled.',
    '- Write-capable rescue uses `--force --sandbox enabled`.',
    `- Test locally with: \`claude --plugin-dir ${PLUGIN_ROOT}\``,
    `- Add this local marketplace with: \`/plugin marketplace add ${MARKETPLACE_ROOT}\``,
    '- Install from it with: `/plugin install cursor@cursor-plugin-cc`'
  ].join('\n');
}

async function models() {
  const cursor = detectCursor();
  if (!cursor.ok) return `# Cursor Models\n\nCursor Agent unavailable: ${cursor.fingerprint.detail}`;
  if (!cursor.auth.ok) return `# Cursor Models\n\nAuthentication unavailable: ${cursor.auth.detail}`;

  const listed = cursor.models.ok ? cursor.models : listCursorModels(cursor.path);
  if (!listed.ok) return `# Cursor Models\n\n${listed.detail}`;

  const aliases = Object.entries(MODEL_ALIASES).map(([alias, id]) => `- \`${alias}\` → \`${id}\``);
  const targets = listed.items.filter((item) => /^(grok-4\.5|composer-2\.5)/.test(item.id));
  const targetLines = targets.length > 0
    ? targets.map((item) => `- \`${item.id}\` — ${item.name}`)
    : ['- No Grok 4.5 or Composer 2.5 models were returned for this account.'];

  return [
    '# Cursor Models',
    '',
    '## Plugin aliases',
    '',
    ...aliases,
    '',
    '## Grok 4.5 and Composer 2.5',
    '',
    ...targetLines,
    '',
    `Cursor returned ${listed.items.length} models. Raw model IDs may also be passed with \`--model\`.`
  ].join('\n');
}

async function runMode(mode, parsed) {
  if (mode === 'rescue' && !parsed.task) {
    throw new Error('rescue requires a task, for example: rescue fix failing tests');
  }

  const base = parsed.flags.base || 'main';
  const context = gatherRepositoryContext({ base: mode === 'rescue' ? undefined : base });
  if (!context.repo.ok) {
    markRunFailed();
    return ['# Cursor execution unavailable', '', 'This command must run inside a Git repository.', '', context.repo.error].join('\n');
  }

  const write = mode === 'rescue' && !parsed.flags.readonly;
  const prompt = buildPrompt(mode, context, {
    task: parsed.task,
    write
  });
  const resolvedModel = resolveModel(parsed.flags.model) || 'auto';
  let resumeSessionId = null;

  if (parsed.flags.resume) {
    const previous = await latestRescueSession(context.repo.root);
    if (!previous) {
      throw new Error(`No completed Cursor rescue session found for ${context.repo.root}. Use --fresh or omit --resume.`);
    }
    resumeSessionId = previous.sessionId;
  }

  const cursor = detectCursor();
  if (!cursor.ok || !cursor.auth.ok) {
    markRunFailed();
    return unavailableMessage(cursor);
  }

  if (parsed.flags.background) {
    const job = await createJob({
      mode,
      repo: context.repo,
      prompt,
      task: parsed.task,
      flags: {
        base,
        resume: parsed.flags.resume,
        fresh: parsed.flags.fresh,
        readonly: parsed.flags.readonly,
        model: parsed.flags.model,
        resolvedModel,
        resumeSessionId
      }
    });
    const started = await startJob(job, SCRIPT_PATH);
    if (parsed.flags.wait) return waitForJob(started.id);
    return [
      `Started Cursor job: ${started.id}`,
      `Status: ${started.status}`,
      `PID: ${started.pid}`,
      `Model: ${resolvedModel}`,
      write ? 'Mode: write-capable, sandbox enabled' : 'Mode: read-only / proposal-only',
      resumeSessionId ? `Resuming session: ${resumeSessionId}` : 'Session: fresh',
      '',
      'Use /cursor:status to monitor it.',
      `Use /cursor:result ${started.id} to inspect the output.`
    ].join('\n');
  }

  const response = runCursorPrompt(prompt, {
    cwd: context.repo.root,
    readOnly: !write,
    write,
    model: parsed.flags.model,
    resumeSessionId
  });
  if (!response.ok) markRunFailed();
  return renderExecutionResult(response);
}

async function executeJob(jobId) {
  if (!jobId) throw new Error('execute-job requires --job <job-id>');
  const job = await waitForStartedJob(jobId);

  try {
    await updateJob(jobId, {
      status: 'running',
      startedAt: job.startedAt || new Date().toISOString(),
      progress: 'reading prompt'
    });
    const prompt = await readFile(promptFile(jobId), 'utf8');
    await updateJob(jobId, { progress: 'running cursor-agent' });

    const before = await readJob(jobId);
    if (before.status === 'cancelled') return;

    const write = job.mode === 'rescue' && !job.flags.readonly;
    const response = runCursorPrompt(prompt, {
      cwd: job.repository,
      readOnly: !write,
      write,
      model: job.flags.model,
      resumeSessionId: job.flags.resumeSessionId || null
    });

    const after = await readJob(jobId);
    if (after.status === 'cancelled') return;

    await writeFile(outputFile(jobId), renderExecutionResult(response), 'utf8');
    await updateJob(jobId, {
      status: response.ok ? 'completed' : 'failed',
      finishedAt: new Date().toISOString(),
      progress: response.ok ? 'completed' : `cursor-agent exited with ${response.status}`,
      sessionId: response.sessionId,
      requestId: response.requestId,
      durationMs: response.durationMs,
      model: job.flags.model || null,
      resolvedModel: response.model,
      stderr: response.stderr,
      exitStatus: response.status
    });
  } catch (error) {
    const after = await readJob(jobId).catch(() => null);
    if (after?.status === 'cancelled') return;
    await writeFile(outputFile(jobId), `# Cursor job failed\n\n${error.stack || error.message}\n`, 'utf8');
    await updateJob(jobId, {
      status: 'failed',
      finishedAt: new Date().toISOString(),
      progress: error.message
    });
  }
}

async function waitForStartedJob(jobId) {
  const deadline = Date.now() + 2_000;
  let job = await readJob(jobId);
  while (!job.pid && job.status === 'queued' && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 25));
    job = await readJob(jobId);
  }
  return job;
}

async function result(jobId) {
  if (!jobId) throw new Error('result requires <job-id>');
  const job = await readJob(jobId);
  const output = await readJobOutput(jobId);
  return [
    '# Cursor Job Result',
    '',
    `Job ID: ${job.id}`,
    `Status: ${job.status}`,
    `Repository: ${job.repository || '(unknown)'}`,
    `Model: ${job.resolvedModel || 'auto'}`,
    `Session ID: ${job.sessionId || '(none)'}`,
    `Request ID: ${job.requestId || '(none)'}`,
    `Duration: ${job.durationMs == null ? '(unknown)' : `${job.durationMs}ms`}`,
    `Exit status: ${job.exitStatus == null ? '(unknown)' : job.exitStatus}`,
    `Started: ${job.startedAt || '(not started)'}`,
    `Finished: ${job.finishedAt || '(not finished)'}`,
    `PID: ${job.pid || '(none)'}`,
    `Output file: ${job.outputFile}`,
    `Prompt file: ${job.promptFile}`,
    job.stderr ? `Stderr: ${job.stderr}` : 'Stderr: (empty)',
    '',
    output || '(No output yet.)'
  ].join('\n');
}

async function cancel(jobId) {
  if (!jobId) throw new Error('cancel requires <job-id>');
  const job = await readJob(jobId);
  if (job.status !== 'running') return `Job ${jobId} is not running. Current status: ${job.status}.`;
  if (job.pid) killJobProcess(job.pid);
  await updateJob(jobId, {
    status: 'cancelled',
    finishedAt: new Date().toISOString(),
    progress: 'cancelled by user'
  });
  return `Cancelled Cursor job ${jobId}.`;
}

function killJobProcess(pid) {
  try {
    process.kill(-pid, 'SIGTERM');
  } catch (error) {
    if (error.code !== 'ESRCH') {
      try {
        process.kill(pid, 'SIGTERM');
      } catch (inner) {
        if (inner.code !== 'ESRCH') throw inner;
      }
    }
  }
}

async function waitForJob(jobId) {
  const deadline = Date.now() + 30 * 60_000;
  while (Date.now() < deadline) {
    const job = await readJob(jobId);
    if (['completed', 'failed', 'cancelled'].includes(job.status)) {
      if (job.status !== 'completed') markRunFailed();
      return result(jobId);
    }
    await new Promise((resolve) => setTimeout(resolve, 1500));
  }
  markRunFailed();
  return `Timed out waiting for ${jobId}. Use /cursor:status and /cursor:result ${jobId}.`;
}

function renderExecutionResult(response) {
  const patch = extractPatch(response.output);
  return [
    '# Cursor Output',
    '',
    response.output || '(empty output)',
    '',
    '# Patch',
    '',
    patch ? `\`\`\`diff\n${patch}\n\`\`\`` : '(No patch detected in the response. Write-capable runs may have edited the workspace directly.)',
    '',
    '# Session Metadata',
    '',
    `Session ID: ${response.sessionId || '(none)'}`,
    `Request ID: ${response.requestId || '(none)'}`,
    `Model: ${response.model || 'auto'}`,
    `Duration: ${response.durationMs == null ? '(unknown)' : `${response.durationMs}ms`}`,
    `Exit status: ${response.status ?? 'unknown'}`,
    `Signal: ${response.signal ?? 'none'}`,
    `Succeeded: ${response.ok ? 'yes' : 'no'}`,
    response.parseError ? `Parse warning: ${response.parseError}` : null,
    response.stderr ? `Stderr: ${response.stderr}` : null
  ].filter((line) => line !== null).join('\n');
}

function unavailableMessage(cursor) {
  const reason = !cursor.ok ? cursor.fingerprint.detail : cursor.auth.detail;
  return ['# Cursor execution unavailable', '', reason, '', 'Run `/cursor:setup` for setup details.'].join('\n');
}

function modelAvailability(items) {
  return {
    grok: items.some((item) => item.id.startsWith('grok-4.5')),
    composer: items.some((item) => item.id.startsWith('composer-2.5'))
  };
}

function statusLine(label, ok, detail) {
  return `- ${ok ? 'OK' : 'MISSING'} ${label}: ${detail}`;
}

function formatRepoRef(repo) {
  return repo.head === '(unborn)' ? `${repo.branch} ${repo.head}` : `${repo.branch}@${repo.head}`;
}

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
