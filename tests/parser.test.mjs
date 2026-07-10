import test from 'node:test';
import assert from 'node:assert/strict';
import { extractPatch, parseCursorResult } from '../plugins/cursor/scripts/lib/parser.mjs';

test('parseCursorResult extracts canonical output and session metadata', () => {
  const parsed = parseCursorResult(JSON.stringify({
    type: 'result', subtype: 'success', is_error: false, result: 'done',
    session_id: 'abc', request_id: 'req', duration_ms: 123
  }));
  assert.equal(parsed.ok, true);
  assert.equal(parsed.result, 'done');
  assert.equal(parsed.sessionId, 'abc');
  assert.equal(parsed.requestId, 'req');
  assert.equal(parsed.durationMs, 123);
});

test('parseCursorResult handles malformed and empty output', () => {
  assert.match(parseCursorResult('not json').parseError, /Invalid Cursor Agent JSON/);
  assert.match(parseCursorResult('', 'failed').parseError, /failed/);
});

test('extractPatch finds fenced diffs', () => {
  const output = '```diff\ndiff --git a/a b/a\n--- a/a\n+++ b/a\n@@ -1 +1 @@\n-a\n+b\n```';
  assert.match(extractPatch(output), /diff --git/);
  assert.equal(extractPatch('no patch'), '');
});
