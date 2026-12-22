// Runs a translation endpoint over CORTEX's inventory. Arabic is excluded on purpose: it is
// hand-written and the one language judged by eye.
//
// The Workers AI route is OUT (parent's ruling, 2026-12-08): the account shares 10,000 Workers AI
// neurons a day across every product, m2m100 was already rejected on quality, and the pool was
// exhausted once today, which takes EON's entity chat offline. The audit agent's route translates
// string by string with zero model calls. This script refuses a *.workers.dev host outright so the
// metered worker cannot be wired back in by habit.
//
// Three outcomes per language, kept apart because they are different problems:
//   unsupported - the model has no such language: every string errors or comes back unchanged
//   FAILED      - the model translated but left more than 3% of strings as English
//   accepted    - written to public/i18n/<code>.json
//
// Our codes are not the model's, so every code is mapped first. A language is probed with one string
// before the batch runs, so a code the model cannot do costs one call instead of 4289 pairs.
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;
const [endpoint, langArg, keyPath] = process.argv.slice(2);
if (/workers\.dev/i.test(endpoint || '')) {
  console.error('refusing a Workers AI endpoint: the shared 10,000-neuron pool is not CORTEX\'s to spend.');
  console.error('Use the audit route (zero model calls) instead. See NEXT.md, "Translation budget".');
  process.exit(2);
}
const INV = process.env.CORTEX_INV || '/downloads/cortex-strings-inventory.json';
const OUT = process.env.CORTEX_OUT || 'public';
const inv = JSON.parse(readFileSync(INV, 'utf8'));
const KEY = readFileSync(keyPath || '/downloads/aethon-translate-key.txt', 'utf8').trim();

const CAP = 40;               // must match the worker's CAP
const ECHO_LIMIT = 0.03;
const SUSPECT_LIMIT = 0.05;   // share of short labels allowed to come back with English left inside

// A short label that comes back as itself plus extra words ("Settings" -> "Settings zu") is the
// mangling the echo count cannot see: the string changed, so it does not count as echoed, and it looks
// translated. This catches that shape. Brand words in caps are left alone, since a name that stays is
// correct, and only short strings without sentence punctuation are judged this way.
// A returned string that is not the whole sentence is a miss, not a translation. The endpoint caps
// string length, and a capped string can come back truncated mid-word - "ενη" for the end of a Greek
// word - which passes every other check here: it is a different string, in the right script, with no
// English left in it. Two rules catch it: a full sentence has to come back with the same terminal
// punctuation it went out with, and it cannot be less than 55% of the source's length.
function truncated(source, target) {
  const s = String(source || '').trim(), t = String(target || '').trim();
  if (!t || s.length < 20) return false;
  if (/[.!?:]$/.test(s) && t.slice(-1) !== s.slice(-1)) return true;
  return t.length < s.length * 0.55;
}

if ((IS_PROGRAM && process.argv.includes('--selftest'))) {
  const cases = [
    ['The full build adds the notification centre.', 'Η πλήρης έκδοση προσθέτει το κέντρο ειδοποιήσεων.', false],
    ['The full build adds the notification centre.', 'Η πλήρης έκδοση προσθέτει το κέντρο ειδοποιήσεων ενη', true],
    ['The full build adds the notification centre.', 'Vollständiger Build.', true],
    ['Settings', 'Einstellungen', false],
  ];
  let bad = 0;
  for (const [src, tgt, want] of cases) {
    const got = truncated(src, tgt);
    if (got !== want) { bad++; console.log('FAIL', JSON.stringify(src), '->', JSON.stringify(tgt), 'got', got, 'want', want); }
  }
  console.log(bad ? 'selftest FAILED ' + bad : 'selftest ok: ' + cases.length + ' cases');
  process.exit(bad ? 1 : 0);
}

function suspectLabel(source, target) {
  const src = source.trim(), tgt = target.trim();
  if (src.length > 24 || /[.!?:]$/.test(src) || src === src.toUpperCase()) return false;
  const sw = src.toLowerCase().split(/\s+/), tw = tgt.toLowerCase().split(/\s+/);
  if (tw.length <= sw.length) return false;      // not longer, so nothing was appended
  for (let i = 0; i + sw.length <= tw.length; i++) {
    if (sw.every((w, j) => tw[i + j] === w)) return true;   // the English label sits inside as whole words
  }
  return false;
}

