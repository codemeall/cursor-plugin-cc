import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assertCommandShape,
  parseArgs,
  tokenizeArguments
} from '../plugins/cursor/scripts/lib/args.mjs';

test('parseArgs handles rescue flags and task text', () => {
  const parsed = parseArgs([
    'rescue', 'fix', 'failing', 'tests', '--background', '--wait', '--model', 'grok'
  ]);
  assert.equal(parsed.command, 'rescue');
  assert.equal(parsed.task, 'fix failing tests');
  assert.deepEqual(parsed.flags, { background: true, wait: true, model: 'grok' });
});

test('parseArgs accepts adversarial focus and readonly rescue', () => {
  assert.equal(
    parseArgs(['adversarial-review', '--base', 'develop', 'challenge', 'caching']).task,
    'challenge caching'
  );
  assert.equal(parseArgs(['rescue', '--readonly', 'diagnose']).flags.readonly, true);
});

test('parseArgs rejects missing values, unknown flags, and resume/fresh together', () => {
  assert.throws(() => parseArgs(['review', '--base']), /requires a value/);
  assert.throws(() => parseArgs(['review', '--surprise']), /Unknown flag/);
  assert.throws(() => parseArgs(['rescue', 'x', '--resume', '--fresh']), /mutually exclusive/);
});

test('parseArgs treats everything after -- as task text', () => {
  const parsed = parseArgs(['rescue', '--readonly', '--', 'explain', 'the', '--force', 'flag']);
  assert.equal(parsed.task, 'explain the --force flag');
  assert.deepEqual(parsed.flags, { readonly: true });

  const flagsOnlyAfter = parseArgs(['rescue', '--', '--model', 'grok']);
  assert.equal(flagsOnlyAfter.task, '--model grok');
  assert.deepEqual(flagsOnlyAfter.flags, {});
});

test('unknown flag error suggests the -- separator', () => {
  assert.throws(() => parseArgs(['rescue', 'fix', '--verbose']), /-- separator/);
});

test('tokenizeArguments preserves quotes and rejects unclosed quotes', () => {
  assert.deepEqual(
    tokenizeArguments('fix "failing login" --model composer-fast'),
    ['fix', 'failing login', '--model', 'composer-fast']
  );
  assert.throws(() => tokenizeArguments('fix "unterminated'), /Unclosed/);
});

test('parseArgs exposes --stdin-args as stdinArgs and command shape allows it everywhere', () => {
  const parsed = parseArgs(['review', '--stdin-args']);
  assert.equal(parsed.flags.stdinArgs, true);
  assert.doesNotThrow(() => assertCommandShape(parsed));
  assert.doesNotThrow(() => assertCommandShape(parseArgs(['rescue', 'fix', '--stdin-args'])));
});

test('command shape validation rejects flags and arguments outside their public command', () => {
  assert.throws(
    () => assertCommandShape(parseArgs(['review', '--resume'])),
    /review does not support --resume/
  );
  assert.throws(
    () => assertCommandShape(parseArgs(['rescue', 'fix', '--base', 'main'])),
    /rescue does not support --base/
  );
  assert.throws(
    () => assertCommandShape(parseArgs(['review', 'custom focus'])),
    /does not accept positional arguments/
  );
  assert.throws(
    () => assertCommandShape(parseArgs(['result', 'one', 'two'])),
    /exactly one job id/
  );
  assert.doesNotThrow(
    () => assertCommandShape(parseArgs(['adversarial-review', '--model', 'grok', 'focus text']))
  );
});
