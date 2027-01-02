#!/usr/bin/env node
/* The body every release carries: the exact commit it was built from, and what was audited before it went
 * out. Generated from the build, never typed by a person.
 *
 * REDLINE's is the reference, and it is right by accident rather than by mechanism:
 *
 *   Built from aethongroup/overdrive at 65820bd176f477c35cd87f9d886db600ea0fc4b2, audited before
 *   publication: no cleartext traffic, INTERNET and REQUEST_INSTALL_PACKAGES declared, an update provider
 *   present, and the signing certificate checked against the published key.
 *
 * Four minutes between that commit and the release, and every claim in the body can be checked. The fleet
 * mostly does not do this: measured 2026-12-22, lucid-desktop-v1.10.122 and nur-audio-925-v1 carry no
 * commit at all, alhayat-room-android-v1.5.73 carries a seven-character one (a name a checkout can move
 * under), and orion-os's proof releases name a run id and never a tree. None of those publishers lacked the
 * sha - they publish from a checkout that knows it. They typed prose instead.
 *
 * So this is the mechanism: a publisher calls it, and it refuses rather than emitting a body with a hole.
 *   node tools/release/release-body.mjs --commit <40-hex> --product redline --version 0.8.57 \
 *        --audit "no cleartext traffic" --audit "INTERNET and REQUEST_INSTALL_PACKAGES declared" \
 *        --audit "an update provider present" --audit "the signing certificate checked against the published key"
 *   node tools/release/release-body.mjs --hand-uploaded --product cortex --version 5.162.23
 *   node tools/release/release-body.mjs --self-test
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SHA = /^[0-9a-f]{40}$/;

/* THE ONE INSTRUMENT, CALLED FROM EVERY BODY WRITER. serve-scheme-line.py already answers "how does this
 * package serve its own page" from the package itself, and only desktop-release.yml and
 * alhayat-room-desktop.yml called it. ident-desktop-release.yml writes its notes here instead, so every body
 * this file produced was silent about the page - measured 2026-12-28: ident-v2.2.99, built from a tree that
 * carried the fix, published with no serveScheme line and no platforms sentence. The rule lived in two places
 * and only one of them moved.
 *
 * So the writer calls the same script rather than copying its logic, and a package it cannot read is a
 * sentence that says so - "could not measure" is a finding, silence is not. */
function serveSchemeSentence(pkg) {
  if (!pkg) {
    return 'How this package serves its own page was not measured: no package was handed to the body writer, ' +
      'so this body does not say whether the page loads from file:// or from a scheme of its own.';
  }
  const flag = pkg.endsWith('.deb') ? '--deb' : '--asar';
  try {
    const out = execFileSync('python3', [new URL('./serve-scheme-line.py', import.meta.url).pathname, flag, pkg], { stdio: 'pipe' }).toString().trim();
    return out || 'How this package serves its own page was not measured: the reader produced nothing.';
  } catch (e) {
    const why = (e.stdout ? e.stdout.toString() : '').trim() || (e.stderr ? e.stderr.toString() : '').trim() || e.message;
    return `How this package serves its own page was not measured: ${why.replace(/^COULD-NOT-RUN:\s*/, '')}`;
  }
}

function build({ commit, product, version, audit, handUploaded, extra, pkg }) {
  if (handUploaded) {
    /* A HAND UPLOAD SAYS SO. An empty field reads as a product with less to say; the sentence reads as a
     * release somebody made by hand, which is what a reader needs to know about the bytes. */
    return [
      `No commit: ${product} ${version} was uploaded by hand, so there is no tree this body can name.`,
      ...(audit.length ? ['', 'Audited before publication: ' + list(audit) + '.'] : []),
      '',
      serveSchemeSentence(pkg),
      ...(extra ? ['', extra] : []),
    ].join('\n');
  }
  if (!commit) throw new Error('no commit was given, and a release that cannot state its commit should not publish');
  if (!SHA.test(commit)) {
    throw new Error(`the commit "${commit}" is not a full 40-hex sha. A short sha is a name a checkout can move under - ` +
      'alhayat-room-android-v1.5.73 named 3066174, which is not a pinned tree - so it is refused rather than written');
  }
  let resolved = null;
  try { resolved = execFileSync('git', ['rev-parse', '--verify', `${commit}^{commit}`], { stdio: 'pipe' }).toString().trim(); }
  catch { throw new Error(`the commit ${commit} does not resolve in this checkout, so this body would name a tree nobody can look at`); }
  if (resolved !== commit) throw new Error(`the commit ${commit} resolves to ${resolved}, so the body would name a different tree`);
  // THE TOKEN IS ON THE LINE THAT MAKES THE CLAIM, AND IT IS THE SAME COMMIT. tools/release/rewrite-body.sh
  // keeps only lines that carry their own evidence, and it refuses rather than drops a line that names a build
  // without one - measured 2027-01-01 on alhayat-room-desktop-v1.5.350, where this line reached it bare and the
  // release was deleted rather than published with a sentence nothing stood behind. The sha here is the one this
  // body was built at, already checked above against the checkout: not the tag, not a caller's string.
  return [
    `Built from ${commit} (evidence=commit:${commit}), audited before publication: ${list(audit)}.`,
    '',
    serveSchemeSentence(pkg),
    ...(extra ? ['', extra] : []),
  ].join('\n');
}

