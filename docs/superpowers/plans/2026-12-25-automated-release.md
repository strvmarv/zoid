# Automated Releases Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A releasable change merged to `main` ships a zoid release with no hand steps.

**Architecture:** release-please keeps an auto-merging release PR; a second workflow tags the merge commit after CI passes; the unchanged `dist` workflow builds and publishes from the tag. Port of total-recall's automation, slimmed.

**Tech Stack:** GitHub Actions, release-please (action v4), zero-dependency Node 20 (`node --test`), Rust/insta.

**Spec:** `docs/superpowers/specs/2026-12-25-automated-release-design.md`

**Source to port from:** `/Users/strvmarv/source/total-recall` (`.github/workflows/`, `scripts/`, `release-please-config.json`). Read-only.

## Global Constraints

- Do not edit `.github/workflows/release.yml`; `dist` generates it.
- Tags are `vX.Y.Z`; release PR title is `chore: release ${version}`.
- Secret `RELEASE_PLEASE_TOKEN`, environment `release` (deployments limited to `main`). It reaches steps only as `GH_TOKEN` or `token:`, never on a `pull_request` run.
- release-please action pinned: `googleapis/release-please-action@5c625bfb5d1ff62eadeeb3772007f7f66fdcf071`.
- Required check names: `test`, `windows-check`, `PR title`.
- Event fields, step outputs and versions reach shell steps through `env`, never `${{ }}` inside `run`.
- Commits have no `Co-Authored-By` trailer; author `strvmarv <strvmarv@gmail.com>`.
- Gates before each commit that touches Rust: `cargo nextest run --workspace --features zoid/local-embed --no-fail-fast`, `cargo clippy --workspace --all-targets --features zoid/local-embed -- -D warnings`, `cargo fmt --all -- --check`.

## Review Focus

- A version that grows (`1.9.0` to `1.10.0`): snapshots still pass with unchanged line width (Task 1).
- A new workspace crate: its `Cargo.lock` entry is bumped without editing the config (Task 2).
- The first generated `CHANGELOG.md` section: `dist` uses it as the release notes and keeps the older hand-written sections (Task 2).
- A release made by hand, merged before its tag exists: release-please is skipped, not run from `bootstrap-sha` (Task 4).
- A tagged build that fails: the PR stays `autorelease: pending`, later releases pause, and the docs say how to recover (Task 6).

---

### Task 1: Version-masked TUI snapshots

**Files:**
- Create: `crates/zoid-tui/tests/common/mod.rs`
- Modify: `crates/zoid-tui/tests/{shell,session,tasks}_snapshot.rs` (every `backend().to_string()` that feeds a snapshot), `crates/zoid-tui/tests/snapshots/*.snap`

**Interfaces:**
- Produces: `pub fn mask_version(screen: String, version: &str) -> String`. Replaces `v{version}` plus its trailing spaces with `vX.Y.Z` plus enough spaces to keep the line width.

- [ ] **Step 1: Write the failing tests** (in `shell_snapshot.rs`)

```rust
#[test]
fn mask_version_keeps_width() {
    assert_eq!(common::mask_version("v1.1.4   zoid".into(), "1.1.4"), "vX.Y.Z   zoid");
    assert_eq!(common::mask_version("v1.10.0  zoid".into(), "1.10.0"), "vX.Y.Z   zoid");
    assert_eq!(common::mask_version("v10.10.10 zoid".into(), "10.10.10"), "vX.Y.Z    zoid");
    assert_eq!(common::mask_version("no version".into(), "1.1.4"), "no version");
}
```

- [ ] **Step 2:** `cargo nextest run -p zoid-tui mask_version` fails to compile (no `common`).
- [ ] **Step 3:** Implement `mask_version` and apply it in the draw helpers with `env!("CARGO_PKG_VERSION")`.
- [ ] **Step 4:** `cargo insta test --accept -p zoid-tui`. `git diff --stat` shows 26 `.snap` files, and every changed line differs only `v1.1.4` → `vX.Y.Z`.
- [ ] **Step 5:** Prove a bump is harmless: set the workspace version to `1.10.0`, run `cargo nextest run -p zoid-tui`, expect PASS, then `git checkout Cargo.toml Cargo.lock`.
- [ ] **Step 6:** Run the gates, commit `test(tui): mask the version in snapshots`.

