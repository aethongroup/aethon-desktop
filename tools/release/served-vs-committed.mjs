#!/usr/bin/env node
/* Does the site serve the tree this repository commits?
 *
 * Two surfaces drifted on 2026-12-14 and nothing said so. CORTEX served a deployment of a legacy clone
 * (build 20261214185241, 154 manifest files) while the committed tree derived vd19f94d and listed 268.
 * Al-Mahdy served a working tree that existed in no branch at all, with an id derived from bytes nobody had
 * committed. Both read green, because every check compared the live site to itself.
 *
 * So: for every product that declares a site and a committed web tree, derive the id from the tree, read the
 * id the site publishes, and say whether they are the same bytes. Per product, one line each, and a product
 * that cannot be measured says so out loud instead of being left out of the count.
 *
 * A product whose web tree lives in another repository cannot be derived here, and a green from another run
 * about another tree is not a measurement of this one - that is the shape that let a wrap row compare two
 * things that were both behind. So for a product that declares a pin, the row reads the document the
 * product publishes: it names the commit its tree came from, and this repository pins the commit it means
 * to ship. The row passes only when those are the same commit, and it prints the repository and the commit
 * either way. A pin that has moved ahead of its measurement reads NOT MEASURED with both commits shown,
 * never PASS, so a pin that moved without a build behind it is visible in the row instead of being covered
 * by an old green.
 *
 * Exit 0 every measured product matches, 1 drift, 3 nothing could be measured.
 */
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import { readFileSync, existsSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
/* A child that failed says how it ended as well as what it printed: a build-id.py that exits 2 with nothing
   on either stream used to be reported here as a derivation that returned no id, which reads as a product
   problem rather than a broken call. */
import { whyFailed } from '../ci/child-failure.mjs';
import { freshRead } from './fresh-read.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..', '..');
const products = JSON.parse(readFileSync(path.join(here, 'products.json'), 'utf8'));

/* THE REGISTRY IS READ, OR IT IS NOT A REGISTRY. tools/release/web-builds.json names, per host, the document to
   fetch and which fields carry the version, the build and the commit. Until 2026-12-25 nothing in the tree read
   it: this file asked for `doc.hubCommit || doc.commit` by name, so the registry looked like the source of truth
   and drove nothing, and a value changed in it changed nothing anybody sees. It is read here, matched to a
   product by host, and the field it names is the field this check reads. A row that names a field the document
   does not carry says so rather than falling back to a name the registry did not choose. */
const registryPath = path.join(here, 'web-builds.json');
/* READ, NOT DEFAULTED. With no registry every host is unmatched, every row says the registry names no row for
   it, and the check reports a fleet of gaps it invented. A registry that is there but carries no builds is the
   same defect one step later, so both stop the run. */
export function loadRegistry(file) {
  if (!existsSync(file)) {
    console.log(`NOT RUN: the build registry was not read: ${file} does not exist, so no row could be matched to a host`);
    return null;
  }
  const doc = JSON.parse(readFileSync(file, 'utf8'));
  if (!doc || typeof doc.builds !== 'object' || !Object.keys(doc.builds).length) {
    console.log(`NOT RUN: the build registry at ${file} carries no builds, so no row could be matched to a host`);
    return null;
  }
  return doc.builds;
}

/* A SELF-TEST FOR THE STOP ITSELF: a registry that is missing, and one that is there but empty, must both end
   the run naming the file rather than leaving every host unmatched and reporting gaps the check invented. */