const list = (items) => {
  if (!items.length) return 'nothing recorded, which is itself a finding';
  if (items.length === 1) return items[0];
  return items.slice(0, -1).join(', ') + ', and ' + items[items.length - 1];
};

/* A MINIMAL ASAR carrying app-config.json with an empty serveScheme - the shape a shell-built package has -
 * built here rather than checked in, so the fixture is the bytes this test makes. The layout is the reader's
 * own (tools/release/serve-scheme-line.py make_asar): 4, the pickle size, the JSON length twice, the JSON at
 * offset 16, then the file bytes. */
function fixtureAsar() {
  const dir = execFileSync('mktemp', ['-d'], { stdio: 'pipe' }).toString().trim();
  const app = join(dir, 'app.asar');
  const cfg = Buffer.from(JSON.stringify({ serveScheme: '' }), 'utf8');
  const header = JSON.stringify({ files: { 'app-config.json': { size: cfg.length, offset: '0' } } });
  let hj = Buffer.from(header, 'utf8');
  const pad = (4 - (hj.length % 4)) % 4;
  hj = Buffer.concat([hj, Buffer.alloc(pad, 0x20)]);
  const pre = Buffer.alloc(16);
  pre.writeUInt32LE(4, 0); pre.writeUInt32LE(8 + hj.length, 4); pre.writeUInt32LE(hj.length, 8); pre.writeUInt32LE(hj.length, 12);
  writeFileSync(app, Buffer.concat([pre, hj, cfg]));
  return app;
}

/* THE WORD A CUT CONCLUDES WITH, WHEN IT IS NOT THE WHOLE PRODUCT.
 *
 * A release body that says "published" while two of a product's four declared platforms are not in it is a body with a
 * hole, and this file already refuses to emit a body with a hole. Measured 2027-01-02: lucid was 1.10.189 on windows and
 * linux and 1.10.188 on mac, ident was 2.2.102 on windows and 2.2.101 on android and 2.2.81 on mac, and the room was
 * 1.5.358 on android and the site and 1.5.354 on desktop - three products failing the same way, each one correct family
 * by family, because the publish gate asks about one family and the number that lags is the number across families.
 *
 * WHY THE GATE WRITES IT AND THIS FILE BUILDS IT: the sentence is only true at the moment the release becomes public.
 * Body-write time is before the legs have uploaded, so a body written then would say "1 of 4" and keep saying it after
 * the other three landed - confidently wrong, which is worse than silent. publish-gate.sh is the single holder of that
 * moment, so it calls this with the product's declared platforms and the containers it is actually publishing.
 *
 * SILENCE IS THE RIGHT ANSWER TWICE: a single-platform product saying "1 of 1" is noise, and a release carrying every
 * declared platform has nothing to confess. The line appears only when the numbers differ.
 */
