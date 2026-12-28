/* THE SECOND WITNESS: WHICH RELEASE TO BELIEVE WHEN THE FEED ROW LAGS.
 *
 * Measured 2026-12-28 on the served product: the router's document for alhayat-room was stamped fresh and listed
 * 1.5.322 for windows and linux while 1.5.326 was published on every surface, so the app's own "Check for
 * updates" offered nothing. A row that lags is indistinguishable from a product with nothing new, and no reader
 * can tell them apart from the document's own stamp - which is why the answer has to come from a second witness.
 *
 * The rules, kept here as pure functions so they can be tested without Electron:
 *   - a version is only used when it is newer than the build asking (never a downgrade, never an equal);
 *   - it is only used when it is also newer than what the router said, so a stale router row can be corrected
 *     but a *fresher* router row is never overruled by an older release list;
 *   - a release with no package for this platform, or with no sha256 beside that package, is not an answer:
 *     the shell verifies the hash before it runs anything, so a row without one cannot be offered.
 */
'use strict';

function versionParts(v) {
  return String(v || '').split('.').map((n) => parseInt(n, 10) || 0);
}

/** is a newer than b, both x.y.z */
function newerVersion(a, b) {
  const pa = versionParts(a);
  const pb = versionParts(b);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] || 0;
    const y = pb[i] || 0;
    if (x !== y) return x > y;
  }
  return false;
}

const SEMVER = /^\d+\.\d+\.\d+$/;

/** the newest release under tagPrefix, as {version, release}, or null */
function pickNewestRelease(releases, tagPrefix) {
  const prefix = String(tagPrefix || '');
  if (!prefix) return null;
  let best = null;
  for (const rel of (Array.isArray(releases) ? releases : [])) {
    if (!rel || rel.draft) continue;
    const tag = String(rel.tag_name || '');
    if (!tag.startsWith(prefix)) continue;
    const v = tag.slice(prefix.length);
    if (!SEMVER.test(v)) continue;
    if (!best || newerVersion(v, best.version)) best = { version: v, release: rel };
  }
  return best;
}

/** THE KEY A PACKAGE ASKS THE FEED UNDER, from what the package is rather than what kernel it runs on.
 *  A .deb and an AppImage are different packages and the router lists them under different keys ("linux-deb" and
 *  "linux"). Measured 2026-12-28: this shell asked under "linux" from both, so a person who had installed the deb
 *  was offered the AppImage - the wrong package, which is worse than a wrong version. An AppImage runs with
 *  APPIMAGE pointing at itself; a deb install has no such variable. */
function platformKey(platform, arch, env) {
  const e = env || {};
  if (platform === 'win32') return 'windows';
  if (platform === 'darwin') return arch === 'x64' ? 'mac-intel' : 'mac';
  return e.APPIMAGE ? 'linux' : 'linux-deb';
}

/** the package asset for a platform key, and the .sha256 beside it, or nulls */
function pickPackage(assets, platformKey) {
  const list = (Array.isArray(assets) ? assets : []).map((a) => ({ name: String((a && a.name) || ''), url: (a && a.browser_download_url) || '' }));
  /* THE NAMES ARE THE REAL ONES, taken from the published releases rather than invented beside the rule:
     Al-Hayat.Room-1.5.326-x64.exe, -amd64.deb, -x86_64.AppImage, and the mac builds carry -arm64/-x64 with
     .dmg or .zip. A pattern written from the word "windows" matches none of them, which is how a rule that
     looks right offers nothing on every platform. */
  /* ONE PATTERN PER PACKAGE, not one per kernel: "linux" that matched either would hand a deb install the
     AppImage, which is what it did until 2026-12-28. */
  const want = platformKey === 'windows' ? /-(x64|ia32|arm64)\.exe$/i
    : platformKey === 'linux' ? /-(x86_64|aarch64|arm64)\.AppImage$/i
    : platformKey === 'linux-deb' ? /-(amd64|arm64)\.deb$/i
    : /-(arm64|x64|universal)\.(dmg|zip)$/i;
  const pkg = list.find((a) => want.test(a.name)) || null;
  if (!pkg) return { pkg: null, sidecar: null };
  /* THE SIDECAR IS PER PLATFORM, NOT PER FILE. The published releases carry one file for the whole platform -
     Al-Hayat.Room-1.5.326-windows.sha256 lists the exe, latest.yml and the build record; the linux one lists the
     AppImage, the deb and the build record - so a lookup by "<package>.sha256" finds nothing on every real
     release. The platform's own sidecar is found by its name, and the line inside it is chosen by extension. */
  const group = platformKey === 'windows' ? /-windows\.sha256$/i : /^linux/.test(platformKey) ? /-linux\.sha256$/i : /-mac\.sha256$/i;
  const sidecar = list.find((a) => a.name === pkg.name + '.sha256') || list.find((a) => group.test(a.name)) || null;
  return { pkg, sidecar };
}

/** should the witness's row replace what the router said? */
function shouldUseOwnRelease(own, routerRow, currentVersion) {
  if (!own || !own.version || !SEMVER.test(own.version)) return false;
  if (!newerVersion(own.version, currentVersion)) return false;
  const theirs = routerRow && routerRow.version ? String(routerRow.version) : '';
  if (theirs && !newerVersion(own.version, theirs)) return false;
  return true;
}

/** the first 64-hex token in a .sha256 sidecar, lower case, or '' */
function sha256FromSidecar(text, wantExt) {
  const lines = String(text || '').split('\n');
  let first = '';
  for (const line of lines) {
    const m = /([0-9a-fA-F]{64})\s+\*?(.+)$/.exec(line.trim());
    if (!m) continue;
    const hash = m[1].toLowerCase();
    const name = m[2].trim();
    if (!first) first = hash;
    /* the names in a sidecar are not the asset names - "Al-Hayat Room-1.5.326-x86_64.AppImage" beside
       "Al-Hayat.Room-1.5.326-x86_64.AppImage" - so the extension is what is matched, not the whole name */
    if (wantExt && new RegExp('\\.' + String(wantExt).replace(/[^a-z0-9]/gi, '') + '$', 'i').test(name)) return hash;
  }
  return first;
}

module.exports = {
  platformKey, newerVersion, pickNewestRelease, pickPackage, shouldUseOwnRelease, sha256FromSidecar };
