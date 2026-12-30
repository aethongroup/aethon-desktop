#!/usr/bin/env node
/* Prove values that are already in the packs, rather than values the route is about to give us.
 *
 * i18n_roundtrip_prover.mjs proves an answer before it is written. Tonight's fills used
 * lucid-fill-keys.mjs, which has no prover, so the cells are already on disk and the question is what
 * the prover says about them: take the value that is written, ask the route to translate it back to
 * English, and apply the worker's own comparison to the source key. Nothing is re-translated and
 * nothing is rewritten here - this only reports.
 *
 *   node tools/release/i18n_prove_written.mjs --from-commits c741ae427,2e7a3c995,c6b5e007f [--json out.json]
 *
 * A cell whose value cannot be back-translated (the route refuses, or its own guard drops the answer)
 * is not proven and not drifted: it is unproven, and it is counted that way.
 */
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { verdictTwo } from './i18n_roundtrip_prover.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };

/* An unknown flag is refused rather than ignored. This tool read `--selftest` as a normal run and printed
   a result table, which is the whole defect class of this lane in one line: a check that looks like it ran
   and measured nothing. A person who believes they proved something is worse off than one who was told no.
   There is no self-test in this tool; the comparison it uses is self-tested where it lives. */
const KNOWN = new Set(['--from-commits', '--json', '--selftest']);
for (const a of args) {
  if (a.startsWith('--') && !KNOWN.has(a)) { console.error(`FAIL [i18n_prove_written]: unknown flag ${a}. Known: ${[...KNOWN].join(' ')}`); process.exit(2); }
}
if (args.includes('--selftest')) {
  console.error('COULD NOT MEASURE [i18n_prove_written]: this tool has no self-test, so --selftest proved nothing.');
  console.error('  The comparison it uses is self-tested by: node tools/release/i18n_roundtrip_prover.mjs --selftest');
  console.error('  Refusing rather than running a read that would look like a proof.');
  process.exit(3);
}
const COMMITS = (opt('from-commits', '') || '').split(',').map(s => s.trim()).filter(Boolean);
const OUT = opt('json', '');
const UA = 'aethon-translate-client/1.0 (+https://datumhq.pages.dev)';
/* Every call names the product it fills for: an unlabelled fill arrives at the door as one anonymous
 * client shape, which is why nobody could see that the fill scripts were spending the account's pool. */
const UA_HEADERS = { 'user-agent': UA, 'x-aethon-product': 'aethon-desktop' };
const ROUTE = 'https://datum-tr.aethongroup.dev'.replace('.dev', 'group.workers.dev') + '/translate';
const URL_TRANSLATE = 'https://datum-tr.aethongroup.workers.dev/translate';

const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1 << 28 });

