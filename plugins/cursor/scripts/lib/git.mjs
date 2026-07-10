import { run } from './process.mjs';

export function git(args, options = {}) {
  return run('git', args, options);
}

export function detectRepository(cwd = process.cwd()) {
  const root = git(['rev-parse', '--show-toplevel'], { cwd });
  if (!root.ok) {
    return {
      ok: false,
      cwd,
      error: (root.stderr || root.stdout || 'Not a Git repository').trim()
    };
  }

  const repository = root.stdout.trim();
  const branch = git(['branch', '--show-current'], { cwd: repository });
  const head = git(['rev-parse', '--short', 'HEAD'], { cwd: repository });

  return {
    ok: true,
    root: repository,
    branch: branch.stdout.trim() || '(detached)',
    head: head.ok ? head.stdout.trim() : '(unborn)'
  };
}

export function resolveReviewBase(repoRoot, base = 'main') {
  const verified = git(['rev-parse', '--verify', `${base}^{commit}`], { cwd: repoRoot });
  if (!verified.ok) {
    return {
      ok: false,
      base,
      error: (verified.stderr || verified.stdout || `Unknown Git ref: ${base}`).trim()
    };
  }

  const mergeBase = git(['merge-base', base, 'HEAD'], { cwd: repoRoot });
  return {
    ok: true,
    base,
    commit: verified.stdout.trim(),
    mergeBase: mergeBase.ok ? mergeBase.stdout.trim() : null
  };
}
