// Release version rule, from total-recall's sync-version.js. Zero dependencies, ESM.
const VERSION_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([A-Za-z][0-9A-Za-z]*)(?:\.(?:0|[1-9]\d*|[0-9]*[A-Za-z][0-9A-Za-z]*))*)?$/;
const UNUSABLE_DIST_TAG_RE = /^(?:v*x|v+\d+|latest)$/i;

export function isValidVersion(version) {
  if (typeof version !== 'string') return false;
  const m = VERSION_RE.exec(version);
  return m !== null && !(m[4] !== undefined && UNUSABLE_DIST_TAG_RE.test(m[4]));
}
