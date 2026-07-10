import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { detectRepository, git, resolveReviewBase } from '../plugins/cursor/scripts/lib/git.mjs';

test('detectRepository supports unborn repositories', () => {
  const repo = mkdtempSync(join(tmpdir(), 'cursor-plugin-git-'));
  assert.equal(git(['init', '--initial-branch=main'], { cwd: repo }).ok, true);
  const detected = detectRepository(repo);
  assert.equal(detected.ok, true);
  assert.equal(detected.branch, 'main');
  assert.equal(detected.head, '(unborn)');
  assert.equal(resolveReviewBase(repo, 'main').ok, false);
});
