#!/usr/bin/env node
/* Like with like: a comparison of two things of different kinds is not a comparison.
 *
 * The rule, learned the hard way three times in one morning:
 *   - an ISO release whose digest was compared against a tag (ORION);
 *   - a CORTEX identity document carrying an 8-hex id while its site carried a 16-hex fingerprint;
 *   - an ORION web release whose digest was compared against a tag.
 * Each of those printed a verdict about a product while comparing two things that cannot be compared. A gate
 * that does that is worse than no gate: it is wrong in the direction of looking finished.
 *
 * So this reads a tree of published values and the comparisons the fleet makes between them, classifies every
 * value by what KIND of thing it is, and refuses any pair that is not the same kind. It also refuses a pair it
 * cannot classify: a checker that only flags the shapes somebody thought of is green over the fourth shape,
 * and the fourth shape is the one that bites.
 *
 *   SAME KIND      the pair can decide a question                                    exit 0
 *   DIFFERENT KIND the pair cannot - two different things are deciding one question  exit 1
 *   UNCLASSIFIABLE one side is a kind this checker does not know                     exit 1
 *
 * The tree it reads (the stub tree in --self-test is the example):
 *   <tree>/<product>/<name>            one value per file, whitespace trimmed
 *   <tree>/<product>/compare.txt       one comparison per line: <left-file> <right-file> <what it decides>
 *
 * usage: like-with-like.mjs --tree DIR [--only PRODUCT]
 *        like-with-like.mjs --self-test
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

/* The kinds, and what makes a value one of them. Order matters: a 64-hex digest is also a hex string, and a
 * tag can contain a version. The most specific test wins, and a value that matches none is 'unknown' - never
 * quietly treated as a version. */
const KINDS = [
  ['sha256', (v) => /^[0-9a-f]{64}$/i.test(v)],
  ['sha1', (v) => /^[0-9a-f]{40}$/i.test(v)],
  ['md5', (v) => /^[0-9a-f]{32}$/i.test(v)],
  ['fingerprint16', (v) => /^v?[0-9a-f]{16}$/i.test(v)],
  ['fingerprint8', (v) => /^v?[0-9a-f]{8}$/i.test(v)],
  ['fingerprint', (v) => /^v?[0-9a-f]{7,40}$/i.test(v)],
  ['stamp', (v) => /^[A-Za-z0-9][A-Za-z0-9._-]*-v[0-9A-Za-z.]+$/.test(v)],
  ['version', (v) => /^\d+(\.\d+){1,3}$/.test(v)],
  ['tag', (v) => /^[A-Za-z0-9][A-Za-z0-9._-]*-v?\d+(\.\d+){0,3}[A-Za-z0-9._-]*$/.test(v)],
  ['path', (v) => /[/\\]/.test(v) || /\.(dmg|exe|deb|apk|iso|zip|AppImage|tar\.gz)$/i.test(v)],
];

export function kindOf(value) {
  const v = String(value == null ? '' : value).trim();
  if (!v) return 'empty';
  for (const [name, test] of KINDS) if (test(v)) return name;
  return 'unknown';
}

/* Two values can decide one question only when they are the same kind. Two fingerprints of different lengths
 * are not the same kind: an 8-hex id and a 16-hex fingerprint are both 'fingerprint' to a regex and cannot be
 * compared to each other, which is exactly the CORTEX case. So the lengths are compared too. */
export function comparable(a, b) {
  const ka = kindOf(a), kb = kindOf(b);
  if (ka === 'unknown' || kb === 'unknown' || ka === 'empty' || kb === 'empty') {
    return { ok: false, why: 'unclassifiable', ka, kb };
  }
  if (ka !== kb) return { ok: false, why: 'different kind', ka, kb };
  if (/^fingerprint/.test(ka)) {
    const la = String(a).replace(/^v/, '').length, lb = String(b).replace(/^v/, '').length;
    if (la !== lb) return { ok: false, why: 'fingerprints of different lengths', ka: ka + ' (' + la + ')', kb: kb + ' (' + lb + ')' };
  }
  return { ok: true, why: 'same kind', ka, kb };
}

function readValue(tree, product, file) {
  const p = path.join(tree, product, file);
  try { return fs.readFileSync(p, 'utf8').trim(); } catch (e) { return null; }
}

