// Checks that the version files carry the release version. Zero dependencies, ESM.
//
//   node scripts/release/check-version.js --expect X.Y.Z [--root <dir>]
//
// Reads `[workspace.package] version` of Cargo.toml, the release-please manifest and every `zoid*`
// package of Cargo.lock. Exit codes: 0 all equal, 1 one differs or cannot be read, 2 a usage error.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { isValidVersion } from './version.js';

const USAGE = 'usage: node scripts/release/check-version.js --expect <version> [--root <dir>]';

/** The `version` of the `[workspace.package]` table, or null. */
export function workspaceVersion(toml) {
  const table = toml.split(/^\[/m).find((t) => t.startsWith('workspace.package]'));
  return table ? (/^version\s*=\s*"([^"]*)"/m.exec(table)?.[1] ?? null) : null;
}

/** `[name, version]` of every `zoid*` package in a Cargo.lock. */
function lockedCrates(lock) {
  return [...lock.matchAll(/^\[\[package\]\]\r?\nname = "(zoid[^"]*)"\r?\nversion = "([^"]*)"/gm)].map((m) => [m[1], m[2]]);
}

const fail = (text) => ({ code: 1, out: `::error::${text}\n`, err: '' });

/** Returns {code, out, err}; it prints nothing itself. */
export function main(argv) {
  const args = { '--root': '.', '--expect': undefined };
  for (let i = 0; i < argv.length; i += 2) {
    if (!(argv[i] in args) || argv[i + 1] === undefined) return { code: 2, out: '', err: `${USAGE}\n` };
    args[argv[i]] = argv[i + 1];
  }
  const expect = args['--expect'];
  if (expect === undefined) return { code: 2, out: '', err: `${USAGE}\n` };
  if (!isValidVersion(expect)) return fail('The expected version is not a valid release version.');

  let found;
  try {
    const read = (file) => fs.readFileSync(path.join(args['--root'], file), 'utf8');
    const crates = lockedCrates(read('Cargo.lock'));
    if (crates.length === 0) return fail('Cargo.lock holds no zoid package.');
    found = [
      ['Cargo.toml', workspaceVersion(read('Cargo.toml'))],
      ['.release-please-manifest.json', JSON.parse(read('.release-please-manifest.json'))?.['.']],
      ...crates.map(([name, version]) => [`Cargo.lock ${name}`, version]),
    ];
  } catch {
    return fail('A version file cannot be read.');
  }
  const wrong = found.filter(([, version]) => version !== expect).map(([name]) => name);
  if (wrong.length > 0) return fail(`Not at version ${expect}: ${wrong.join(', ')}`);
  return { code: 0, out: `version files are at ${expect}\n`, err: '' };
}

// Run as a command, not when imported; a symlinked checkout still runs.
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const r = main(process.argv.slice(2));
  process.stdout.write(r.out);
  process.stderr.write(r.err);
  process.exitCode = r.code;
}