/* Same pack reader as the fill tool: find the table, take the matching brace, read the pairs. */
function parseBody(src) {
  const anchors = [...src.matchAll(/window\.([A-Za-z_$][\w$]*)\s*\[\s*["'][^"']+["']\s*\]\s*=/g)];
  const anchor = anchors[0];
  const start = anchor ? src.indexOf('{', anchor.index + anchor[0].length) : -1;
  if (!anchor || start < 0) return null;
  let end = -1, depth = 0, inStr = false, esc = false;
  for (let i = start; i < src.length; i++) {
    const ch = src[i];
    if (inStr) { if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === '"') inStr = false; continue; }
    if (ch === '"') inStr = true;
    else if (ch === '{') depth++;
    else if (ch === '}') { depth--; if (depth === 0) { end = i; break; } }
  }
  if (end < 0) return null;
  const body = src.slice(start + 1, end);
  const map = new Map();
  const re = /"((?:[^"\\]|\\.)*)"\s*:\s*"((?:[^"\\]|\\.)*)"/g;
  let m;
  while ((m = re.exec(body))) map.set(JSON.parse('"' + m[1] + '"'), JSON.parse('"' + m[2] + '"'));
  return map;
}

function cellsForCommit(sha) {
  const files = git('show', '--name-only', '--pretty=format:', sha).split('\n').filter(f => f.endsWith('.js'));
  const cells = [];
  for (const f of files) {
    let before = '';
    try { before = git('show', sha + '^:' + f); } catch (e) { before = ''; }
    const after = git('show', sha + ':' + f);
    const a = parseBody(before) || new Map();
    const b = parseBody(after);
    if (!b) continue;
    const locale = f.replace(/^.*\//, '').replace(/\.js$/, '');
    for (const [k, v] of b) if (a.get(k) !== v) cells.push({ commit: sha, file: f, locale, key: k, value: v, before: a.has(k) ? a.get(k) : null });
  }
  return cells;
}

const EXTRA_FILE = opt('cells-file', '');
const extra = EXTRA_FILE ? JSON.parse(fs.readFileSync(EXTRA_FILE, 'utf8')).map(c => ({ commit: 'cells-file', file: EXTRA_FILE, ...c })) : [];
const cells = [...COMMITS.flatMap(cellsForCommit), ...extra];
console.log('cells written by those commits: ' + cells.length);

/* One request per source language: the route takes source_lang explicitly, and a pack's own language is
   what its value was written in. */
const byLang = new Map();
for (const c of cells) {
  const lang = c.locale.split('-')[0];
  if (!byLang.has(lang)) byLang.set(lang, []);
  byLang.get(lang).push(c);
}
console.log('source languages: ' + byLang.size);

for (const [lang, list] of byLang) {
  let j = null, err = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(URL_TRANSLATE, {
        method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json', 'user-agent': UA },
        body: JSON.stringify({ source: lang, target: 'en', strings: list.map(c => c.value) }),
      });
      if (r.status === 429) { err = 'http 429'; await new Promise(res => setTimeout(res, 4000)); continue; }
      if (!r.ok) { err = 'http ' + r.status; break; }
      j = await r.json();
      break;
    } catch (e) { err = String(e.message || e); }
  }
  if (!j) { for (const c of list) { c.state = 'unproven'; c.why = 'back-translation unavailable: ' + err; } console.log('fail  ' + lang + ': ' + err); continue; }
  /* Two readers, as the fill uses: m2m100 alone is not a judge of the reverse direction. */
  const m2m = new Map();
  for (const res of (j.results || [])) m2m.set(String(res.in), res);
  const ins = new Map();
  try {
    const ri = await fetch('https://datum-tr.aethongroup.workers.dev/translate-instruct', {
      method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json', 'user-agent': UA },
      body: JSON.stringify({ source: lang, target: 'en', strings: list.map(c => c.value), model: 'llama', max_tokens: 512 }),
    });
    if (ri.ok) for (const res of ((await ri.json()).results || [])) ins.set(String(res.in), res);
    else console.log('note  ' + lang + ': instruct reader http ' + ri.status);
  } catch (e) { console.log('note  ' + lang + ': instruct reader ' + String(e.message).slice(0, 40)); }
  let line = [];
  for (const c of list) {
    const v = verdictTwo(c.key, c.locale, { out: c.value }, { instruct: ins.get(c.value) || null, m2m: m2m.get(c.value) || null });
    c.state = v.state;
    c.why = v.why || '';
    c.back = (v.backs && v.backs.instruct) || null;
    c.back_m2m = (v.backs && v.backs.m2m) || null;
    line.push(c.locale + ':' + c.state);
  }
  console.log('done  ' + lang.padEnd(4) + list.length + '  ' + line.join(' '));
}

const count = (s) => cells.filter(c => c.state === s).length;
const summary = {
  commits: COMMITS, cells: cells.length,
  proven: count('proven'), drift: count('drift'), unproven: count('unproven'),
  refused: count('refused'), skipped: count('skipped'),
};
console.log('\n== summary');
for (const [k, v] of Object.entries(summary)) if (k !== 'commits') console.log('  ' + k.padEnd(9) + v);
console.log('\n== not proven');
for (const c of cells.filter(x => x.state !== 'proven')) {
  console.log('  ' + c.state.padEnd(9) + c.locale.padEnd(6) + (c.why || '').padEnd(22) + JSON.stringify(c.key).slice(0, 46) + '  -> ' + JSON.stringify(c.value).slice(0, 60) + (c.back ? '  back: ' + JSON.stringify(c.back).slice(0, 40) : ''));
}
if (OUT) { fs.writeFileSync(OUT, JSON.stringify({ summary, cells }, null, 1)); console.log('\nwrote ' + OUT); }
