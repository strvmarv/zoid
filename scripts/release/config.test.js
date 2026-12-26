// Tests for release-please-config.json and .release-please-manifest.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { workspaceVersion } from './check-version.js';

const read = (rel) => fs.readFileSync(new URL(`../../${rel}`, import.meta.url), 'utf8');
const config = JSON.parse(read('release-please-config.json'));
const pkg = config.packages['.'];

test('release-please only opens pull requests, tagged vX.Y.Z', () => {
  assert.equal(pkg['release-type'], 'simple');
  assert.equal(config['skip-github-release'], true);
  assert.equal(config['include-v-in-tag'], true);
  assert.equal(config['include-component-in-tag'], false);
  assert.equal(config['pull-request-title-pattern'], 'chore: release ${version}');
  assert.equal(config['bootstrap-sha'], '52448cccb94690ec4a66f9d13a40a05e13d367dd');
});

test('the changelog sections are the ones total-recall uses', () => {
  const shown = { feat: 'Added', refactor: 'Changed', perf: 'Changed', revert: 'Changed', fix: 'Fixed' };
  const hidden = ['docs', 'test', 'build', 'ci', 'chore', 'style'];
  const sections = config['changelog-sections'];
  assert.deepEqual(Object.fromEntries(sections.filter((s) => !s.hidden).map((s) => [s.type, s.section])), shown);
  assert.deepEqual(sections.filter((s) => s.hidden).map((s) => s.type), hidden);
});

test('the version is written to Cargo.toml and Cargo.lock', () => {
  const files = Object.fromEntries(pkg['extra-files'].map((f) => [f.path, f]));
  assert.deepEqual(Object.keys(files).sort(), ['Cargo.lock', 'Cargo.toml']);
  assert.equal(files['Cargo.toml'].jsonpath, '$.workspace.package.version');
  assert.equal(files['Cargo.lock'].type, 'toml');
});

test('the manifest version is the workspace version', () => {
  assert.equal(JSON.parse(read('.release-please-manifest.json'))['.'], workspaceVersion(read('Cargo.toml')));
});
