#!/usr/bin/env node
/*
 * A page that cannot say what it serves never goes live.
 *
 *   node tools/release/tv-page-agrees.mjs [--tree datum-tv/web] [--base https://datum-tv.pages.dev]
 *
 * Why. On 2026-12-20 the DATUM TV site served version.json saying 70 live channels while data/catalogue.json
 * carried 71 with BTV News still in it. Both documents were consistent with themselves, both gates compared
 * identity, and neither read one document against the other - so the page went live describing contents it did
 * not have. A gate that only checks identity will keep passing pages that misdescribe themselves.
 *
 * What it compares: the counts in version.json against what the catalogue actually carries - live, radio,
 * films, series, and episodes (summed from the series when the catalogue keeps them nested, which is how it
 * does). --tree reads the committed tree, so the refusal happens before anything is published; --base reads
 * the live host, so the same question is asked of what a person actually gets.
 *
 * Exit: 0 the two agree; 1 they disagree (both numbers printed); 3 a document could not be read.
 */
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const TREE = opt('tree', 'datum-tv/web');
const BASE = (opt('base', '') || '').replace(/\/$/, '');

const len = (x) => (Array.isArray(x) ? x.length : (typeof x === 'number' ? x : null));
function countsOf(cat) {
  const out = {};
  for (const k of ['live', 'radio', 'films', 'series']) out[k] = len(cat[k]);
  let eps = len(cat.episodes);
  if (eps === null) {
    eps = 0;
    for (const s of cat.series || []) eps += len(s.episodes) || len(s.items) || 0;
  }
  out.episodes = eps;
  return out;
}

async function load(name) {
  if (BASE) {
    const r = await fetch(`${BASE}/${name}`, { headers: { 'cache-control': 'no-cache' } });
    if (!r.ok) throw new Error(`${BASE}/${name} answered ${r.status}`);
    return await r.json();
  }
  return JSON.parse(fs.readFileSync(path.join(TREE, name), 'utf8'));
}

const CASES_DECLARED = 4;
if (argv.includes('--self-test')) {
  let cases = 0, failed = 0;
  const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} self-test: ${name}${ok ? '' : ' -> ' + detail}`); if (ok) cases += 1; else failed += 1; };
  const agrees = (ver, cat) => {
    const want = ver.counts || {}, got = countsOf(cat);
    const bad = Object.keys(got).filter((k) => want[k] !== got[k]);
    return { ok: bad.length === 0, bad, want, got };
  };
  /* ten series carrying forty-five episodes between them, which is the shape the real catalogue has */
  const series = Array.from({ length: 10 }, (_, i) => ({ episodes: new Array(i < 5 ? 5 : 4) }));
  const a = agrees({ counts: { live: 70, radio: 17, films: 233, series: 10, episodes: 45 } }, { live: new Array(70), radio: new Array(17), films: new Array(233), series });
  check('a page that agrees with its catalogue passes', a.ok, JSON.stringify(a.bad));
  const b = agrees({ counts: { live: 70 } }, { live: new Array(71) });
  check('a page that says 70 over a catalogue of 71 fails', !b.ok && b.bad.includes('live'), JSON.stringify(b));
  const c = agrees({ counts: { live: 0, radio: 0, films: 0, series: 1, episodes: 45 } }, { live: [], radio: [], films: [], series: [{ episodes: new Array(45) }] });
  check('episodes are summed out of the series, not read from the top level', c.ok, JSON.stringify(c.got));
  const d = agrees({ counts: { live: 70 } }, { live: new Array(70), radio: new Array(17) });
  check('a count the catalogue carries and the page omits is a disagreement', !d.ok && d.bad.includes('radio'), JSON.stringify(d.bad));
  console.log(`CASES RUN: ${cases} of ${CASES_DECLARED}`);
  process.exit(failed || cases !== CASES_DECLARED ? 1 : 0);
}

let ver, cat;
try { ver = await load('version.json'); } catch (e) { console.error(`COULD-NOT-RUN: version.json was not read - ${e.message}`); process.exit(3); }
try { cat = await load('data/catalogue.json'); } catch (e) { console.error(`COULD-NOT-RUN: data/catalogue.json was not read - ${e.message}`); process.exit(3); }

const want = ver.counts || {};
const got = countsOf(cat);
const bad = Object.keys(got).filter((k) => want[k] !== got[k]);
const where = BASE || TREE;
if (bad.length) {
  console.error(`FAIL: the page at ${where} does not describe the catalogue it serves.`);
  for (const k of bad) console.error(`  ${k}: version.json says ${want[k]}, the catalogue carries ${got[k]}`);
  console.error('A page that cannot say what it serves never goes live: fix the catalogue or the version document, never the numbers.');
  process.exit(1);
}
console.log(`the page at ${where} describes its own catalogue: ${Object.keys(got).map((k) => `${k} ${got[k]}`).join(', ')}`);
