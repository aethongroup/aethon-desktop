#!/usr/bin/env node
/* What tag a product publishes under, from one code path.

    node tools/release/resolve-version.mjs --product eon --family eon-desktop --version 1.12.20
      -> tag=eon-desktop-v1.12.20 version=1.12.20 source=input

    node tools/release/resolve-version.mjs --product ferry --family ferry-android --file ferry/VERSION-ORDER
      -> tag=ferry-android-v0.1.0 version=0.1.0 source=VERSION-ORDER

    node tools/release/resolve-version.mjs --self-test

Two jobs, kept apart on purpose. A version answers "is this newer" and has to be ordered, so a
product that declares a VERSION-ORDER file publishes under it and nobody types it. A build id
answers "is this the same bytes" and stays a content hash, in the asset name and in the app.

A product with no VERSION-ORDER file resolves exactly as it did before: the version its caller
passed, unchanged. That is the default, and the default is what keeps every other product's tags
byte-identical.
*/
import { readFileSync, writeFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ARGV = process.argv.slice(2);

function arg(name, dflt = '') {
  const i = ARGV.indexOf('--' + name);
  return i >= 0 && i + 1 < ARGV.length ? ARGV[i + 1] : dflt;
}

/* resolve() returns {ok, tag, version, versionCode, source} or {ok: false, why}. It never exits, so a
 * case can ask it what it does instead of spawning a process to find out. */
function resolve({ product, family, file = '', given = '' }) {
  if (!product || !family) return { ok: false, why: 'a product and a tag family are both required' };

  let version = given;
  let source = 'input';

  if (file) {
    if (!existsSync(file)) {
      return { ok: false, why: `${product} declares ${file} but it is not there` };
    }
    // One file, one version. On 2026-12-14 ferry/VERSION-ORDER held "0.1.7" and "0.1.8", both were
    // read as the version, and the guard refused with a string containing a newline - the refusal was
    // right and unreadable, and the run that should have published 0.1.8 built nothing. A second line
    // is never an update; it is two answers to a question with one. So say that, by name.
    const raw = readFileSync(file, 'utf8');
    const lines = raw.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length > 1) {
      return {
        ok: false,
        why: `${file} holds ${lines.length} versions (${lines.join(', ')}). One file, one version: ` +
          'replace the line, do not add one. A file with two versions cannot say which build is newer, ' +
          'and every guard that reads it will refuse.',
      };
    }
    version = lines.length ? lines[0] : '';
    source = file;
  }

  if (!version) {
    return { ok: false, why: `${product} has no version: no version given and no VERSION-ORDER declared` };
  }
  if (!/^\d+\.\d+\.\d+$/.test(version)) {
    return {
      ok: false,
      why: `${product}'s version '${version}' is not ordered (major.minor.patch), so nothing can say which build is newer`,
    };
  }
  const [major, minor, patch] = version.split('.').map(Number);
  if (minor > 999 || patch > 999) {
    return {
      ok: false,
      why: `${product}'s version ${version} cannot become a versionCode: minor and patch must stay under 1000 or the installer's number would wrap and an older build could install over a newer one`,
    };
  }
  return {
    ok: true,
    tag: `${family}-v${version}`,
    version,
    versionCode: major * 1000000 + minor * 1000 + patch,
    source,
  };
}

/* --set writes the one version into the file, and it is the only writer here.
 *
 *   node tools/release/resolve-version.mjs --file ferry/VERSION-ORDER --set 0.1.10
 *
 * It replaces the line, so appending is not something this tool can do even by accident, and it
 * refuses a version that is not newer than the one on disk: a version that goes backwards makes an
 * older build look like an update to every installer that compares them. Prints the line it wrote.
 */
function setVersion(file, next) {
  if (!file) return { ok: false, why: '--set needs --file: there is nothing to write without one' };
  if (!/^\d+\.\d+\.\d+$/.test(String(next || ''))) {
    return { ok: false, why: `'${next}' is not an ordered version (major.minor.patch), so it was not written` };
  }
  let current = '';
  if (existsSync(file)) {
    const lines = readFileSync(file, 'utf8').split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length > 1) {
      return { ok: false, why: `${file} already holds ${lines.length} versions; it was not written. Fix it to one line first` };
    }
    current = lines.length ? lines[0] : '';
  }
  const num = (v) => v.split('.').map(Number);
  if (current && /^\d+\.\d+\.\d+$/.test(current)) {
    const a = num(next), b = num(current);
    const newer = a[0] > b[0] || (a[0] === b[0] && (a[1] > b[1] || (a[1] === b[1] && a[2] > b[2])));
    if (!newer) return { ok: false, why: `${next} is not newer than ${current} in ${file}, so it was not written` };
  }
  writeFileSync(file, next + '\n');
  return { ok: true, wrote: next, was: current || null, file };
}