### Task 2: release-please config and version check

**Files:**
- Create: `release-please-config.json`, `.release-please-manifest.json`, `scripts/release/{package.json,version.js,check-version.js,config.test.js,check-version.test.js}`

**Interfaces:**
- Produces: `isValidVersion(v: string): boolean` (`version.js`, copied from total-recall `sync-version.js:22-29`); `node scripts/release/check-version.js --expect X.Y.Z` exits 0 when `[workspace.package] version`, the manifest and every `zoid*` entry of `Cargo.lock` equal it, 1 otherwise, 2 on usage error.
- `package.json` is exactly `{"type":"module"}`.

- [ ] **Step 1: Write the failing tests.** `config.test.js` asserts: `release-type` `simple`; `skip-github-release`, `include-v-in-tag` true; `include-component-in-tag` false; `bootstrap-sha` `52448ccc00…` (full SHA of `52448ccc`); `pull-request-title-pattern` `chore: release ${version}`; `changelog-sections` deep-equals total-recall's; `extra-files` covers `Cargo.toml` (`$.workspace.package.version`) and `Cargo.lock`; manifest equals the `Cargo.toml` version. `check-version.test.js`, on a temp fixture: match exits 0; a stale `zoid-new` lock entry exits 1; a third-party crate at another version exits 0.
- [ ] **Step 2:** `node --test scripts/release/*.test.js` fails.
- [ ] **Step 3:** Write the config, manifest (`{".":"1.1.4"}`) and scripts. Tests pass.
- [ ] **Step 4: Verify the lock jsonpath against release-please's real updater.** Install `release-please` with npm into the scratchpad (a download: needs the maintainer's OK). Run its `GenericToml` updater with version `9.9.9` on copies of `Cargo.toml` and `Cargo.lock`. Start with `$.package[?(@.name.startsWith('zoid'))].version`; try `@.name.value` if nothing matches. Expected: the diff changes exactly the workspace version and every `zoid*` package version, keeping comments. Then `cargo metadata --locked` on the copy succeeds. Put the working jsonpath in the config.
- [ ] **Step 5: Verify dist reads a generated heading.** Install `dist` 0.32.0 into the scratchpad (a download: same OK). On a throwaway copy, bump to `1.2.0`, prepend `## [1.2.0](https://github.com/strvmarv/zoid/compare/v1.1.4...v1.2.0) (2026-12-25)` with `### Fixed` and one bullet, run `dist plan --tag=v1.2.0 --output-format=json`. Expected: `announcement_github_body` contains the bullet. If not, stop and report; do not invent a format.
- [ ] **Step 6:** Commit `ci(release): add release-please config and version check`.

### Task 3: Commit title checks

**Files:**
- Create: `scripts/release/{check-pr-title,check-commit-subject}.js` and their `.test.js`, `.github/workflows/{pr-title,commit-title}.yml`

**Interfaces:**
- Produces: `checkPrTitle(title)`, `checkCommitSubject(message)`, as in total-recall; job name `PR title`.

- [ ] **Step 1:** Copy the two total-recall test files; drop the `SHIM_TEST_TARGETS` import and its tests. Run; they fail.
- [ ] **Step 2:** Copy the two scripts and two workflows, changing only the script paths and comment references. Tests pass.
- [ ] **Step 3:** Commit `ci: check pull request titles`.

### Task 4: Release workflows

**Files:**
- Create: `scripts/release/{release-guard,release-pending,check-release-token}.js` and their `.test.js`, `.github/workflows/{release-please,release-tag}.yml`, `scripts/release/workflows.test.js`

**Interfaces:**
- Consumes: `isValidVersion` (`version.js`), `check-version.js --expect`.
- Produces: `release-guard.js --root <dir> [--output <file>]` writes `run=true|false`; `release-pending.js --prs <file>` writes `found`, `number`, `version`, `sha`.

