import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

test('marketplace and plugin manifests agree on identity and version', () => {
  const marketplace = JSON.parse(readFileSync(join(root, '.claude-plugin', 'marketplace.json'), 'utf8'));
  const plugin = JSON.parse(readFileSync(join(root, 'plugins', 'cursor', '.claude-plugin', 'plugin.json'), 'utf8'));
  const compatibility = JSON.parse(readFileSync(join(root, 'plugin.json'), 'utf8'));
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  assert.equal(marketplace.name, 'cursor-plugin-cc');
  assert.equal(marketplace.plugins[0].name, 'cursor');
  assert.equal(marketplace.plugins[0].source, './plugins/cursor');
  assert.equal(plugin.name, 'cursor');
  assert.match(plugin.version, /^\d+\.\d+\.\d+$/);
  assert.equal(marketplace.plugins[0].version, plugin.version);
  assert.equal(compatibility.version, plugin.version);
  assert.equal(pkg.version, plugin.version);
  const changelog = readFileSync(join(root, 'CHANGELOG.md'), 'utf8');
  assert.equal(changelog.match(/^## (\d+\.\d+\.\d+)/m)?.[1], plugin.version);
  assert.match(plugin.repository, /codemeall\/cursor-plugin-cc/);
});

test('all public commands have safe frontmatter and companion wrapper is executable', () => {
  const commands = [
    'setup', 'models', 'review', 'adversarial-review', 'rescue', 'status', 'result', 'cancel'
  ];
  for (const command of commands) {
    const content = readFileSync(join(root, 'plugins', 'cursor', 'commands', `${command}.md`), 'utf8');
    assert.match(content, /^---\n/);
    assert.match(content, /disable-model-invocation: true/);
    assert.doesNotMatch(content, /\[TODO:/);
  }
  const mode = statSync(join(root, 'plugins', 'cursor', 'bin', 'cursor-companion')).mode;
  assert.notEqual(mode & 0o111, 0);
});