if (process.argv.includes('--self-test')) {
  let out = '';
  const say = console.log;
  console.log = (...a) => { out += a.join(' ') + '\n'; };
  let pass = 0, fail = 0;
  const check = (name, ok, detail) => {
    if (ok) { pass++; say('PASS: ' + name); } else { fail++; say('FAIL: ' + name + (detail ? ' - ' + detail : '')); }
  };
  const missing = loadRegistry(path.join(os.tmpdir(), 'no-such-registry-' + process.pid, 'web-builds.json'));
  check('a missing registry stops instead of matching no host', missing === null, String(missing));
  check('and names the file it could not read',
    /build registry was not read/.test(out) && /web-builds\.json/.test(out), out.trim().slice(0, 240));
  out = '';
  const dir = mkdtempSync(path.join(os.tmpdir(), 'svc-'));
  const emptyPath = path.join(dir, 'web-builds.json');
  writeFileSync(emptyPath, JSON.stringify({ builds: {} }));
  const empty = loadRegistry(emptyPath);
  check('a registry with no builds stops too', empty === null, String(empty));
  check('and says that is why', /carries no builds/.test(out), out.trim().slice(0, 240));
  rmSync(dir, { recursive: true, force: true });
  console.log = say;
  say(`served-vs-committed self-test: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}

const registry = loadRegistry(registryPath);
if (!registry) process.exit(3);
const norm = (u) => String(u || '').trim().replace(/\/+$/, '').toLowerCase();
const registryByHost = new Map(Object.entries(registry).map(([k, v]) => [norm(v && v.host), { key: k, ...v }]));
/* A dotted path, because a registry row may name a nested field: the hub's version is "offered.android". */
const fieldOf = (doc, dotted) => String(dotted || '').split('.').filter(Boolean)
  .reduce((acc, k) => (acc && typeof acc === 'object' ? acc[k] : undefined), doc);

/* A product this check cannot measure is a fact to be recorded, not a third state that reads like a pass.
   The gaps file names each one with where its tree actually lives; a product that is NOT MEASURED and is
   not listed there fails, and a line that is no longer true is reported so it gets removed. */
const gapsPath = path.join(here, 'served-vs-committed.gaps.txt');
const gaps = new Map();
if (existsSync(gapsPath)) {
  for (const line of readFileSync(gapsPath, 'utf8').split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const [name, ...rest] = line.split('\t');
    if (name && rest.length) gaps.set(name.trim(), rest.join('\t').trim());
  }
}
const rows = [];
const derive = (product, dir) => {
  try {
    return { id: execFileSync('python3', [path.join(here, 'build-id.py'), product, '--from-tree', dir], { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(), why: '' };
  } catch (e) {
    return { id: '', why: whyFailed(e) };
  }
};
/* These two reads feed every comparison below, and a comparison against a copy nobody revalidated is not a
   comparison - so they go through the one rule for reading a live document (fresh-read.mjs), which busts the
   URL as well as asking the client and the intermediary not to keep it. */
/* The document a product publishes about the tree it packaged. It names the commit, which is the part that
   can be compared with a pin; the id it also carries is a hash of bytes this checkout does not have. */
const buildDoc = async (site) => {
  try {
    const r = await freshRead(site.replace(/\/+$/, '') + '/build.json');
    if (!r.ok) return { doc: null, why: 'HTTP ' + r.status + ' from ' + site + '/build.json' };
    const j = await r.json();
    return { doc: j, why: '' };
  } catch (e) {
    return { doc: null, why: 'could not read ' + site + '/build.json: ' + e.message };
  }
};
const served = async (site) => {
  try {
    const r = await freshRead(site.replace(/\/+$/, '') + '/version.json');
    if (!r.ok) return { id: '', why: 'HTTP ' + r.status + ' from ' + site + '/version.json' };
    const j = await r.json();
    const id = j.id || j.build || '';
    return id ? { id: String(id), why: '' } : { id: '', why: 'version.json carries no id and no build' };
  } catch (e) {
    return { id: '', why: 'could not read ' + site + '/version.json: ' + e.message };
  }
};

for (const [name, p] of Object.entries(products)) {
  if (name.startsWith('_') || !p || typeof p !== 'object') continue;
  const site = p.site || (p.web && p.web.site) || '';
  const dir = ((p.web && p.web.build && p.web.build.served) || [])[0] || '';
  if (!site && !dir) continue;                       // not a web surface
  if (!site) { rows.push({ name, verdict: 'NOT MEASURED', why: 'no site declared in products.json', derived: '', served: '' }); continue; }
  if (!dir) { rows.push({ name, verdict: 'NOT MEASURED', why: 'no committed web tree declared (web.build.served is empty)', derived: '', served: '' }); continue; }
  const pinRel = (p.web && p.web.build && p.web.build.pin) || '';
  if (pinRel) {
    /* A pinned product: its tree is another repository's, so nothing here can derive it. Compare the
       published commit with the pin and print both, whichever way it goes. */
    let pinned = '';
    try { pinned = readFileSync(path.join(repo, pinRel), 'utf8').trim(); } catch (e) { pinned = ''; }
    const b = await buildDoc(site);
    if (!pinned) rows.push({ name, verdict: 'NOT MEASURED', why: `pin file ${pinRel} is missing, so there is nothing to compare the published tree against`, derived: '', served: '' });
    else if (!b.doc) rows.push({ name, verdict: 'NOT MEASURED', why: `pin ${pinned.slice(0, 9)}; ${b.why}`, derived: pinned.slice(0, 9), served: '' });
    else {
      /* WHICH FIELD IS READ COMES FROM THE REGISTRY when it names this host. build_field first (the field the
         fleet answers "which build are you running" with), then commit_field, then the shape this file used
         before there was a registry - hubCommit then commit - so a host nobody registered still measures. */
      const row = registryByHost.get(norm(site));
      let measured = '';
      let readFrom = '';
      if (row && row.build_field) {
        const v = String(fieldOf(b.doc, row.build_field) || '').trim();
        if (v) { measured = v; readFrom = row.build_field; }
        else { readFrom = `${row.build_field} (named by web-builds.json row "${row.key}" and absent from the document)`; }
      }
      if (!measured && row && row.commit_field) {
        const v = String(fieldOf(b.doc, row.commit_field) || '').trim();
        if (v) { measured = v; readFrom = row.commit_field; }
      }
      if (!measured) {
        measured = String(b.doc.hubCommit || b.doc.commit || '').trim();
        if (measured) readFrom = 'hubCommit/commit, the default for a host no registry row names';
      }
      /* hubCommit is the commit of the product's own tree, so the repository named beside it is the owner
         the product declares, not build.json's `repository` (which names where the route document was made). */
      const repoName = (p.web && p.web.build && p.web.build.owner) || b.doc.repository || 'an unnamed repository';
      const at = b.doc.generated ? ` at ${b.doc.generated}` : '';
      const tag = b.doc.tag ? ` (${b.doc.tag})` : '';
      if (measured && measured === pinned) {
        rows.push({ name, verdict: 'PINNED', why: `${repoName} @ ${measured}${tag}${at}, the commit the pin names (read from ${readFrom})`, derived: measured.slice(0, 9), served: '' });
      } else if (measured) {
        rows.push({ name, verdict: 'NOT MEASURED', why: `pin ${pinned.slice(0, 9)} but the last measurement is ${repoName} @ ${measured}${tag}${at} - the pin moved and nothing has measured the new commit`, derived: pinned.slice(0, 9), served: '' });
      } else {
        rows.push({ name, verdict: 'NOT MEASURED', why: `pin ${pinned.slice(0, 9)} and ${site}/build.json names no commit, so the published tree cannot be tied to the pin`, derived: pinned.slice(0, 9), served: '' });
      }
    }
    continue;
  }
  const d = derive(name, dir);
  const s = await served(site);
  if (!d.id) rows.push({ name, verdict: 'NOT MEASURED', why: 'derivation: ' + d.why.trim().split('\n').pop().slice(0, 120), derived: '', served: s.id });
  else if (!s.id) rows.push({ name, verdict: 'NOT MEASURED', why: s.why, derived: d.id, served: '' });
  else rows.push({ name, verdict: d.id === s.id ? 'MATCH' : 'DRIFT', why: '', derived: d.id, served: s.id });
}

/* Fold the gaps file in: known gaps stay named, and anything else that cannot be measured is a failure. */
for (const r of rows) {
  if (r.verdict !== 'NOT MEASURED') continue;
  if (gaps.has(r.name)) { r.verdict = 'KNOWN GAP'; r.why = gaps.get(r.name); }
  else r.verdict = 'UNEXPECTED GAP';
}
const stale = [];
for (const name of gaps.keys()) {
  const row = rows.find((r) => r.name === name);
  if (row && row.verdict !== 'KNOWN GAP') stale.push(name);
}
const w = Math.max(...rows.map((r) => r.name.length), 7);
for (const r of rows) {
  console.log(`${r.name.padEnd(w)}  ${r.verdict.padEnd(12)}  committed ${(r.derived || '-').padEnd(9)}  served ${(r.served || '-').padEnd(16)}${r.why ? '  ' + r.why : ''}`);
}
const measured = rows.filter((r) => r.verdict === 'MATCH' || r.verdict === 'DRIFT' || r.verdict === 'PINNED');
const drift = rows.filter((r) => r.verdict === 'DRIFT');
const known = rows.filter((r) => r.verdict === 'KNOWN GAP');
const unexpected = rows.filter((r) => r.verdict === 'UNEXPECTED GAP');
console.log(`\n${measured.length} measured, ${drift.length} drifted, ${known.length} known gap(s), ${unexpected.length} unexpected gap(s)`);
if (stale.length) console.log('STALE GAP: ' + stale.join(', ') + ' is listed in served-vs-committed.gaps.txt but is measurable now - remove the line');
if (!measured.length) { console.log('NOT RUN: no product could be measured, so this says nothing about any surface'); process.exit(3); }
if (unexpected.length) { console.log('UNEXPECTED GAP: ' + unexpected.map((r) => r.name).join(', ') + ' cannot be measured and the gaps file does not say why - that is a blind spot, not a pass'); process.exit(1); }
if (drift.length) { console.log('DRIFT: ' + drift.map((r) => r.name).join(', ') + ' serve bytes this repository does not commit'); process.exit(1); }
if (stale.length) process.exit(1);
console.log('every measured surface serves the tree this repository commits, and every gap is named with where its tree lives');