function products(tree) {
  try {
    return fs.readdirSync(tree, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
  } catch (e) { return []; }
}

function runTree(tree, only) {
  const list = products(tree);
  if (!list.length) {
    console.log('COULD-NOT-RUN: ' + tree + ' holds no product directory, so there is nothing to compare');
    return 3;
  }
  let compared = 0, bad = 0, unclassified = 0, products_seen = 0;
  for (const product of list) {
    if (only && product !== only) continue;
    const cmpFile = path.join(tree, product, 'compare.txt');
    if (!fs.existsSync(cmpFile)) {
      console.log('UNCLASSIFIABLE ' + product + ': it has no compare.txt, so what it claims to compare is not '
        + 'written down - a product whose comparisons are implicit cannot be checked at all');
      unclassified++; products_seen++;
      continue;
    }
    const lines = fs.readFileSync(cmpFile, 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
    products_seen++;
    if (!lines.length) {
      console.log('UNCLASSIFIABLE ' + product + ': its compare.txt names no comparison');
      unclassified++;
      continue;
    }
    for (const line of lines) {
      const [left, right, ...what] = line.split(/\s+/);
      const a = readValue(tree, product, left), b = readValue(tree, product, right);
      const label = what.join(' ') || (left + ' against ' + right);
      if (a === null || b === null) {
        console.log('UNCLASSIFIABLE ' + product + ': ' + label + ' - ' + (a === null ? left : right)
          + ' is missing, so the comparison names a value nobody can read');
        unclassified++; continue;
      }
      const r = comparable(a, b);
      compared++;
      if (r.ok) {
        console.log('same kind    ' + product + ': ' + label + ' [' + r.ka + ']');
      } else if (r.why === 'unclassifiable') {
        // Not the same finding as "different kinds", and it must not be counted as one: this is a comparison
        // whose sides this checker does not recognise, which is a finding because a scan that only flags the
        // shapes somebody thought of is green over the fourth shape.
        unclassified++;
        console.log('UNCLASSIFIABLE ' + product + ': ' + label + ' - one side is not a kind this checker knows ('
          + r.ka + ' against ' + r.kb + '), so nothing can be concluded from comparing them. Add the shape or '
          + 'fix the value; do not let it pass.');
      } else {
        bad++;
        console.log('DIFFERENT    ' + product + ': ' + label + ' - ' + r.why + ': ' + r.ka + ' against ' + r.kb
          + ' ("' + a + '" against "' + b + '"). Two things of different kinds cannot decide one question.');
      }
    }
  }
  console.log('');
  console.log('like-with-like: ' + compared + ' comparison(s) classified, ' + bad + ' of different kinds, '
    + unclassified + ' unclassifiable, across ' + products_seen + ' product(s)');
  if (!compared && !unclassified) {
    console.log('COULD-NOT-RUN: no comparison was classified, so this says nothing about any product');
    return 3;
  }
  if (bad || unclassified) {
    console.log('FAIL: ' + (bad + unclassified) + ' comparison(s) cannot decide the question they are used for');
    return 1;
  }
  console.log('PASS: every comparison in this tree is between two things of the same kind');
  return 0;
}

/* The stub tree. It lives here, in the checker's own directory, and never in another lane's product: a fixture
 * planted in a real product is a fixture that ships. The three shapes main named are the required cases, and
 * the fourth is the one nobody named - a value this checker cannot classify - because a scan that only flags
 * known-bad pairs is green over the shape that bites. */
function selfTest() {
  const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'lwl-'));
  const put = (product, file, value) => {
    fs.mkdirSync(path.join(tmp, product), { recursive: true });
    fs.writeFileSync(path.join(tmp, product, file), value + '\n');
  };
  const cmp = (product, lines) => put(product, 'compare.txt', lines.join('\n'));

  // 1. ORION ISO: the release's digest compared against its tag.
  put('orion-iso', 'release-digest.txt', 'a'.repeat(64));
  put('orion-iso', 'release-tag.txt', 'orion-iso-v0.5.1');
  cmp('orion-iso', ['release-digest.txt release-tag.txt the ISO the download page offers']);

  // 2. CORTEX: an 8-hex id in the identity document against a 16-hex fingerprint on the site.
  put('cortex', 'identity-build.txt', 'v1c5d0f4');
  put('cortex', 'site-build.txt', 'v1c5d0f4a9b3e221');
  cmp('cortex', ['identity-build.txt site-build.txt the build the app packages']);

  // 3. ORION web: the web digest compared against the web tag.
  put('orion-web', 'web-digest.txt', 'b'.repeat(64));
  put('orion-web', 'web-tag.txt', 'orion-web-v562');
  cmp('orion-web', ['web-digest.txt web-tag.txt the build the site serves']);

  // 4. The fourth shape: a value nobody classified. This must be a finding, not a pass.
  put('fourth-shape', 'identity-build.txt', 'build from Tuesday');
  put('fourth-shape', 'site-build.txt', 'build from Tuesday');
  cmp('fourth-shape', ['identity-build.txt site-build.txt whatever this is']);

  // 5. A control: a pair that IS like with like, so the suite proves it is not simply red on everything.
  put('control', 'identity-build.txt', 'vf27fe9f');
  put('control', 'site-build.txt', 'vf27fe9f');
  cmp('control', ['identity-build.txt site-build.txt the build the app packages']);

  let passed = 0, failed = 0;
  const caseRun = (name, wantRc, wantWords, only) => {
    const out = [];
    const rc = (() => {
      const oldLog = console.log;
      console.log = (m) => out.push(String(m));
      try { return runTree(tmp, only || null); } finally { console.log = oldLog; }
    })();
    const text = out.join('\n');
    const missing = wantWords.filter((w) => !text.includes(w));
    if (rc === wantRc && !missing.length) { passed++; console.log('selftest ok: ' + name); }
    else {
      failed++;
      console.log('selftest FAIL: ' + name + ' (wanted exit ' + wantRc + ' and ' + JSON.stringify(wantWords)
        + ', got exit ' + rc + ', missing ' + JSON.stringify(missing) + ')');
      out.slice(-4).forEach((l) => console.log('    ' + l));
    }
  };

  // Each of the three shapes main named is its own case, so a suite that caught two of them and missed one
  // could not pass by accident.
  // The tag and the stamp are the same shape to a regex, and that is fine: what matters is that neither is a
  // digest. The expectation is the digest side, not the other side's name.
  caseRun('ORION ISO: a digest compared against a release tag', 1, ['orion-iso', 'DIFFERENT', 'sha256 against'], 'orion-iso');
  caseRun('CORTEX: an 8-hex id compared against a 16-hex fingerprint', 1, ['fingerprints of different lengths'], 'cortex');
  caseRun('ORION web: a digest compared against a web stamp', 1, ['orion-web', 'sha256 against'], 'orion-web');
  caseRun('the fourth shape: a value this checker cannot classify', 1, ['UNCLASSIFIABLE', 'fourth-shape'], 'fourth-shape');
  caseRun('a control: a pair that IS like with like passes', 0, ['PASS'], 'control');
  caseRun('the whole tree: every finding, and the control still passes', 1,
    ['orion-iso', 'cortex', 'orion-web', 'fourth-shape', 'same kind    control'], null);

  // The suite proves itself: with the refusal turned into a pass, the same tree must come back green - which
  // means the cases above are testing the refusal and not something else.
  const src = fs.readFileSync(new URL(import.meta.url).pathname, 'utf8');
  const neutered = path.join(tmp, '..', 'lwl-neutered-' + process.pid + '.mjs');
  const patched = src.replace('if (bad || unclassified) {', 'if (false) {');
  if (patched === src) {
    failed++; console.log('selftest FAIL: the refusal could not be taken out, so the suite cannot prove it tests it');
  } else {
    fs.writeFileSync(neutered, patched);
    const r = spawnSync(process.execPath, [neutered, '--tree', tmp], { encoding: 'utf8' });
    if (r.status === 0) { passed++; console.log('selftest ok: with the refusal removed the same tree passes, so the cases test the refusal'); }
    else { failed++; console.log('selftest FAIL: with the refusal removed the tree still failed (exit ' + r.status + ')'); }
    try { fs.unlinkSync(neutered); } catch (e) {}
  }

  // And the control on its own must pass: a checker red on everything is not a checker.
  const controlOnly = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'lwl-c-'));
  fs.cpSync(path.join(tmp, 'control'), path.join(controlOnly, 'control'), { recursive: true });
  const rcControl = (() => {
    const oldLog = console.log; console.log = () => {};
    try { return runTree(controlOnly, null); } finally { console.log = oldLog; }
  })();
  if (rcControl === 0) { passed++; console.log('selftest ok: a like-with-like pair passes, so the checker is not red on everything'); }
  else { failed++; console.log('selftest FAIL: a like-with-like pair did not pass (exit ' + rcControl + ')'); }

  fs.rmSync(tmp, { recursive: true, force: true });
  fs.rmSync(controlOnly, { recursive: true, force: true });
  console.log('');
  if (!failed) { console.log('PASS self-test: ' + passed + ' cases, and the suite passes its own tree when the refusal is removed'); process.exit(0); }
  console.log('FAIL self-test: ' + failed + ' case(s) wrong'); process.exit(1);
}

const args = process.argv.slice(2);
const argOf = (name) => { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : null; };

if (args.includes('--self-test')) {
  selfTest();
} else {
  const tree = argOf('tree');
  if (!tree) { console.log('usage: like-with-like.mjs --tree DIR [--only PRODUCT]   |   --self-test'); process.exit(2); }
  process.exit(runTree(tree, argOf('only')));
}
