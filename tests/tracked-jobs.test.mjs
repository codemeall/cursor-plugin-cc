import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createJob, readJob, updateJob } from '../plugins/cursor/scripts/lib/jobs.mjs';
import { formatElapsed, reconcileRunningJob } from '../plugins/cursor/scripts/lib/tracked-jobs.mjs';

test('formatElapsed renders missing, seconds, and minutes', () => {
  assert.equal(formatElapsed(null, null), 'not started');
  assert.equal(formatElapsed('2026-01-01T00:00:00Z', '2026-01-01T00:00:05Z'), '5s');
  assert.equal(formatElapsed('2026-01-01T00:00:00Z', '2026-01-01T00:02:05Z'), '2m 5s');
});

test('reconcileRunningJob marks a dead worker failed', async () => {
  const jobsDir = mkdtempSync(join(tmpdir(), 'cursor-plugin-jobs-'));
  const previous = process.env.CURSOR_PLUGIN_JOBS_DIR;
  process.env.CURSOR_PLUGIN_JOBS_DIR = jobsDir;
  try {
    const job = await createJob({ mode: 'review', repo: { root: '/repo' }, prompt: 'x', task: 'x' });
    await updateJob(job.id, { status: 'running', pid: 99999999, startedAt: new Date().toISOString() });
    const reconciled = await reconcileRunningJob(await readJob(job.id));
    assert.equal(reconciled.status, 'failed');
    assert.match(reconciled.progress, /worker process exited/);
  } finally {
    if (previous === undefined) delete process.env.CURSOR_PLUGIN_JOBS_DIR;
    else process.env.CURSOR_PLUGIN_JOBS_DIR = previous;
  }
});