// Our code -> model code. Only variants and aliases need an entry; everything else is its own code.
const LANGMAP = { 'zh-CN': 'zh', 'jw': 'jv', 'iw': 'he', 'in': 'id' };
const modelCode = (c) => LANGMAP[c] || c.split('-')[0];

// Codes that are deliberately not sent to the model. Traditional Chinese is here because m2m100 only
// carries zh (Simplified): filling zh-TW from it would ship Simplified to readers of Traditional and
// look correct to every check we have. It stays missing until a Traditional source exists.
const EXCLUDED = {
  'zh-TW': 'model has no Traditional Chinese; Simplified would pass as Traditional',
  'zh-HK': 'model has no Traditional Chinese; Simplified would pass as Traditional',
};

// The rebuilt worker returns a per-language verdict. The exact field name is not settled yet, so every
// plausible place is read and the raw first response is kept for /tmp/translate-first-response.json;
// when the final shape lands, one adapter line changes, not the batch logic.
function verdictOf(j) {
  if (!j || typeof j !== 'object') return null;
  const v = [j.verdict, j.language_verdict, j.lang_verdict, j.status, j.language && j.language.verdict,
    j.language && j.language.status, j.verdict && j.verdict.status];
  for (const x of v) if (typeof x === 'string') return x.toLowerCase();
  if (j.supported === false) return 'unsupported';
  if (j.supported === true) return 'supported';
  return null;
}
let firstResponseSaved = false;
function saveFirstResponse(j) {
  if (firstResponseSaved) return;
  firstResponseSaved = true;
  try { writeFileSync('/tmp/translate-first-response.json', JSON.stringify(j, null, 1)); } catch {}
}

// The endpoint takes objects, not bare strings: {"key","text"} per string. Our dictionary's key IS the
// English sentence (there is no separate identifier), so key and text carry the same string. A key the
// model can read is what tells it "Settings" here is a UI label, so the English is sent in both slots
// rather than an empty key or an invented slug.
const asItems = (arr) => arr.map((text) => ({ key: text, text }));

async function call(tl, strings) {
  const r = await fetch(endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-aethon-key': KEY },
    body: JSON.stringify({ target_lang: tl, strings: asItems(strings) }),
  });
  if (!r.ok) {
    // The worker returns non-200 when its own arithmetic does not add up. Keep the body: that message
    // says which check failed, and it must not be flattened into "some strings errored".
    let body = '';
    try { body = (await r.text()).slice(0, 300); } catch {}
    return { http: r.status, body };
  }
  return { status: r.status, ...(await r.json()) };
}

