import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdtempSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  assertJobId,
  createJob,
  latestRescueSession,
  listJobs,
  readJob,
  readJobOutput,
  startJob,
  updateJob
} from '../plugins/cursor/scripts/lib/jobs.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const COMPANION = join(__dirname, '..', 'plugins', 'cursor', 'scripts', 'cursor-companion.mjs');
const FAKE_SRC = join(__dirname, 'fixtures', 'fake-cursor-agent.mjs');

function installFake(binDir) {
  const dest = join(binDir, 'cursor-agent');
  writeFileSync(dest, `#!/usr/bin/env sh\nexec node "${FAKE_SRC}" "$@"\n`, 'utf8');
  chmodSync(dest, 0o755);
  return dest;
}

test('jobs persist flags and select the latest same-repository rescue session', async () => {
  const jobsDir = mkdtempSync(join(tmpdir(), 'cursor-plugin-jobs-'));
  const previous = process.env.CURSOR_PLUGIN_JOBS_DIR;
  process.env.CURSOR_PLUGIN_JOBS_DIR = jobsDir;
  try {
    const first = await createJob({
      mode: 'rescue', repo: { root: '/repo' }, prompt: 'fix', task: 'fix',
      flags: { model: 'grok', resolvedModel: 'grok-4.5-xhigh' }
    });
    await updateJob(first.id, {
      status: 'completed', sessionId: 'session-old', finishedAt: '2026-01-01T00:00:00.000Z'
    });
    const second = await createJob({
      mode: 'rescue', repo: { root: '/repo' }, prompt: 'fix again', task: 'fix again',
      flags: { resume: true, resumeSessionId: 'session-old', resolvedModel: 'auto' }
    });
    await updateJob(second.id, {
      status: 'completed', sessionId: 'session-new', finishedAt: '2026-02-01T00:00:00.000Z'
    });
    const other = await createJob({
      mode: 'rescue', repo: { root: '/other' }, prompt: 'x', task: 'x', flags: {}
    });
    await updateJob(other.id, {
      status: 'completed', sessionId: 'session-other', finishedAt: '2026-03-01T00:00:00.000Z'
    });

    assert.equal((await latestRescueSession('/repo')).sessionId, 'session-new');
    assert.equal((await readJob(second.id)).flags.resumeSessionId, 'session-old');
    assert.equal((await listJobs()).length, 3);
  } finally {
    if (previous === undefined) delete process.env.CURSOR_PLUGIN_JOBS_DIR;
    else process.env.CURSOR_PLUGIN_JOBS_DIR = previous;
  }
});

test('background execute-job completes and persists structured metadata', async () => {
  const jobsDir = mkdtempSync(join(tmpdir(), 'cursor-plugin-jobs-'));
  const binDir = mkdtempSync(join(tmpdir(), 'cursor-plugin-bin-'));
  const fake = installFake(binDir);
  const previousJobs = process.env.CURSOR_PLUGIN_JOBS_DIR;
  const previousCli = process.env.CURSOR_PLUGIN_CURSOR_COMMAND;
  process.env.CURSOR_PLUGIN_JOBS_DIR = jobsDir;
  process.env.CURSOR_PLUGIN_CURSOR_COMMAND = fake;

  try {
    const job = await createJob({
      mode: 'rescue', repo: { root: process.cwd() }, prompt: 'fix it', task: 'fix it',
      flags: { model: 'composer', resolvedModel: 'composer-2.5' }
    });
    const started = await startJob(job, COMPANION);
    assert.equal(started.status, 'running');
    let finalJob = started;
    const deadline = Date.now() + 15_000;
    while (Date.now() < deadline) {
      finalJob = await readJob(job.id);
      if (['completed', 'failed', 'cancelled'].includes(finalJob.status)) break;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert.equal(finalJob.status, 'completed');
    assert.equal(finalJob.sessionId, '11111111-2222-4333-8444-555555555555');
    assert.equal(finalJob.requestId, 'fake-request-id');
    assert.equal(finalJob.durationMs, 42);
    assert.equal(finalJob.resolvedModel, 'composer-2.5');
    assert.match(await readJobOutput(job.id), /Fake Cursor response/);
  } finally {
    if (previousJobs === undefined) delete process.env.CURSOR_PLUGIN_JOBS_DIR;
    else process.env.CURSOR_PLUGIN_JOBS_DIR = previousJobs;
    if (previousCli === undefined) delete process.env.CURSOR_PLUGIN_CURSOR_COMMAND;
    else process.env.CURSOR_PLUGIN_CURSOR_COMMAND = previousCli;
  }
});

test('job IDs reject traversal and unrelated strings', () => {
  assert.throws(() => assertJobId('../etc'), /Invalid job id/);
  assert.throws(() => assertJobId('not-a-job'), /Invalid job id/);
  assert.equal(assertJobId('cursor-20260101120000-abc123'), 'cursor-20260101120000-abc123');
});

test('companion cancel marks a running job cancelled without allowing completion overwrite', async () => {
  const jobsDir = mkdtempSync(join(tmpdir(), 'cursor-plugin-jobs-'));
  const previous = process.env.CURSOR_PLUGIN_JOBS_DIR;
  process.env.CURSOR_PLUGIN_JOBS_DIR = jobsDir;
  try {
    const job = await createJob({
      mode: 'rescue', repo: { root: '/repo' }, prompt: 'slow fix', task: 'slow fix', flags: {}
    });
    await updateJob(job.id, {
      status: 'running', pid: 99999999, startedAt: new Date().toISOString()
    });
    const cancelled = spawnSync(process.execPath, [COMPANION, 'cancel', job.id], {
      encoding: 'utf8',
      env: { ...process.env, CURSOR_PLUGIN_JOBS_DIR: jobsDir }
    });
    assert.equal(cancelled.status, 0, cancelled.stderr || cancelled.stdout);
    assert.match(cancelled.stdout, /Cancelled Cursor job/);
    assert.equal((await readJob(job.id)).status, 'cancelled');
    await updateJob(job.id, { status: 'completed', progress: 'late completion' });
    assert.equal((await readJob(job.id)).status, 'cancelled');
  } finally {
    if (previous === undefined) delete process.env.CURSOR_PLUGIN_JOBS_DIR;
    else process.env.CURSOR_PLUGIN_JOBS_DIR = previous;
  }
});