function platformsSentence({ product, declared, carried }) {
  const norm = (v) => String(v || '').split(/[\s,]+/).filter(Boolean);
  const D = norm(declared);
  const C = norm(carried);
  if (!D.length) return '';            // no declaration: inventing a denominator is worse than saying nothing
  if (D.length <= 1) return '';        // one declared platform: "1 of 1" is noise
  const missing = D.filter((p) => !C.includes(p));
  if (!missing.length) return '';      // whole: the body already carries the platform set
  // THE CARRYING LIST READS IN THE DECLARATION'S ORDER, not the caller's. A shell sorts its containers alphabetically,
  // so the first live sentence said "linux linux-deb mac windows", which is a list a reader has to re-sort in their
  // head to compare with the product's own platform list. Declared order is the order the product states itself in.
  const ordered = D.filter((p) => C.includes(p)).concat(C.filter((p) => !D.includes(p)));
  const list = (a) => (a.length === 1 ? a[0] : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
  return `**Published on ${ordered.length} of ${D.length} declared platforms: ${product} is on ${list(ordered)} in this release, ` +
    `and ${list(missing)} ${missing.length === 1 ? 'is' : 'are'} not.** A platform that is not in this release keeps the ` +
    `last version it published, so a reader on ${list(missing)} does not get this one. The other platforms are not held ` +
    `back for it: one platform's leg cannot stop the rest of the product shipping.`;
}

function selfTest() {
  let pass = 0, fail = 0;
  const t = (name, fn, want) => {
    let got;
    try { got = fn(); } catch (e) { got = 'THREW: ' + e.message; }
    const ok = typeof want === 'string' ? String(got).includes(want) : want(got);
    if (ok) { pass++; console.log(`PASS self-test: ${name}`); } else { fail++; console.log(`FAIL self-test: ${name} -> ${got}`); }
  };
  const head = execFileSync('git', ['rev-parse', 'HEAD'], { stdio: 'pipe' }).toString().trim();
  t('a full sha with audits is written', () => build({ commit: head, product: 'x', version: '1', audit: ['no cleartext traffic', 'the signing certificate checked'] }), (s) => s.startsWith(`Built from ${head} (evidence=commit:${head}), audited before publication: no cleartext traffic, and the signing certificate checked.`));
  // THE LINE THAT NAMES A BUILD CARRIES ITS OWN EVIDENCE. rewrite-body.sh refuses a build-naming line with no
  // evidence= token, so a body from this writer without one is a release that cannot publish - and the token has
  // to be the commit the body was built at, not a version or a tag that a later reader would have to trust.
  t('the line that names a build carries evidence=commit for that same commit', () => build({ commit: head, product: 'x', version: '1', audit: [] }), (s) => s.split('\n')[0].includes(`(evidence=commit:${head})`));
  t('a short sha is refused', () => build({ commit: head.slice(0, 7), product: 'x', version: '1', audit: [] }), 'not a full 40-hex sha');
  t('a commit that does not resolve is refused', () => build({ commit: 'f'.repeat(40), product: 'x', version: '1', audit: [] }), 'does not resolve');
  t('no commit at all is refused', () => build({ commit: '', product: 'x', version: '1', audit: [] }), 'cannot state its commit');
  t('a hand upload says so', () => build({ handUploaded: true, product: 'cortex', version: '5.162.23', audit: [] }), 'uploaded by hand');
  t('a hand upload with no audit does not pretend to have one', () => build({ handUploaded: true, product: 'x', version: '1', audit: [] }), (s) => !s.includes('Audited'));
  t('no audit recorded is said out loud', () => build({ commit: head, product: 'x', version: '1', audit: [] }), 'nothing recorded, which is itself a finding');
  t('a body with no package says the page was not measured', () => build({ commit: head, product: 'x', version: '1', audit: [] }), 'was not measured: no package was handed to the body writer');
  t('a package that cannot be read says so instead of staying silent', () => build({ commit: head, product: 'x', version: '1', audit: [], pkg: '/nope.asar' }), 'was not measured:');
  t('a package whose page loads from file:// says so', () => build({ commit: head, product: 'x', version: '1', audit: [], pkg: fixtureAsar() }), (s) => /serveScheme/.test(s));
  t('a release carrying two of four declared platforms says so', () => platformsSentence({ product: 'lucid', declared: 'windows linux linux-deb mac', carried: 'windows linux' }), (s) => s.includes('Published on 2 of 4 declared platforms') && s.includes('linux-deb and mac are not'));
  t('the missing platform is named, and one missing is singular', () => platformsSentence({ product: 'acme', declared: 'windows linux mac', carried: 'windows linux' }), (s) => s.includes('mac is not'));
  t('a release carrying every declared platform says nothing', () => platformsSentence({ product: 'lucid', declared: 'windows linux mac', carried: 'windows linux mac' }), '');
  t('a single-platform product says nothing at all', () => platformsSentence({ product: 'acme', declared: 'android', carried: 'android' }), '');
  t('a single declared platform says nothing even when it is missing', () => platformsSentence({ product: 'acme', declared: 'android', carried: 'windows' }), '');
  t('no declaration says nothing rather than inventing a denominator', () => platformsSentence({ product: 'x', declared: '', carried: 'windows' }), '');
  t('the carrying list reads in the declaration order, not the shell sort order', () => platformsSentence({ product: 'lucid', declared: 'windows linux mac android', carried: 'mac linux windows' }), (s) => s.includes('is on windows, linux and mac'));
  t('a carried list in commas reads the same as one in spaces', () => platformsSentence({ product: 'lucid', declared: 'windows,linux,mac', carried: 'windows,linux' }), (s) => s.includes('Published on 2 of 3 declared platforms'));
  console.log(`self-test: ${pass}/${pass + fail} - ${fail} failed`);
  return fail ? 1 : 0;
}

const argv = process.argv.slice(2);
if (argv.includes('--self-test')) process.exit(selfTest());
const opt = (k, d = '') => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const all = (k) => argv.reduce((acc, a, i) => (a === k ? [...acc, argv[i + 1]] : acc), []);
// THE GATE ASKS FOR THE LINE AND WRITES IT, so this mode prints the sentence and nothing else: an empty stdout means
// there is nothing to confess, which is a real answer rather than a failure.
if (argv.includes('--platforms-line')) {
  const line = platformsSentence({ product: opt('--product'), declared: opt('--declared'), carried: opt('--carried') });
  if (line) process.stdout.write(line + '\n');
  process.exit(0);
}
try {
  const body = build({
    commit: opt('--commit'),
    product: opt('--product'),
    version: opt('--version'),
    audit: all('--audit'),
    handUploaded: argv.includes('--hand-uploaded'),
    extra: opt('--extra'),
    pkg: opt('--package'),
  });
  process.stdout.write(body + '\n');
} catch (e) {
  console.error(`REFUSED: ${e.message}`);
  process.exit(1);
}