- [ ] **Step 1:** Copy the three test files (dropping `SHIM_TEST_TARGETS`, importing from `version.js`). Write `workflows.test.js`, text assertions: neither workflow has a `pull_request` trigger; every job using `RELEASE_PLEASE_TOKEN` has `environment: release`; no `run:` block contains `${{`; the release-please action is at the pinned SHA; `release-tag.yml` listens to `["CI", "Release"]`. Run; they fail.
- [ ] **Step 2:** Copy the three scripts. Tests for them pass.
- [ ] **Step 3:** Adapt `release-please.yml`: keep only the `prepare` job (no `force` job, no `release-as` input), `environment: release`.
- [ ] **Step 4:** Adapt `release-tag.yml`: `.NET CI` → `CI`, `dotnet-ci.yml` → `ci.yml`; version check becomes `check-version.js --expect "$VERSION"`; delete the tag-message and release-notes steps; tag with `git -c user.name='zoid release' -c user.email='release@users.noreply.github.com' tag -a "v$VERSION" -m "zoid v$VERSION" "$SHA"`; `environment: release` on `tag` and `finish`. The `pending` job keeps no environment and no secret. Keep the check scripts run in `tag` available after the detached checkout of the merge commit.
- [ ] **Step 5:** `node --test scripts/release/*.test.js` passes. Run `actionlint` if installed; otherwise say it was not run.
- [ ] **Step 6:** Commit `ci(release): open, merge and tag release pull requests`.

### Task 5: CI changes and plugin catalog

**Files:**
- Modify: `.github/workflows/ci.yml`
- Delete: `.github/workflows/catalog-index.yml`

- [ ] **Step 1:** In job `test`: add `--locked` to build; add steps `node --test scripts/release/*.test.js` (with `actions/setup-node@v5`, node 20), and, with Python 3.11 (`actions/setup-python`, same SHA as `catalog-index.yml` used), `python scripts/gen_index.py plugins && git diff --exit-code plugins/index.json`. Add `--locked` to `windows-check`.
- [ ] **Step 2:** Delete `catalog-index.yml`; `grep -rn catalog-index . --exclude-dir=target --exclude-dir=docs/superpowers` and fix every live reference.
- [ ] **Step 3:** `cargo build --workspace --features zoid/local-embed --locked` passes. Run the catalog command with a Python ≥ 3.11 (system `python3` here is older); if none, say it runs first in CI.
- [ ] **Step 4:** Commit `ci: run release tests and check the plugin index`.

### Task 6: Docs

**Files:**
- Modify: `docs/RELEASING.md`, `AGENTS.md`, `CONTRIBUTING.md`, `CHANGELOG.md` (header paragraph only)

- [ ] **Step 1:** `docs/RELEASING.md`: the flow from the spec; title types and which release; token permissions; `Release-As: X.Y.Z` footer; recovery when `Release` fails (re-run it, or for a code bug relabel the PR `autorelease: tagged` by hand); by-hand release as fallback (bump version and `.release-please-manifest.json` together, no snapshot step); dependency bumps release nothing.
- [ ] **Step 2:** `AGENTS.md` and `CONTRIBUTING.md`: PR titles are conventional commits; do not bump versions or edit `CHANGELOG.md` by hand; regenerate `plugins/index.json` when a manifest changes.
- [ ] **Step 3:** `grep -rn 'release: v\|insta.*version' docs/RELEASING.md AGENTS.md CONTRIBUTING.md` finds nothing stale. Commit `docs: describe the automated release`.

---

## Rollout (after review; each settings change needs the maintainer's OK)

All settings come before the merge, so that no release pull request can merge
without its checks.

- [ ] Create environment `release`, deployments limited to `main`.
- [ ] Maintainer: enter the token there as `RELEASE_PLEASE_TOKEN` (this repo;
  contents, pull requests, issues, actions read/write), then delete the
  repository secret of the same name.
- [ ] Open the PR (title `ci: automate releases`); `test`, `windows-check` and
  `PR title` pass.
- [ ] Squash only (title from PR title, blank message), enable auto-merge.
- [ ] On `main` protection: require those three checks; turn off "up to date",
  code-owner review and last-push approval.
- [ ] Merge. No release PR is expected: this is a `ci` commit.
- [ ] Confirm the `Release PR` run is green. The first real proof is the next
  `fix` or `feat` merge: watch PR, tag, assets, label, then `zoid update`.
  Token permissions are unproven until then.
