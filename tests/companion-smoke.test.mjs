import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdtempSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const COMPANION = join(__dirname, '..', 'plugins', 'cursor', 'scripts', 'cursor-companion.mjs');
const FAKE_SRC = join(__dirname, 'fixtures', 'fake-cursor-agent.mjs');

function installFake(binDir) {
  const dest = join(binDir, 'cursor-agent');
  writeFileSync(dest, `#!/usr/bin/env sh\nexec node "${FAKE_SRC}" "$@"\n`, 'utf8');
  chmodSync(dest, 0o755);
  return dest;
}

function runCompanion(args, env) {
  return spawnSync(process.execPath, [COMPANION, ...args], {
    encoding: 'utf8', cwd: join(__dirname, '..'), env: { ...process.env, ...env }
  });
}

test('setup and models report fake Cursor capabilities', () => {
  const binDir = mkdtempSync(join(tmpdir(), 'cursor-plugin-bin-'));
  const fake = installFake(binDir);
  const env = { CURSOR_PLUGIN_CURSOR_COMMAND: fake };
  const setup = runCompanion(['setup'], env);
  assert.equal(setup.status, 0, setup.stderr || setup.stdout);
  assert.match(setup.stdout, /OK Cursor Agent CLI/);
  assert.match(setup.stdout, /OK Cursor authentication/);
  assert.match(setup.stdout, /OK Grok 4\.5 models/);
  assert.match(setup.stdout, /OK Composer 2\.5 models/);

  const models = runCompanion(['models'], env);
  assert.equal(models.status, 0, models.stderr || models.stdout);
  assert.match(models.stdout, /`grok` → `grok-4\.5-xhigh`/);
  assert.match(models.stdout, /`composer` → `composer-2\.5`/);
});

test('review and write rescue use the fake Cursor CLI successfully', () => {
  const binDir = mkdtempSync(join(tmpdir(), 'cursor-plugin-bin-'));
  const fake = installFake(binDir);
  const logPath = join(binDir, 'args.log');
  const env = { CURSOR_PLUGIN_CURSOR_COMMAND: fake, FAKE_CURSOR_LOG: logPath };

  const review = runCompanion(['review', '--model', 'grok'], env);
  assert.equal(review.status, 0, review.stderr || review.stdout);
  assert.match(review.stdout, /Fake Cursor response/);

  const rescue = runCompanion(['rescue', 'fix', 'the', 'thing', '--model', 'composer'], env);
  assert.equal(rescue.status, 0, rescue.stderr || rescue.stdout);
  assert.match(rescue.stdout, /Succeeded: yes/);
});

test('a failed Cursor run exits 2 and reports Succeeded: no', () => {
  const binDir = mkdtempSync(join(tmpdir(), 'cursor-plugin-bin-'));
  const fake = installFake(binDir);
  const env = { CURSOR_PLUGIN_CURSOR_COMMAND: fake, FAKE_CURSOR_BEHAVIOR: 'fail' };

  const rescue = runCompanion(['rescue', 'break', 'on', 'purpose'], env);
  assert.equal(rescue.status, 2, rescue.stderr || rescue.stdout);
  assert.match(rescue.stdout, /Succeeded: no/);
});

test('task text after -- may contain flag-like tokens', () => {
  const binDir = mkdtempSync(join(tmpdir(), 'cursor-plugin-bin-'));
  const fake = installFake(binDir);
  const env = { CURSOR_PLUGIN_CURSOR_COMMAND: fake };

  const rescue = runCompanion(['rescue', '--', 'explain', 'the', '--force', 'flag'], env);
  assert.equal(rescue.status, 0, rescue.stderr || rescue.stdout);
  assert.match(rescue.stdout, /Succeeded: yes/);
});
