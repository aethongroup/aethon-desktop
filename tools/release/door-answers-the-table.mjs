#!/usr/bin/env node
// Does the live host answer the doors the way THIS generation's table would?
//
// WHY THIS EXISTS. downloads-page decides whether there is anything to publish by comparing the live feed
// to the generation's feed. The /gh door transform lives in _redirects, not in the feed, so a change to the
// table alone was invisible to that comparison: measured 2026-12-22, the transform that makes every download
// door a static redirect to github.com landed on main (ffa93a5) and the generation was skipped as "nothing
// to publish" while every door still 302'd into the Worker that was answering 1027.
//
// The host does not serve /_redirects (it answers 404 - measured, not assumed), so the table cannot be read
// from outside. What CAN be read is its effect: one door, asked once. If this generation's table carries the
// transform, the door must answer a redirect to github.com; if it answers the Worker instead, the table is
// not live and this generation has something to publish.
//
//   door-answers-the-table.mjs --table downloads/_redirects --site https://datum-dl.pages.dev \
//       --row <owner>/<repo>/<tag>/<file>
//   door-answers-the-table.mjs --self-test
import fs from 'node:fs';

const arg = (n, d = null) => { const i = process.argv.indexOf(`--${n}`); return i > -1 ? process.argv[i + 1] : d; };
const TRANSFORM = /^\/gh\/:owner\/:repo\/:tag\/:file\s+(\S+)/m;

/* The decision, pure, so the fixture can hold it without a network. */
export function verdict({ table, liveLocation }) {
  const m = TRANSFORM.exec(table || '');
  if (!m) return { run: null, why: 'this generation writes no /gh transform, so its table says nothing about the doors' };
  const target = m[1];
  if (!liveLocation) return { run: true, why: 'the table carries a /gh transform and the live door answered no Location at all, so the doors are not being served by it' };
  // The transform lands the door on the row's own url. The Worker door lands it on the Worker's host.
  const landsOnGitHub = /^https:\/\/github\.com\//i.test(liveLocation);
  const transformLandsOnGitHub = /^https:\/\/github\.com\//i.test(target);
  if (transformLandsOnGitHub && !landsOnGitHub) {
    return { run: true, why: `the table sends /gh to github.com and the live door answers ${liveLocation}, so the table is not live` };
  }
  if (transformLandsOnGitHub && landsOnGitHub) {
    return { run: null, why: 'the live door already answers github.com, which is what this generation\'s table would do' };
  }
  return { run: null, why: 'this generation\'s transform does not land on github.com, so the door\'s answer cannot distinguish the two tables' };
}

/* THE DOOR ASKED MUST BE ONE A PERSON COULD CLICK. The caller derives it from the page's own anchors, not
   from a convenient row, because a door nobody downloads can answer the table while every real one does not.
   Cache-busted: a redirect the edge cached would report the table as it was when that door was last asked,
   which is the same defect as reading a stale document and calling it today's answer. */
async function ask(site, row) {
  const url = `${site}/gh/${row}${row.includes('?') ? '&' : '?'}t=${Date.now()}`;
  const res = await fetch(url, { method: 'HEAD', redirect: 'manual', headers: { 'user-agent': 'aethon-door-table-check/1' } });
  return { url, status: res.status, location: res.headers.get('location') || '' };
}

function selfTest() {
  let pass = 0; const total = [];
  const t = (name, cond) => { total.push(name); if (cond) pass++; else console.log(`FAIL: ${name}`); };
  const table = '/gh/:owner/:repo/:tag/:file https://github.com/:owner/:repo/releases/download/:tag/:file 302\n';
  const noTransform = '/gh/* https://aethon-dl.aethongroup.workers.dev/gh/:splat 302\n';
  // THE MEASURED CASE: the tree's only difference is that one line, and the live door still answers the Worker.
  t('a table whose only change is the /gh transform generates, because the live door still answers the Worker',
    verdict({ table, liveLocation: 'https://aethon-dl.aethongroup.workers.dev/gh/a/b/c/d' }).run === true);
  // THE INVERSE: the same table, already live. Skipping that is correct and must stay.
  t('the same table already live says nothing to publish',
    verdict({ table, liveLocation: 'https://github.com/a/b/releases/download/c/d' }).run === null);
  t('a door that answers nothing is a reason to generate, not a pass',
    verdict({ table, liveLocation: '' }).run === true);
  t('a table with no transform says nothing about the doors either way',
    verdict({ table: noTransform, liveLocation: 'https://aethon-dl.aethongroup.workers.dev/gh/a/b/c/d' }).run === null);
  const s = verdict({ table, liveLocation: 'https://aethon-dl.aethongroup.workers.dev/gh/a/b/c/d' });
  t('the reason names the answer it saw, so a red can be acted on', /aethon-dl/.test(s.why));
  console.log(`door-answers-the-table: ${pass}/${total.length} - a table-only change generates, an already-live table does not, and no transform claims nothing`);
  return pass === total.length ? 0 : 1;
}

if (process.argv.includes('--self-test')) process.exit(selfTest());

const tablePath = arg('table'), site = arg('site'), row = arg('row');
if (!tablePath || !site || !row) { console.error('usage: door-answers-the-table.mjs --table FILE --site URL --row owner/repo/tag/file | --self-test'); process.exit(2); }
let table = '';
try { table = fs.readFileSync(tablePath, 'utf8'); } catch (e) {
  console.error(`COULD-NOT-RUN: ${tablePath} could not be read (${e.message}), so whether the doors answer this table was not established`);
  process.exit(3);
}
let asked;
try { asked = await ask(site, row); } catch (e) { asked = { url: `${site}/gh/${row}`, status: 0, location: '' }; }
const v = verdict({ table, liveLocation: asked.location });
// THE ROW RECORDS THE DOOR AND ITS ANSWER, so the number has a domain: which door was asked, what it
// answered, and where it pointed.
console.log(`door asked: ${asked.url} -> HTTP ${asked.status || 'no answer'}${asked.location ? ' location ' + asked.location : ''}`);
console.log(`doors: ${v.why}`);
console.log(v.run === true ? 'table-not-live' : 'table-live-or-silent');
process.exit(v.run === true ? 1 : 0);
