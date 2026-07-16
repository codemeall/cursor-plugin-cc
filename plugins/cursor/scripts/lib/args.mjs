const VALUE_FLAGS = new Set(['--base', '--job', '--model']);
const BOOLEAN_FLAGS = new Set([
  '--background',
  '--wait',
  '--resume',
  '--fresh',
  '--readonly',
  '--help',
  '--stdin-args'
]);

const flagKey = (token) =>
  token.slice(2).replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());

export function parseArgs(argv) {
  const [command, ...rest] = argv;
  const flags = {};
  const positionals = [];

  for (let index = 0; index < rest.length; index += 1) {
    const token = rest[index];

    if (token === '--') {
      // End of flags: everything after a literal `--` is task text.
      positionals.push(...rest.slice(index + 1));
      break;
    }

    if (VALUE_FLAGS.has(token)) {
      const value = rest[index + 1];
      if (!value || value.startsWith('--')) throw new Error(`${token} requires a value`);
      flags[flagKey(token)] = value;
      index += 1;
      continue;
    }

    if (BOOLEAN_FLAGS.has(token)) {
      flags[flagKey(token)] = true;
      continue;
    }

    if (token.startsWith('--')) {
      throw new Error(
        `Unknown flag: ${token}. If this token is part of the task text, put it after a literal -- separator.`
      );
    }
    positionals.push(token);
  }

  if (flags.resume && flags.fresh) {
    throw new Error('--resume and --fresh are mutually exclusive');
  }

  return {
    command,
    flags,
    positionals,
    task: positionals.join(' ').trim()
  };
}

export function assertCommandShape(parsed) {
  const allowedFlags = {
    setup: [],
    models: [],
    review: ['base', 'background', 'wait', 'model'],
    'adversarial-review': ['base', 'background', 'wait', 'model'],
    rescue: ['background', 'wait', 'resume', 'fresh', 'readonly', 'model'],
    status: [],
    result: [],
    cancel: [],
    'execute-job': ['job']
  };
  const allowed = allowedFlags[parsed.command];
  if (!allowed) return;

  const invalid = Object.keys(parsed.flags)
    .filter((flag) => !['help', 'stdinArgs'].includes(flag))
    .find((flag) => !allowed.includes(flag));
  if (invalid) throw new Error(`${parsed.command} does not support --${invalid}`);

  const count = parsed.positionals.length;
  if (['setup', 'models', 'review', 'status', 'execute-job'].includes(parsed.command) && count > 0) {
    throw new Error(`${parsed.command} does not accept positional arguments`);
  }
  if (['result', 'cancel'].includes(parsed.command) && count !== 1) {
    throw new Error(`${parsed.command} requires exactly one job id`);
  }
}

export function tokenizeArguments(input) {
  const tokens = [];
  let current = '';
  let quote = null;
  let escaping = false;

  for (const char of input.trim()) {
    if (escaping) {
      current += char;
      escaping = false;
      continue;
    }
    if (char === '\\') {
      escaping = true;
      continue;
    }
    if (quote) {
      if (char === quote) quote = null;
      else current += char;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if (/\s/.test(char)) {
      if (current) {
        tokens.push(current);
        current = '';
      }
      continue;
    }
    current += char;
  }

  if (escaping) current += '\\';
  if (quote) throw new Error(`Unclosed ${quote} quote in arguments`);
  if (current) tokens.push(current);
  return tokens;
}

export function usage() {
  return [
    'Usage:',
    '  cursor-companion.mjs setup',
    '  cursor-companion.mjs models',
    '  cursor-companion.mjs review [--base main] [--background] [--wait] [--model <id|alias>]',
    '  cursor-companion.mjs adversarial-review [--base main] [--background] [--wait] [--model <id|alias>] [focus text]',
    '  cursor-companion.mjs rescue <task> [--background] [--resume] [--fresh] [--wait] [--readonly] [--model <id|alias>]',
    '  cursor-companion.mjs status',
    '  cursor-companion.mjs result <job-id>',
    '  cursor-companion.mjs cancel <job-id>',
    '',
    'A literal -- ends flag parsing; everything after it is task text.',
    'Exit codes: 0 success, 1 usage/internal error, 2 the Cursor run failed, was unavailable, or timed out.'
  ].join('\n');
}
