import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderRepositoryContext } from './context.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const promptRoot = join(__dirname, '..', '..', 'prompts');

const PROMPT_BY_MODE = {
  review: 'review.md',
  'adversarial-review': 'adversarial.md',
  rescue: 'implementation.md',
  'rescue-readonly': 'proposal.md'
};

export function buildPrompt(mode, context, options = {}) {
  const promptKey = mode === 'rescue' && options.write === false ? 'rescue-readonly' : mode;
  const promptFile = PROMPT_BY_MODE[promptKey];
  if (!promptFile) throw new Error(`No prompt template for mode: ${mode}`);

  const template = readFileSync(join(promptRoot, promptFile), 'utf8').trim();
  const testing = readFileSync(join(promptRoot, 'testing.md'), 'utf8').trim();
  const task = options.task || defaultTask(mode, options.write !== false);

  return [
    template,
    '',
    testing,
    '',
    '# User Task',
    task,
    '',
    '# Repository Context',
    renderRepositoryContext(context),
    '',
    '# Inspection Instructions',
    inspectionInstructions(mode, context, options)
  ].join('\n');
}

function defaultTask(mode, write) {
  if (mode === 'review') return 'Review the current repository changes.';
  if (mode === 'adversarial-review') return 'Challenge the current implementation and repository changes.';
  return write ? 'Investigate and implement the fix.' : 'Investigate and propose the next implementation steps.';
}

function inspectionInstructions(mode, context, options) {
  const lines = [
    'Inspect the repository directly using Cursor Agent tools; the diff is intentionally not embedded in this prompt.',
    'Preserve unrelated user changes and obey repository-local instructions.'
  ];

  if (mode === 'review' || mode === 'adversarial-review') {
    const base = context.reviewBase;
    lines.push('Review both staged/unstaged changes and committed branch changes.');
    if (base?.ok && base.mergeBase) {
      lines.push(`Use merge-base commit ${base.mergeBase} when comparing the current branch to ${base.base}.`);
    } else if (base && !base.ok) {
      lines.push(`The requested base ref ${base.base} was not found; review staged and unstaged changes only and report that limitation.`);
    }
    lines.push('Do not edit files.');
  } else if (options.write === false) {
    lines.push('This run is proposal-only. Do not edit files.');
  } else {
    lines.push('Write access is enabled. Apply the smallest safe fix and run relevant verification.');
  }

  return lines.map((line) => `- ${line}`).join('\n');
}
