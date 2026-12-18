#!/usr/bin/env node
/* Every surface entry must say how its build can be read, and where its deployments are recorded.
 *
 * WHY. tools/ci/surfaces.json is the list this fleet's provenance check audits, and an entry that says nothing
 * about how its build is read does not fail at the audit - it fails as "could not read the host", which reads like
 * Cloudflare having a bad day. Measured 2026-12-18: majlis sat in every table that way while its own entry already
 * carried doc_required and a note explaining that every path answers the app's HTML. The declaration was right and
 * the audit was calling it a host failure. The same shape the parent named on the record side: a surface that
 * cannot be read is a declaration defect, and it has to fail where somebody can fix it.
 *
 * THE TWO QUESTIONS, per entry:
 *   1. how is its build read?  a non-empty doc (a document the host serves), OR a non-empty doc_required (the
 *      document the host must serve before it can be attributed) with a note saying why it serves none today.
 *   2. where are its deployments recorded?  a non-empty repo, and either a workflow that writes the line,
 *      records_itself, or an unverified allowance naming who accepted it and until when.
 *
 * usage: node tools/ci/lint-surface-declarations.mjs [path]
 *        node tools/ci/lint-surface-declarations.mjs --self-test
 * exit:  0 every entry declares both | 1 an entry does not | 3 could not run
 */
import { readFileSync } from 'node:fs';

const args = process.argv.slice(2);

function judge(entry) {
  const out = [];
  const s = entry && entry.surface ? entry.surface : '(an entry with no surface name)';
  if (!entry || typeof entry !== 'object') return [`${s}: not an object, so nothing about it can be declared`];
  if (!String(entry.surface || '').trim()) out.push('an entry with no surface name cannot be named in a failure, so nobody can fix it');
  if (!String(entry.repo || '').trim()) out.push(`${s}: no repo - the check follows the surface's declared repository to read its record, and an entry that names none cannot be audited`);
  /* A Pages surface is read through its project's deployment list, so naming the project IS how its build is read.
     Only a surface with no project - a Worker - needs a document, because there is no deployment list to ask. */
  const doc = String(entry.doc || '').trim();
  const required = String(entry.doc_required || '').trim();
  const project = String(entry.project || '').trim();
  if (!project && !doc && !required) {
    out.push(`${s}: has no project and no doc, so nothing says how its build can be read - a Worker needs doc (the document it serves) or doc_required (the document it must serve)`);
  }
  if (!doc && required && !String(entry._doc_required_note || entry._note || '').trim()) {
    out.push(`${s}: declares doc_required and no note saying why the host serves no document yet, so the requirement cannot be told from a wish`);
  }
  const writes = String(entry.workflow || '').trim() || entry.records_itself === true || String(entry.recorded_by || '').trim();
  const allowed = String(entry.unverified_accepted_by || '').trim() && String(entry.unverified_until || '').trim();
  if (!writes && !allowed) {
    out.push(`${s}: says nothing about where its deployments are recorded - name the workflow that writes the line, set records_itself with a why, set recorded_by to a sentence naming what writes it, or declare who accepted an unverified surface and until when`);
  }
  if (String(entry.unverified_accepted_by || '').trim() && !String(entry.unverified_until || '').trim()) {
    out.push(`${s}: names who accepted it and no date - an allowance with no expiry is a blind spot with a name`);
  }
  return out;
}

function selfTest() {
  let bad = 0;
  const case_ = (name, entry, wantProblems) => {
    const got = judge(entry).length;
    const ok = wantProblems === 0 ? got === 0 : got > 0;
    if (!ok) { bad++; console.log(`FAIL ${name}: expected ${wantProblems === 0 ? 'no problems' : 'a problem'}, got ${got}`); }
    else console.log(`ok   ${name}`);
  };
  case_('a complete entry passes', { surface: 'a', repo: 'o/r', workflow: 'w.yml', doc: 'https://h/version.json' }, 0);
  case_('records_itself passes without a workflow', { surface: 'b', repo: 'o/r', records_itself: true, doc: 'https://h/version.json' }, 0);
  case_('doc_required with a note passes', { surface: 'c', repo: 'o/r', doc_required: 'https://h/version.json', _doc_required_note: 'serves no document yet', recorded_by: 'hand upload, no run' }, 0);
  case_('an entry that says nothing about reading its build fails', { surface: 'd', repo: 'o/r', workflow: 'w.yml' }, 1);
  case_('doc_required with no note fails', { surface: 'e', repo: 'o/r', doc_required: 'https://h/v.json', workflow: 'w.yml' }, 1);
  case_('no repo fails', { surface: 'f', workflow: 'w.yml', doc: 'https://h/v.json' }, 1);
  case_('a Pages surface with a project needs no doc', { surface: 'j', repo: 'o/r', project: 'p', workflow: 'w.yml' }, 0);
  case_('a Worker with no project and no doc fails', { surface: 'k', repo: 'o/r', kind: 'worker', workflow: 'w.yml' }, 1);
  case_('recorded_by is a declaration too', { surface: 'l', repo: 'o/r', project: 'p', recorded_by: 'the clock in another repository' }, 0);
  case_('nothing about where the record is fails', { surface: 'g', repo: 'o/r', doc: 'https://h/v.json' }, 1);
  case_('an allowance with no date fails', { surface: 'h', repo: 'o/r', doc: 'https://h/v.json', unverified_accepted_by: 'someone' }, 1);
  case_('an allowance with a date passes', { surface: 'i', repo: 'o/r', doc: 'https://h/v.json', unverified_accepted_by: 'someone', unverified_until: '2026-12-24' }, 0);
  /* Both directions on the real file, which is the one that matters: the tree's own declaration must pass. */
  try {
    const real = JSON.parse(readFileSync(new URL('./surfaces.json', import.meta.url), 'utf8'));
    const list = real.surfaces || [];
    const problems = list.flatMap(judge);
    if (problems.length) { bad++; console.log(`FAIL the tree's own surfaces.json has ${problems.length} problem(s):`); for (const p of problems) console.log('   ' + p); }
    else console.log(`ok   the tree's own surfaces.json declares all ${list.length} entries`);
  } catch (e) {
    bad++; console.log(`FAIL the tree's own surfaces.json could not be read: ${e.message}`);
  }
  console.log(bad ? `self-test: ${bad} case(s) wrong` : 'self-test: every case behaved');
  return bad ? 1 : 0;
}

if (args.includes('--self-test')) process.exit(selfTest());

const path = args[0] || new URL('./surfaces.json', import.meta.url).pathname;
let doc;
try { doc = JSON.parse(readFileSync(path, 'utf8')); }
catch (e) { console.log(`COULD-NOT-RUN: ${path} could not be read (${e.message}), so nothing was checked`); process.exit(3); }
const list = doc.surfaces;
if (!Array.isArray(list) || !list.length) { console.log(`COULD-NOT-RUN: ${path} declares no surfaces, so there is nothing to check`); process.exit(3); }
const problems = list.flatMap(judge);
for (const p of problems) console.log(`FAIL: ${p}`);
if (problems.length) {
  console.log(`\n${problems.length} problem(s) over ${list.length} surface(s). An entry that cannot say how its build is read or where its record is written is refused here, at the declaration, rather than reported as an unreadable host at audit time.`);
  process.exit(1);
}
console.log(`surface declarations: ${list.length} entries, each says how its build is read and where its deployments are recorded`);
