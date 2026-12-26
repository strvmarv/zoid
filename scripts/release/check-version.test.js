// Tests for check-version.js (the version files agree with the release).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { main } from './check-version.js';

function fixture({ toml = '1.2.0', manifest = '1.2.0', lock = { zoid: '1.2.0', 'zoid-new': '1.2.0', serde: '1.0.0' } } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'check-version-'));
  fs.writeFileSync(path.join(dir, 'Cargo.toml'), `[workspace]\nmembers = []\n\n[workspace.package]\nedition = "2021"\nversion = "${toml}"\n\n[workspace.dependencies]\nserde = { version = "1" }\n`);
  fs.writeFileSync(path.join(dir, '.release-please-manifest.json'), JSON.stringify({ '.': manifest }));
  fs.writeFileSync(path.join(dir, 'Cargo.lock'), Object.entries(lock).map(([n, v]) => `[[package]]\nname = "${n}"\nversion = "${v}"\n`).join('\n'));
  return dir;
}
const run = (dir, expect = '1.2.0') => main(['--root', dir, '--expect', expect]);

test('matching files pass, third-party crates are ignored', () => {
  assert.equal(run(fixture()).code, 0);
});

test('a stale file fails and is named', () => {
  for (const [over, name] of [
    [{ toml: '1.1.4' }, 'Cargo.toml'],
    [{ manifest: '1.1.4' }, '.release-please-manifest.json'],
    [{ lock: { zoid: '1.2.0', 'zoid-new': '1.1.4' } }, 'zoid-new'],
    [{ lock: { serde: '1.0.0' } }, 'Cargo.lock'],
  ]) {
    const r = run(fixture(over));
    assert.equal(r.code, 1, name);
    assert.ok(r.out.includes(name), `${name}: ${r.out}`);
  }
});

test('bad usage and bad versions exit 2 and 1', () => {
  assert.equal(main([]).code, 2);
  assert.equal(run(fixture(), 'nope').code, 1);
});
