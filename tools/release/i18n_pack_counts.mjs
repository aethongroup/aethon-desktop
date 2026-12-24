#!/usr/bin/env node
/* A pack that was complete and is now short by 24 is a different event from a pack that was never complete.
 *
 * Only the first means something changed, and only the first is worth waking someone for. This keeps one
 * number per pack - how many keys it carries - and reports the packs whose number fell since the last run, so
 * a drop is visible by name instead of being averaged into a "101 packs short" that reads the same every day.
 *
 * A drop is not automatically wrong: 9e9424ba deleted five obsolete keys from the source on purpose, and every
 * pack that followed the source lost five. The report says which packs fell and by how much; whether that was
 * intended is a question for the commit that did it, which the reader can look up.
 *
 *   node tools/release/i18n_pack_counts.mjs            # compare with the record, print the movement
 *   node tools/release/i18n_pack_counts.mjs --write    # record today's counts
 */
import fs from 'node:fs';

const REC = 'tools/release/i18n-pack-counts.json';
const WRITE = process.argv.includes('--write');
const DIR = 'lucid-web/i18n';

function parsePack(text) {
  const a = /window\.[A-Za-z_$][\w$]*\s*\[\s*["'][^"']+["']\s*\]\s*=/.exec(text);
  const st = a ? text.indexOf('{', a.index + a[0].length) : -1;
  if (st < 0) return null;
  let e = -1, d = 0, q = false, es = false;
  for (let i = st; i < text.length; i++) { const c = text[i]; if (q) { if (es) es = false; else if (c === '\\') es = true; else if (c === '"') q = false; continue; } if (c === '"') q = true; else if (c === '{') d++; else if (c === '}') { d--; if (d === 0) { e = i; break; } } }
  try { return JSON.parse(text.slice(st, e + 1)); } catch (err) { return null; }
}

/* _-prefixed keys are metadata (_meta), not interface keys: counting them would raise every pack by one
   and let a pack that lost a real key still read as unchanged. */
const isMeta = (k) => k.charAt(0) === '_';
const countKeys = (map) => Object.keys(map).filter((k) => !isMeta(k)).length;

/* Run: node tools/release/i18n_pack_counts.mjs --selftest */
if (process.argv.includes('--selftest')) {
  const withMeta = countKeys({ 'Download': 'X', 'Save': 'Y', _meta: { machine: 'x' } });
  const onlyMeta = countKeys({ _meta: {} });
  const lostOne = countKeys({ 'Download': 'X', _meta: { machine: 'x' } });
  const cases = [
    ['metadata is not counted as a key', withMeta, 2],
    ['a pack carrying only metadata counts zero', onlyMeta, 0],
    ['a real key that went missing still moves the count', lostOne, 1],
  ];
  let bad = 0;
  for (const [name, got, want] of cases) {
    const ok = got === want;
    console.log((ok ? '  ok   ' : 'FAIL ') + name + ' - got ' + JSON.stringify(got) + ', expected ' + JSON.stringify(want));
    if (!ok) bad++;
  }
  if (bad) { console.log(bad + ' self-check(s) failed'); process.exit(1); }
  console.log('self-check passed: the ratchet counts interface keys, so metadata cannot mask a key loss');
  process.exit(0);
}

const counts = {};
for (const f of fs.readdirSync(DIR).filter((f) => f.endsWith('.js') && !['en.js', 'folder-seeds.js'].includes(f))) {
  const map = parsePack(fs.readFileSync(DIR + '/' + f, 'utf8'));
  if (map) counts[f.replace(/\.js$/, '')] = countKeys(map);
}

/* Absent, this comparison has nothing to compare against - so it stops as a could-not-run rather than exiting 0
   having measured nothing, and it names the file either way. */
let prior = null;
if (!fs.existsSync(REC)) {
  console.log(`note: no record at ${REC} yet, so there is nothing to compare these counts against`);
} else {
  prior = JSON.parse(fs.readFileSync(REC, 'utf8')).packs || {};
}
if (!prior) {
  if (WRITE) {
    fs.writeFileSync(REC, JSON.stringify({ why: 'Key count per pack, so a pack that went backwards is a named event rather than part of a total. A drop is not automatically wrong: a commit that deletes obsolete keys from the source takes them out of every pack on purpose.', measured: new Date().toISOString().slice(0, 10), packs: counts }, null, 1) + '\n');
    console.log(`recorded ${Object.keys(counts).length} pack(s) for the first time`);
  } else {
    /* Exiting 0 having compared nothing is the half of the defect this rule is about: the run reads as a pass
       and the packs went backwards unmeasured. So it stops as a could-not-run and says which file it needs. */
    console.log(`COULD-NOT-RUN: no record at ${REC}, so no pack was compared against its last count. Run with --write to start one.`);
    process.exit(3);
  }
  process.exit(0);
}

const fell = [], rose = [], added = [], gone = [];
for (const [code, n] of Object.entries(counts)) {
  if (!(code in prior)) { added.push(code); continue; }
  if (n < prior[code]) fell.push({ code, from: prior[code], to: n });
  else if (n > prior[code]) rose.push({ code, from: prior[code], to: n });
}
for (const code of Object.keys(prior)) if (!(code in counts)) gone.push(code);

console.log(`packs: ${Object.keys(counts).length}; fell ${fell.length}, rose ${rose.length}, new ${added.length}, gone ${gone.length}`);
for (const f of fell) console.log(`  FELL   ${f.code}  ${f.from} -> ${f.to}  (-${f.from - f.to})`);
for (const r of rose.slice(0, 10)) console.log(`  rose   ${r.code}  ${r.from} -> ${r.to}`);
if (added.length) console.log(`  new    ${added.join(' ')}`);
if (gone.length) console.log(`  gone   ${gone.join(' ')}`);

if (WRITE) {
  fs.writeFileSync(REC, JSON.stringify({ why: 'Key count per pack, so a pack that went backwards is a named event rather than part of a total. A drop is not automatically wrong: a commit that deletes obsolete keys from the source takes them out of every pack on purpose.', measured: new Date().toISOString().slice(0, 10), packs: counts }, null, 1) + '\n');
  console.log('record updated');
}
process.exit(fell.length ? 1 : 0);
