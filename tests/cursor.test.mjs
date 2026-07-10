import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildHeadlessArgs,
  detectCursor,
  listCursorModels,
  resolveModel,
  runCursorPrompt
} from '../plugins/cursor/scripts/lib/cursor.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FAKE_SRC = join(__dirname, 'fixtures', 'fake-cursor-agent.mjs');

function installFake(binDir) {
  const dest = join(binDir, 'cursor-agent');
  writeFileSync(dest, `#!/usr/bin/env sh\nexec node "${FAKE_SRC}" "$@"\n`, 'utf8');
  chmodSync(dest, 0o755);
  return dest;
}

test('model aliases map to exact Cursor IDs and raw IDs pass through', () => {
  assert.equal(resolveModel('grok'), 'grok-4.5-xhigh');
  assert.equal(resolveModel('grok-fast'), 'grok-4.5-fast-xhigh');
  assert.equal(resolveModel('composer'), 'composer-2.5');
  assert.equal(resolveModel('composer-fast'), 'composer-2.5-fast');
  assert.equal(resolveModel('custom-model'), 'custom-model');
  assert.equal(resolveModel(undefined), null);
});

test('read-only argv uses ask mode, workspace, sandbox, model, and session without force', () => {
  const args = buildHeadlessArgs('review', {
    cwd: '/repo', readOnly: true, model: 'grok', resumeSessionId: 'session-1'
  });
  assert.deepEqual(args.slice(0, 6), ['--print', '--output-format', 'json', '--trust', '--sandbox', 'enabled']);
  assert.deepEqual(args.slice(args.indexOf('--workspace'), args.indexOf('--workspace') + 2), ['--workspace', '/repo']);
  assert.deepEqual(args.slice(args.indexOf('--mode'), args.indexOf('--mode') + 2), ['--mode', 'ask']);
  assert.deepEqual(args.slice(args.indexOf('--resume'), args.indexOf('--resume') + 2), ['--resume', 'session-1']);
  assert.deepEqual(args.slice(args.indexOf('--model'), args.indexOf('--model') + 2), ['--model', 'grok-4.5-xhigh']);
  assert.equal(args.includes('--force'), false);
  assert.equal(args.at(-1), 'review');
});

test('write argv enables force and does not set ask mode', () => {
  const args = buildHeadlessArgs('fix', { cwd: '/repo', write: true });
  assert.equal(args.includes('--force'), true);
  assert.equal(args.includes('--mode'), false);
  assert.equal(args.includes('--model'), false);
});

test('fake Cursor detection, models, and structured execution work', () => {
  const binDir = mkdtempSync(join(tmpdir(), 'cursor-plugin-bin-'));
  const fake = installFake(binDir);
  const logPath = join(binDir, 'args.log');
  const previous = process.env.CURSOR_PLUGIN_CURSOR_COMMAND;
  const previousLog = process.env.FAKE_CURSOR_LOG;
  process.env.CURSOR_PLUGIN_CURSOR_COMMAND = fake;
  process.env.FAKE_CURSOR_LOG = logPath;

  try {
    const detected = detectCursor();
    assert.equal(detected.ok, true);
    assert.equal(detected.auth.ok, true);
    assert.match(detected.version, /fake/);
    assert.equal(detected.models.items.some((item) => item.id === 'composer-2.5'), true);

    const listed = listCursorModels(fake);
    assert.equal(listed.ok, true);
    assert.equal(listed.items.length, 6);

    const response = runCursorPrompt('inspect this', { cwd: binDir, readOnly: true, model: 'composer' });
    assert.equal(response.ok, true);
    assert.equal(response.sessionId, '11111111-2222-4333-8444-555555555555');
    assert.equal(response.requestId, 'fake-request-id');
    assert.equal(response.durationMs, 42);
    assert.equal(response.model, 'composer-2.5');
    assert.match(response.output, /Fake Cursor response/);

    const calls = readFileSync(logPath, 'utf8').trim().split('\n').map(JSON.parse);
    assert.equal(calls.some((args) => args.includes('--force')), false);
  } finally {
    if (previous === undefined) delete process.env.CURSOR_PLUGIN_CURSOR_COMMAND;
    else process.env.CURSOR_PLUGIN_CURSOR_COMMAND = previous;
    if (previousLog === undefined) delete process.env.FAKE_CURSOR_LOG;
    else process.env.FAKE_CURSOR_LOG = previousLog;
  }
});

test('detection reports authentication failure and malformed execution output', () => {
  const binDir = mkdtempSync(join(tmpdir(), 'cursor-plugin-bin-'));
  const fake = installFake(binDir);
  const previous = process.env.CURSOR_PLUGIN_CURSOR_COMMAND;
  const previousAuth = process.env.FAKE_CURSOR_AUTH;
  const previousBehavior = process.env.FAKE_CURSOR_BEHAVIOR;
  process.env.CURSOR_PLUGIN_CURSOR_COMMAND = fake;

  try {
    process.env.FAKE_CURSOR_AUTH = 'fail';
    const detected = detectCursor();
    assert.equal(detected.ok, true);
    assert.equal(detected.auth.ok, false);

    delete process.env.FAKE_CURSOR_AUTH;
    process.env.FAKE_CURSOR_BEHAVIOR = 'invalid-json';
    const response = runCursorPrompt('inspect', { cwd: binDir, readOnly: true });
    assert.equal(response.ok, false);
    assert.match(response.parseError, /Invalid Cursor Agent JSON/);
  } finally {
    if (previous === undefined) delete process.env.CURSOR_PLUGIN_CURSOR_COMMAND;
    else process.env.CURSOR_PLUGIN_CURSOR_COMMAND = previous;
    if (previousAuth === undefined) delete process.env.FAKE_CURSOR_AUTH;
    else process.env.FAKE_CURSOR_AUTH = previousAuth;
    if (previousBehavior === undefined) delete process.env.FAKE_CURSOR_BEHAVIOR;
    else process.env.FAKE_CURSOR_BEHAVIOR = previousBehavior;
  }
});