// A key that is legitimately identical to English everywhere - API, APK, VISUAL STUDIO, a product
// name - must not be sent for translation: it would spend a language on a word that is already right,
// and a language that changed it would be wrong. The rule is derived from the corpus on every run
// rather than named by hand: a key is left alone when its English value is identical in at least 60%
// of the languages that carry every key.
function legitimatelyIdentical() {
  const dir = `${OUT}/i18n`;
  const langs = readdirSync(dir).filter((f) => f.endsWith('.json') && f !== 'index.json' && f !== 'notice.json')
    .map((f) => JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')));
  const carryAll = langs.filter((d) => inv.rows.every((r) => r.key in d));
  const out = new Set();
  if (!carryAll.length) return out;
  for (const r of inv.rows) {
    const n = carryAll.filter((d) => d[r.key] === r.key).length;
    if (n / carryAll.length >= 0.6) out.add(r.key);
  }
  return out;
}
const IDENTICAL = legitimatelyIdentical();
const PILOT = process.env.CORTEX_PILOT === '1';

const targets = langArg ? langArg.split(',') : Object.keys(inv.coverage).filter((c) => c !== 'ar');
const report = {};
const table = [];

for (const code of targets) {
  if (code === 'ar') { report[code] = { status: 'hand-written, excluded' }; continue; }
  if (EXCLUDED[code]) { report[code] = { status: 'excluded', reason: EXCLUDED[code] }; table.push([code, '-', 'excluded', '-', '-']); continue; }
  // No local language table: the endpoint decides. A hardcoded list would veto a language the model
  // does handle the moment the model changes, which is exactly what just happened.
  const tl = modelCode(code);
  const strings = inv.rows.filter((r) => r.missing_in.includes(code) && !IDENTICAL.has(r.key)).map((r) => r.key);
  if (!strings.length) { report[code] = { status: 'nothing missing' }; table.push([code, tl, 'nothing missing', '-', '-']); continue; }

  // Probe with three strings before spending the batch. A single string can come back unchanged in a
  // language the model does handle, so one is not enough to call a language dead.
  const probe = await call(tl, strings.slice(0, 3));
  if (probe.http || (probe.status !== 200 && probe.status !== 207)) { report[code] = { status: 'endpoint rejected', http: probe.http, body: probe.body, mapped_to: tl }; table.push([code, tl, 'endpoint rejected', '-', '-']); continue; }
  saveFirstResponse(probe);
  const pv = verdictOf(probe);
  if (pv && pv.includes('unsupported')) {
    report[code] = { status: 'unsupported by the model', mapped_to: tl, detail: 'worker verdict: ' + pv };
    table.push([code, tl, 'unsupported', '-', '-']); continue;
  }
  const pr = probe.results || [];
  if (pr.length && pr.every((x) => x.error || x.rejected)) {
    report[code] = { status: 'unsupported by the model', mapped_to: tl, detail: pr[0].error };
    table.push([code, tl, 'unsupported', '-', '-']); continue;
  }
  if (pr.length && pr.every((x) => !x.target && !x.error)) {
    report[code] = { status: 'no translation on probe', mapped_to: tl, detail: 'all ' + pr.length + ' unchanged' };
    table.push([code, tl, 'no translation on probe', '-', '100%']); continue;
  }

  let out = {};
  let echoed = 0, done = 0, errored = 0, sent = 0, holes = 0, badArithmetic = 0, suspect = 0, cut = 0;
  let rejected = 0, scriptRejected = 0, partial207 = 0;
  let refused = null, unsupportedVerdict = null;
  for (let i = 0; i < strings.length; i += CAP) {
    if (refused || unsupportedVerdict) break;
    const chunk = strings.slice(i, i + CAP);
    let pending = chunk;
    for (let pass = 0; pass < 3 && pending.length; pass++) {
      const asked = pending;
      const j = await call(tl, pending);
      if (j.http) { refused = { http: j.http, body: j.body }; break; }
      saveFirstResponse(j);
      const cv = verdictOf(j);
      if (cv && cv.includes('unsupported')) { unsupportedVerdict = cv; break; }
      echoed += j.echoed || 0;
      const got = j.results || [];
      sent += got.length;
      // The final shape does not echo the source back: results are in the order they were asked for,
      // so position is the only correct pairing. Guessing from content would attach one string's
      // translation to another.
      for (const [idx, x] of got.entries()) {
        // Each result is exactly one of: {target}, {rejected:{reason}}, {error}, {echoed:true}.
        const src = x.source ?? x.key ?? x.text ?? asked[idx];
        if (x.target && truncated(src, x.target)) { cut++; }
        else if (x.target) { out[src] = x.target; done++; if (suspectLabel(src, x.target)) suspect++; }
        else if (x.rejected) { rejected++; if (x.rejected.reason === 'script') scriptRejected++; }
        else if (x.error) errored++;
        else if (x.echoed) { /* counted by the endpoint's own echoed total */ }
        else holes++;   // neither translated nor any bucket: the endpoint dropped it silently
      }
      // Arithmetic assertion. A subrequest ceiling shows up as a clean-looking 200 whose results do
      // not add up, so the counts are checked rather than the status code: everything asked for must
      // come back as translated, echoed or errored, and the endpoint's own count must match what it
      // returned. A chunk that fails this is refused whole, not partly written.
      const inGot = got.filter((x) => x.error).length;
      const inRej = got.filter((x) => x.rejected).length;
      const okStatus = j.status === 200 || j.status === 207;
      if (!okStatus) badArithmetic++;                       // 400/403/500 are never a result to read
      if (j.status === 207) partial207++;                   // partial: read the buckets, never success
      if (got.length !== asked.length || (j.count ?? got.length) !== got.length
          || (j.translated ?? 0) + (j.echoed ?? 0) + (j.script_rejected ?? inRej) + (j.failed ?? inGot) !== got.length) {
        badArithmetic++;
      }
      if (!j.partial) { pending = []; break; }
      // The worker hit its deadline and returned what it had. Send the rest again rather than lose it.
      const covered = new Set(got.map((x, idx) => x.source ?? x.key ?? x.text ?? asked[idx]));
      pending = asked.filter((s) => !covered.has(s));
    }
    if (pending.length) errored += pending.length;
  }
  const ratio = sent ? echoed / sent : 1;
  const allErrored = errored === sent && sent > 0;
  const suspectRatio = done ? suspect / done : 0;
  const status = cut ? 'FAILED truncated strings'
    : unsupportedVerdict ? 'unsupported by the model'
    : refused ? 'FAILED endpoint rejected'
    : badArithmetic || holes ? 'FAILED response arithmetic'
    : allErrored ? 'unsupported by the model'
    : ratio >= ECHO_LIMIT ? 'FAILED echo threshold'
    : suspectRatio >= SUSPECT_LIMIT ? 'FAILED short labels mangled'
    : done < strings.length ? 'accepted, incomplete'
    : 'accepted';
  report[code] = {
    status, mapped_to: tl, missing: strings.length, translated: done, echoed, errored,
    holes, bad_arithmetic_chunks: badArithmetic, suspect_short: suspect, truncated: cut,
    rejected, script_rejected: scriptRejected, partial_207: partial207,
    ...(refused ? { refused: refused } : {}),
    ...(unsupportedVerdict ? { verdict: unsupportedVerdict } : {}),
    suspect_ratio: +(suspectRatio * 100).toFixed(1) + '%',
    shortfall: strings.length - done,
    echoed_ratio: +(ratio * 100).toFixed(1) + '%',
  };
  table.push([code, tl, status, String(done), report[code].echoed_ratio]);

  // A review sheet of the short labels, because the checks above can prove a string changed but not
  // that it means the right thing: "build is ready" -> "der Bau ist fertig" passes every gate here.
  // Short labels are where a wrong translation hides, so they are exported for a human read.
  const shorts = Object.entries(out).filter(([k]) => k.trim().length <= 24).slice(0, 60);
  if (shorts.length) {
    mkdirSync('/tmp/translate-review', { recursive: true });
    writeFileSync(`/tmp/translate-review/${code}.txt`,
      shorts.map(([k, v]) => `${k}  ->  ${v}`).join('\n') + '\n');
  }

  // Pilot mode: one language, sheet printed, nothing written. The suspect bar is reported but decides
  // nothing until a human has read a real sheet - a gate can prove a string changed, not that it means
  // the right thing.
  if (PILOT) {
    console.log(`\n=== ${code} (${tl}) ${status} — ${done}/${strings.length} translated, ${suspect} suspect short labels\n`);
    for (const [k, v] of Object.entries(out)) console.log(`${k}  ->  ${v}${suspectLabel(k, v) ? '   [suspect]' : ''}`);
    console.log(`\n(nothing written: pilot mode)`);
    continue;
  }

  if (status === 'accepted' || status === 'accepted, incomplete') {
    const file = `${OUT}/i18n/${code}.json`;
    const d = JSON.parse(readFileSync(file, 'utf8'));
    for (const [k, v] of Object.entries(out)) d[k] = v;
    writeFileSync(file, JSON.stringify(d, null, 1));
  }
}

const counts = table.reduce((a, [, , s]) => ((a[s] = (a[s] || 0) + 1), a), {});
const w = [10, 7, 26, 7, 8];
const line = (cols) => cols.map((c, i) => String(c).padEnd(w[i])).join(' ');
console.log(line(['language', 'model', 'status', 'wrote', 'echoed']));
for (const row of table) console.log(line(row));
console.log('');
console.log('summary', JSON.stringify(counts));
writeFileSync('/tmp/translate-report.json', JSON.stringify(report, null, 1));
console.log('full report: /tmp/translate-report.json');
