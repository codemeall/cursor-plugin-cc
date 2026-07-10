#!/usr/bin/env node
import { appendFileSync } from 'node:fs';

const args = process.argv.slice(2);
const logPath = process.env.FAKE_CURSOR_LOG;
if (logPath) appendFileSync(logPath, `${JSON.stringify(args)}\n`, 'utf8');

if (args.includes('--help') || args.includes('-h')) {
  process.stdout.write([
    'Usage: agent [options] [prompt...]',
    'Start the Cursor Agent',
    '--output-format <format>',
    '--model <model>',
    '--workspace <path-or-name>',
    '--mode <mode>',
    '--trust',
    '--sandbox <mode>'
  ].join('\n'));
  process.exit(0);
}

if (args.includes('--version') || args.includes('-v')) {
  process.stdout.write('2026.07.08-fake\n');
  process.exit(0);
}

if (args[0] === 'status') {
  if (process.env.FAKE_CURSOR_AUTH === 'fail') {
    process.stderr.write('Not logged in\n');
    process.exit(1);
  }
  process.stdout.write(JSON.stringify({ authenticated: true, account: 'fake' }) + '\n');
  process.exit(0);
}

if (args.includes('--list-models')) {
  if (process.env.FAKE_CURSOR_MODELS === 'fail') {
    process.stderr.write('Unable to list models\n');
    process.exit(1);
  }
  process.stdout.write([
    'Available models',
    '',
    'auto - Auto (default)',
    'grok-4.5-xhigh - Cursor Grok 4.5',
    'grok-4.5-fast-xhigh - Cursor Grok 4.5 Fast',
    'composer-2.5 - Composer 2.5',
    'composer-2.5-fast - Composer 2.5 Fast',
    'other-model - Other Model',
    '',
    'Tip: use --model <id>'
  ].join('\n'));
  process.exit(0);
}

const behavior = process.env.FAKE_CURSOR_BEHAVIOR || 'ok';
if (behavior === 'slow') await new Promise((resolve) => setTimeout(resolve, 30_000));
if (behavior === 'fail') {
  process.stderr.write('fake cursor failed\n');
  process.exit(1);
}
if (behavior === 'invalid-json') {
  process.stdout.write('not-json\n');
  process.exit(0);
}

const prompt = args.at(-1) || '';
const resumeIndex = args.indexOf('--resume');
const sessionId = resumeIndex >= 0
  ? args[resumeIndex + 1]
  : (process.env.FAKE_CURSOR_SESSION || '11111111-2222-4333-8444-555555555555');

process.stdout.write(JSON.stringify({
  type: 'result',
  subtype: 'success',
  is_error: false,
  duration_ms: 42,
  duration_api_ms: 40,
  result: [
    '# Fake Cursor response',
    '',
    `Prompt length: ${prompt.length}`,
    '',
    '```diff',
    'diff --git a/example.txt b/example.txt',
    '--- a/example.txt',
    '+++ b/example.txt',
    '@@ -1 +1 @@',
    '-old',
    '+new',
    '```'
  ].join('\n'),
  session_id: sessionId,
  request_id: 'fake-request-id'
}) + '\n');