function selfTest() {
  let ran = 0;
  let failed = 0;
  const case_ = (name, ok) => {
    ran += 1;
    if (ok) {
      console.log(`PASS self-test: ${name}`);
    } else {
      failed += 1;
      console.log(`SELF-TEST FAIL: ${name}`);
    }
  };

  // A product with no file resolves exactly as it did before this existed: the default that keeps
  // every other product's tags byte-identical, and the case that would break first.
  const eon = resolve({ product: 'eon', family: 'eon-desktop', given: '1.12.20' });
  case_('a product with no VERSION-ORDER keeps the tag its caller passed',
    eon.ok && eon.tag === 'eon-desktop-v1.12.20' && eon.version === '1.12.20');

  const lucid = resolve({ product: 'lucid', family: 'lucid-desktop', given: '1.10.21' });
  case_('a second product with no file is unchanged too',
    lucid.ok && lucid.tag === 'lucid-desktop-v1.10.21');

  // The refusal this file exists for: a content hash where a version belongs. "a" sorts above "3",
  // so a hash-ordered release tells a person they are up to date when they are not.
  const hash = resolve({ product: 'ferry', family: 'ferry-android', given: 'v2e0466f' });
  case_('a hash where a version belongs is refused',
    !hash.ok && /not ordered/.test(hash.why));

  const wrap = resolve({ product: 'x', family: 'x', given: '1.0.1000' });
  case_('a version whose patch would wrap the versionCode is refused',
    !wrap.ok && /cannot become a versionCode/.test(wrap.why));

  const none = resolve({ product: 'x', family: 'x' });
  case_('a product with neither a version nor a file is refused',
    !none.ok && /no version/.test(none.why));

  const missing = resolve({ product: 'x', family: 'x', file: '/nonexistent/VERSION-ORDER' });
  case_('a declared VERSION-ORDER that is not there is refused',
    !missing.ok && /is not there/.test(missing.why));

  const ok = resolve({ product: 'ferry', family: 'ferry', given: '0.1.1' });
  case_('an ordered version becomes a tag and a versionCode',
    ok.ok && ok.tag === 'ferry-v0.1.1' && ok.versionCode === 1001);

  // The two lines that broke the 0.1.8 run, and the writer that cannot recreate them.
  const tmp = mkdtempSync(join(tmpdir(), 'vo-'));
  try {
    writeFileSync(join(tmp, 'two'), '0.1.7\n0.1.8\n');
    const two = resolve({ product: 'ferry', family: 'ferry', file: join(tmp, 'two') });
    case_('a file holding two versions is refused, and the refusal names both',
      !two.ok && /holds 2 versions/.test(two.why) && /0\.1\.7, 0\.1\.8/.test(two.why));

    writeFileSync(join(tmp, 'one'), '0.1.9\n');
    const up = setVersion(join(tmp, 'one'), '0.1.10');
    case_('--set replaces the line rather than adding one',
      up.ok && readFileSync(join(tmp, 'one'), 'utf8') === '0.1.10\n');

    const same = setVersion(join(tmp, 'one'), '0.1.10');
    case_('--set refuses a version that is not newer', !same.ok && /not newer/.test(same.why));

    writeFileSync(join(tmp, 'two2'), '0.1.7\n0.1.8\n');
    const onTwo = setVersion(join(tmp, 'two2'), '0.1.11');
    case_('--set refuses to touch a file that already holds two versions',
      !onTwo.ok && /already holds 2 versions/.test(onTwo.why));
  } finally {
    try { rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  }

  console.log(`self-test: ${ran - failed}/${ran}`);
  return failed === 0 ? 0 : 1;
}

if (ARGV.includes('--self-test')) {
  process.exit(selfTest());
}

if (ARGV.includes('--set')) {
  const out = setVersion(arg('file'), arg('set'));
  if (!out.ok) { console.error(`FAIL: ${out.why}`); process.exit(1); }
  console.log(`wrote=${out.wrote} was=${out.was || '<none>'} file=${out.file}`);
  process.exit(0);
}

const product = arg('product');
const family = arg('family');
const out = resolve({ product, family, file: arg('file'), given: arg('version') });
if (!out.ok) {
  console.error(`FAIL: ${out.why}`);
  process.exit(/both required/.test(out.why) ? 2 : 1);
}
console.log(`tag=${out.tag}`);
console.log(`version=${out.version}`);
console.log(`versionCode=${out.versionCode}`);
console.log(`source=${out.source}`);
