import { existsSync } from 'node:fs';
import { commandExists, run } from './process.mjs';
import { parseCursorResult } from './parser.mjs';

export const MODEL_ALIASES = Object.freeze({
  grok: 'grok-4.5-xhigh',
  'grok-fast': 'grok-4.5-fast-xhigh',
  composer: 'composer-2.5',
  'composer-fast': 'composer-2.5-fast'
});

export function resolveModel(model) {
  if (!model) return null;
  return MODEL_ALIASES[model] || model;
}

export function configuredCursorCommand() {
  return process.env.CURSOR_PLUGIN_CURSOR_COMMAND || 'cursor-agent';
}

export function detectCursor() {
  const configured = configuredCursorCommand();
  const resolved = configured.includes('/') || configured.includes('\\')
    ? (existsSync(configured) ? configured : null)
    : commandExists(configured);

  if (!resolved) {
    return {
      ok: false,
      command: configured,
      path: null,
      version: null,
      fingerprint: { ok: false, detail: 'Cursor Agent CLI not found.' },
      auth: { ok: false, detail: 'Cursor Agent CLI not found.' },
      models: { ok: false, items: [], raw: '', detail: 'Cursor Agent CLI not found.' }
    };
  }

  const fingerprint = detectFingerprint(resolved);
  const auth = fingerprint.ok ? detectAuth(resolved) : { ok: false, detail: fingerprint.detail };
  const models = fingerprint.ok && auth.ok ? listCursorModels(resolved) : {
    ok: false,
    items: [],
    raw: '',
    detail: auth.detail
  };

  return {
    ok: fingerprint.ok,
    command: configured,
    path: resolved,
    version: detectVersion(resolved),
    fingerprint,
    auth,
    models
  };
}

export function buildHeadlessArgs(prompt, options = {}) {
  const args = ['--print', '--output-format', 'json', '--trust', '--sandbox', 'enabled'];

  if (options.cwd) args.push('--workspace', options.cwd);
  if (options.readOnly) args.push('--mode', 'ask');
  if (options.write) args.push('--force');
  if (options.resumeSessionId) args.push('--resume', options.resumeSessionId);

  const model = resolveModel(options.model);
  if (model) args.push('--model', model);

  args.push(prompt);
  return args;
}

export function runCursorPrompt(prompt, options = {}) {
  const command = configuredCursorCommand();
  const args = buildHeadlessArgs(prompt, options);
  const result = run(command, args, {
    cwd: options.cwd,
    timeout: options.timeout ?? 30 * 60_000,
    maxBuffer: 50 * 1024 * 1024
  });

  if (result.error) throw new Error(`Failed to run ${command}: ${result.error.message}`);

  const parsed = parseCursorResult(result.stdout, result.stderr);
  return {
    ok: result.ok && parsed.ok,
    output: parsed.result || parsed.raw || result.stderr.trim(),
    status: result.status,
    signal: result.signal,
    stderr: result.stderr.trim(),
    sessionId: parsed.sessionId,
    durationMs: parsed.durationMs,
    requestId: parsed.requestId,
    parseError: parsed.parseError,
    model: resolveModel(options.model) || 'auto',
    args
  };
}

export function listCursorModels(command = configuredCursorCommand()) {
  const result = run(command, ['--list-models'], { timeout: 30_000, maxBuffer: 10 * 1024 * 1024 });
  const raw = `${result.stdout}${result.stderr ? `\n${result.stderr}` : ''}`.trim();
  if (!result.ok) {
    return { ok: false, items: [], raw, detail: raw || 'Unable to list Cursor models.' };
  }

  const items = result.stdout
    .split('\n')
    .map((line) => line.trim())
    .map((line) => line.match(/^([^\s]+)\s+-\s+(.+)$/))
    .filter(Boolean)
    .map((match) => ({ id: match[1], name: match[2] }));

  return { ok: true, items, raw: result.stdout.trim(), detail: `${items.length} models available.` };
}

function detectVersion(command) {
  const result = run(command, ['--version'], { timeout: 5_000 });
  return result.ok ? (result.stdout || result.stderr).trim().split('\n')[0] : 'unknown';
}

function detectFingerprint(command) {
  const result = run(command, ['--help'], { timeout: 8_000 });
  const output = `${result.stdout}\n${result.stderr}`;
  const ok = /Start the Cursor Agent/.test(output)
    && /--output-format/.test(output)
    && /--model/.test(output)
    && /--workspace/.test(output);
  return ok
    ? { ok: true, detail: 'Cursor Agent headless flags detected.' }
    : { ok: false, detail: 'Binary does not expose the expected Cursor Agent headless interface.' };
}

function detectAuth(command) {
  const result = run(command, ['status', '--format', 'json'], { timeout: 15_000 });
  const output = `${result.stdout}\n${result.stderr}`.trim();
  if (!result.ok) return { ok: false, detail: output || 'Cursor authentication unavailable.' };

  try {
    const parsed = JSON.parse(result.stdout);
    const explicitlyFalse = parsed.authenticated === false
      || parsed.loggedIn === false
      || parsed.isAuthenticated === false;
    if (explicitlyFalse) return { ok: false, detail: 'Cursor CLI reports that no account is signed in.' };
  } catch {
    // Successful status commands from older CLIs may return text even with --format json.
  }
  return { ok: true, detail: 'Cursor CLI reports an authenticated session.' };
}
