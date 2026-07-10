import { detectRepository, resolveReviewBase } from './git.mjs';

export function gatherRepositoryContext(options = {}) {
  const repo = detectRepository(options.cwd);
  if (!repo.ok) return { repo, reviewBase: null };

  return {
    repo,
    reviewBase: options.base ? resolveReviewBase(repo.root, options.base) : null
  };
}

export function renderRepositoryContext(context) {
  if (!context.repo.ok) {
    return `Repository: unavailable\nError: ${context.repo.error}`;
  }

  const lines = [
    `Repository root: ${context.repo.root}`,
    `Branch: ${context.repo.branch}`,
    `HEAD: ${context.repo.head}`
  ];

  if (context.reviewBase) {
    lines.push(`Requested base ref: ${context.reviewBase.base}`);
    if (context.reviewBase.ok) {
      lines.push(`Resolved base commit: ${context.reviewBase.commit}`);
      lines.push(`Merge base: ${context.reviewBase.mergeBase || '(unavailable)'}`);
    } else {
      lines.push(`Base ref warning: ${context.reviewBase.error}`);
    }
  }

  return lines.join('\n');
}
