// The second witness: which release the shell believes when the feed row lags.
//
// The case that matters is the one measured on 2026-12-28: the router's document was stamped fresh and listed
// 1.5.322 for windows and linux while 1.5.326 was published. The witness must correct that, and it must never do
// the two things an updater cannot do - offer a downgrade, or overrule a fresher row with an older list.
import assert from 'node:assert';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const rules = require('../shell/update-fallback.js');

let pass = 0, fail = 0;
const ok = (w) => { pass += 1; console.log('PASS: ' + w); };
const no = (w, d) => { fail += 1; console.log('FAIL: ' + w + (d ? ' :: ' + d : '')); };

const rel = (tag, names, draft = false) => ({ tag_name: tag, draft, assets: names.map((n) => ({ name: n, browser_download_url: 'https://example.invalid/' + n })) });

// ---- the newest release under the prefix, and nothing else ----
{
  const list = [
    rel('alhayat-room-desktop-v1.5.322', ['Al-Hayat.Room-1.5.322-x64.exe']),
    rel('alhayat-room-desktop-v1.5.326', ['Al-Hayat.Room-1.5.326-x64.exe']),
    rel('lucid-desktop-v9.9.9', ['LUCID-9.9.9-x64.exe']),
    rel('alhayat-room-desktop-v1.5.330', ['x.exe'], true),
  ];
  const best = rules.pickNewestRelease(list, 'alhayat-room-desktop-v');
  if (best && best.version === '1.5.326') ok('the newest release under the prefix wins, and a draft is not a release');
  else no('newest release', JSON.stringify(best && best.version));
  if (rules.pickNewestRelease(list, 'nothing-here-') === null) ok('a prefix that matches nothing is no answer at all');
  else no('empty prefix');
}

// ---- a version is used only when it is newer than the build AND newer than the router's row ----
{
  const own = { version: '1.5.326' };
  if (rules.shouldUseOwnRelease(own, { version: '1.5.322' }, '1.5.325')) ok('a newer release corrects a lagging row');
  else no('lagging row corrected');
  if (!rules.shouldUseOwnRelease(own, { version: '1.5.322' }, '1.5.326')) ok('a release equal to this build is not an update, so it is not used');
  else no('equal version used');
  if (!rules.shouldUseOwnRelease(own, { version: '1.5.327' }, '1.5.325')) ok('a row that is fresher than the release list is never overruled by it');
  else no('fresher row overruled');
  if (!rules.shouldUseOwnRelease({ version: '1.5.320' }, { version: '1.5.322' }, '1.5.325')) ok('an older release is never offered as newest - no downgrade');
  else no('downgrade offered');
  if (!rules.shouldUseOwnRelease(null, null, '1.5.325')) ok('no witness is not an answer');
  else no('null witness used');
}

// ---- the package for this platform, and the sidecar beside it ----
{
  const assets = [
    { name: 'Al-Hayat.Room-1.5.326-x64.exe', browser_download_url: 'u1' },
    { name: 'Al-Hayat.Room-1.5.326-x64.exe.sha256', browser_download_url: 's1' },
    { name: 'Al-Hayat.Room-1.5.326-amd64.deb', browser_download_url: 'u2' },
    { name: 'Al-Hayat.Room-1.5.326-x86_64.AppImage', browser_download_url: 'u3' },
    { name: 'Al-Hayat.Room-1.5.326-linux.sha256', browser_download_url: 's3' },
  ];
  const win = rules.pickPackage(assets, 'windows');
  if (win.pkg && win.pkg.url === 'u1' && win.sidecar && win.sidecar.url === 's1') ok('windows picks the exe and the sha256 beside it');
  else no('windows package', JSON.stringify(win));
  const lin = rules.pickPackage(assets, 'linux');
  if (lin.pkg && lin.sidecar && lin.sidecar.url === 's3') ok('linux picks a package and the platform sidecar beside it, which is the only sidecar a real release carries');
  else no('linux package', JSON.stringify(lin));
  const mac = rules.pickPackage(assets, 'mac');
  if (!mac.pkg) ok('a platform with no asset is no answer, not a guess');
  else no('mac guessed', JSON.stringify(mac));
}

// ---- the hash the shell verifies comes out of the sidecar ----
{
  const text = 'a79686196eb2c2b9229de1cf36521c8509c639c1b173881de40498c7463218cd  AlHayat-Room-1.5.326.apk\n';
  if (rules.sha256FromSidecar(text) === 'a79686196eb2c2b9229de1cf36521c8509c639c1b173881de40498c7463218cd') ok('the sha256 is read out of a real sidecar line');
  else no('sidecar parse', rules.sha256FromSidecar(text));
  /* the real linux sidecar, copied from Al-Hayat.Room-1.5.326-linux.sha256: three lines, names with spaces,
     and the package we picked is the deb */
  const linux = '72eb3f5651e419a5ad12c9b1b29e77d16a55439aae1dd00bcce149b3b81c479f  Al-Hayat Room-1.5.326-x86_64.AppImage\n'
    + '286e518e79be2f1289ab7c985c581981c634d34eb8f99e1c22b0bd88bfb22ba8  Al-Hayat Room-1.5.326-amd64.deb\n'
    + 'de79e1db60f6f7b3bc1e84af5cd9d26f76b82db8d727efe370cb0b27c83e945e  Al-Hayat Room-1.5.326.build-identity-linux.json\n';
  if (rules.sha256FromSidecar(linux, 'deb') === '286e518e79be2f1289ab7c985c581981c634d34eb8f99e1c22b0bd88bfb22ba8') ok('in a real multi-line sidecar the line for the package we picked is the one returned');
  else no('multi-line sidecar', rules.sha256FromSidecar(linux, 'deb'));
  if (rules.sha256FromSidecar('no hash here') === '') ok('a sidecar with no hash is empty, so the row cannot be offered');
  else no('empty sidecar');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
