// Pins the properties of the release workflows that keep the admin token and the tag safe.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (name) => fs.readFileSync(new URL(`../../.github/workflows/${name}.yml`, import.meta.url), 'utf8');
const RELEASE = ['release-please', 'release-tag'];
const ACTION = 'googleapis/release-please-action@5c625bfb5d1ff62eadeeb3772007f7f66fdcf071';

/** The jobs of a workflow as [name, text]. */
const jobs = (yml) => yml.split(/^jobs:\n/m)[1].split(/^(?= {2}[\w-]+:\n)/m).map((t) => [t.trim().split(':')[0], t]);

/** The text of every `run:` value, block or one-line. */
function runs(yml) {
  const lines = yml.split('\n');
  return lines.flatMap((line, i) => {
    const m = /^(\s*(?:- )?)run: (.*)$/.exec(line);
    if (!m) return [];
    if (m[2] !== '|') return [m[2]];
    const block = [];
    for (let j = i + 1; j < lines.length && (lines[j] === '' || lines[j].search(/\S/) > m[1].length); j += 1) block.push(lines[j]);
    return [block.join('\n')];
  });
}

test('no release workflow runs on a pull request', () => {
  for (const name of RELEASE) assert.doesNotMatch(read(name), /^\s*pull_request(_target)?:/m, name);
});

test('the admin token is only used by jobs in the release environment', () => {
  for (const name of RELEASE) {
    const users = jobs(read(name)).filter(([, t]) => t.includes('secrets.RELEASE_PLEASE_TOKEN'));
    assert.ok(users.length > 0, name);
    for (const [job, t] of users) assert.match(t, /^ {4}environment: release$/m, `${name} ${job}`);
  }
});

test('the admin token reaches steps only as GH_TOKEN or token:', () => {
  for (const name of RELEASE) {
    for (const line of read(name).split('\n').filter((l) => l.includes('secrets.'))) {
      assert.match(line, /^\s+(GH_TOKEN|token): \$\{\{ secrets\.RELEASE_PLEASE_TOKEN \}\}$/, `${name}: ${line}`);
    }
  }
});

test('no expression is interpolated into a shell command', () => {
  for (const name of [...RELEASE, 'pr-title', 'commit-title']) {
    for (const run of runs(read(name))) assert.ok(!run.includes('${{'), `${name}: ${run}`);
  }
});

test('the release-please action is pinned to a commit', () => {
  assert.ok(read('release-please').includes(`uses: ${ACTION}`));
});

test('the tag workflow wakes on CI and Release, which exist under those names', () => {
  assert.match(read('release-tag'), /workflows: \["CI", "Release"\]/);
  assert.match(read('ci'), /^name: CI$/m);
  assert.match(read('release'), /^name: Release$/m);
});

test('every script a workflow runs exists', () => {
  for (const name of [...RELEASE, 'pr-title', 'commit-title']) {
    for (const [, script] of read(name).matchAll(/node (scripts\/[\w./-]+\.js)/g)) {
      assert.ok(fs.existsSync(new URL(`../../${script}`, import.meta.url)), `${name}: ${script}`);
    }
  }
});

test('the title checks are read-only, hold no secret, cannot be skipped and use the default checkout', () => {
  for (const name of ['pr-title', 'commit-title']) {
    const yml = read(name);
    assert.match(yml, /^permissions:\n {2}contents: read\n\n/m, name);
    assert.doesNotMatch(yml, /secrets\./, name);
    assert.doesNotMatch(yml, /^ +(if|continue-on-error|permissions):/m, name);
    assert.match(yml, /uses: actions\/checkout@v\d+\n\n/, name);
  }
});
