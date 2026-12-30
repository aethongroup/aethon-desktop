#!/usr/bin/env node
/* Turn two-route readings into a pack, under the landing standard, with the cost rules that make it affordable.

 * THE STANDARD (set 2026-12-23, after the measurement showed two routes differ on 70% of cells):
 *   1. structural gate clean: placeholders and brace tokens identical to the English, no English left behind,
 *      correct script for the locale, length inside a sane band, and the source's leading/trailing space and
 *      terminal mark restored from the source when the door dropped them;
 *   2. a meaning judge says the candidate conveys the source's meaning.
 * A cell ships only when both hold. Where the two routes differ, the one the judge accepts ships; both accepted
 * means the second route's ships and both verdicts are recorded; neither means the cell stays English and goes to
 * the queue with every reading kept.

 * THE COST RULES (same day, because a judge call is 3-5 neurons and the door's share is 7,000 a day):
 *   - no judge call at all when both routes returned identical text and the gate is clean - agreement plus the
 *     gate is confidence enough, and it is about 30% of cells;
 *   - one judge call per cell, not per candidate: judge the candidate that would ship, and judge the second only
 *     when the first fails;
 *   - the model is named in the record and in the commit message, so the price of a cell is a fact and not a guess.

 * Usage:
 *   node tools/release/i18n-agree-land.mjs --readings /tmp/nurpack/two-route-de.jsonl --pack nur/de.json --product nur --locale de --out /tmp/landed/de.json --record /tmp/landed/de-record.json --message /tmp/landed/message.txt
 *   node tools/release/i18n-agree-land.mjs --audit i18n/de.json --product nur --locale de
 *   node tools/release/i18n-agree-land.mjs --selftest
 * Exit: 0 the pack was written, or the audit was clean; 1 a landed cell breaks the rule it was landed under, so
 *       nothing was written; 3 nothing was read.

 * THE GLOSSARY IS ONE FILE PER PRODUCT: tools/release/<product>-i18n-glossary.json, one entry per source term with
 * the rendering that is required, the ones that are forbidden, and the reason. It outranks the judge, it is checked
 * before a cell is judged, and the whole pack is audited against it before it is written: a landed cell that
 * carries a term without its required rendering is a red, not a cell quietly held. --product is therefore
 * required - a default would apply one product's terms to another. */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { placeholdersKept } from './i18n_roundtrip_prover.mjs';
import { spend, LEDGER } from './ai-spend.mjs';

const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;
const HERE = path.dirname(fileURLToPath(import.meta.url));
const opt = (k, d) => { const i = process.argv.indexOf('--' + k); return i >= 0 ? process.argv[i + 1] : d; };
const ENDPOINT = opt('endpoint') || 'https://datum-tr.aethongroup.workers.dev';
const STUB = !!opt('endpoint') && !/^https:\/\/datum-tr\.aethongroup\.workers\.dev/.test(String(opt('endpoint')));
const JUDGE_MODEL = opt('judge-model') || 'llama';   /* the door names its models: llama, qwen, scout */
const LATIN = /^[\p{Script=Latin}\p{N}\p{P}\p{Z}\p{S}\p{M}]*$/u;

/* The structural gate, pure so the self-test can prove each clause. */
export function structural(source, candidate, locale) {
  if (typeof source !== 'string' || typeof candidate !== 'string') return 'not-a-string';
  const c = candidate.trim();
  if (!c) return 'empty';
  if (!placeholdersKept(source, candidate)) return 'placeholder';
  if (c === source.trim()) return 'still-english';
  const ratio = c.length / Math.max(1, source.trim().length);
  if (ratio < 0.4) return 'too-short-for-the-source';
  if (ratio > 2.5) return 'too-long-for-the-source';
  if (/^(de|fr|es|it|pt|nl|sv|da|no|fi|pl|cs|sk|hu|ro|tr|id|ms|vi|sw|af|ca|cy|eo|eu|gl|lb|is|ga|mt|sq|hr|sl|bs|et|lv|lt|fil|tl)(-|$)/i.test(locale) && !LATIN.test(c)) return 'wrong-script';
  return null;
}
/* THE GLOSSARY OUTRANKS THE JUDGE. A fluent, correct-script rendering of a domain term can be wrong in the one way
   that matters to a reader of that domain: measured 2026-12-23, the judge rejected "Rektoren und Quellen" for
   "Reciters and sources" with the right reason and then accepted "Vortragende und Quellen" (speakers, not
   reciters), and it passed "Download auf Verse gestoppt" as "nothing differs". So a cell whose source contains a
   glossary term must carry the required rendering and none of the forbidden ones, whatever the judge says. */
export function glossaryVerdict(glossary, source, candidate) {
  if (!Array.isArray(glossary)) return null;
  const src = String(source).toLowerCase();
  const cand = String(candidate).toLowerCase();
  for (const entry of glossary) {
    const term = String(entry.term || '').toLowerCase();
    if (!term) continue;
    const hit = termPattern(term).test(src);
    if (!hit) continue;
    const forbidden = (entry.forbidden || []).find((f) => cand.includes(String(f).toLowerCase()));
    if (forbidden) return { term: entry.term, why: 'glossary: "' + forbidden + '" is not the term; ' + (entry.why || '') };
    const required = entry.required || [];
    if (!required.length) return { term: entry.term, why: 'glossary: no rendering is recorded for this term, so the cell is held for a person' };
    if (!required.some((r) => cand.includes(String(r).toLowerCase()))) return { term: entry.term, why: 'glossary: the term must read ' + required.join(' or ') + '; ' + (entry.why || '') };
  }
  return null;
}

function termPattern(term) {
  return new RegExp('(^|[^\\p{L}])' + String(term).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^\\p{L}])', 'u');
}

/* Which glossary terms the source carries. Counted apart from the verdict, so a report can say how many landed
   cells the rule actually covered instead of implying the whole pack was checked against it. */
export function glossaryTermsIn(glossary, source) {
  if (!Array.isArray(glossary)) return [];
  const src = String(source).toLowerCase();
  return glossary.filter((e) => e && e.term && termPattern(String(e.term).toLowerCase()).test(src)).map((e) => e.term);
}

export class GlossaryInvalid extends Error {}

/* ONE FILE PER PRODUCT, at tools/release/<product>-i18n-glossary.json, so a term is added by editing one file and
   nothing else - the shape prism's invariant-token glossary already has. Every entry is checked before a single
   cell is judged: an entry with no reason, a term listed twice, or a rendering that is both required and forbidden
   is a defect in the rule, and a rule that cannot say why it refused is a rule nobody can argue with. */
export function loadGlossary({ product, locale, file } = {}) {
  const p = String(product || '').toLowerCase();
  if (!p) throw new GlossaryInvalid('no product was named, so there is no glossary file to find; a default product would apply one product\'s terms to another');
  const wanted = file || path.join(HERE, p + '-i18n-glossary.json');
  if (!fs.existsSync(wanted)) return { entries: [], file: null, wanted, note: `no glossary file for ${p} (${wanted} does not exist), so this batch lands with no domain rule` };
  let raw;
  try { raw = JSON.parse(fs.readFileSync(wanted, 'utf8')); } catch (e) { throw new GlossaryInvalid(`${wanted} is not JSON: ${e.message}`); }
  if (!raw || typeof raw !== 'object' || !raw.locales || typeof raw.locales !== 'object') {
    return { entries: [], file: wanted, note: `${wanted} has no "locales" block, so it is not a per-locale rendering rule (the invariant-token glossary is a different check); no domain rule was applied` };
  }
  const list = raw.locales[locale];
  if (!Array.isArray(list)) return { entries: [], file: wanted, note: `${wanted} carries no entries for ${locale}, so this batch lands with no domain rule in that language` };
  const seen = new Map();
  list.forEach((e, i) => {
    const where = `${wanted} locales.${locale}[${i}]`;
    if (!e || typeof e !== 'object') throw new GlossaryInvalid(`${where} is not an entry`);
    const term = String(e.term || '').trim();
    if (!term) throw new GlossaryInvalid(`${where} has no term`);
    if (!String(e.why || '').trim()) throw new GlossaryInvalid(`${where} ("${term}") has no reason; an entry that cannot say why it refused is a refusal nobody can argue with`);
    if (seen.has(term.toLowerCase())) throw new GlossaryInvalid(`${where} ("${term}") repeats the entry at [${seen.get(term.toLowerCase())}], so the second rule would silently win`);
    seen.set(term.toLowerCase(), i);
    if (!Array.isArray(e.required)) throw new GlossaryInvalid(`${where} ("${term}") has no "required" list; use [] to hold every cell with this term until a person fills it in`);
    for (const r of e.required) if (!String(r || '').trim()) throw new GlossaryInvalid(`${where} ("${term}") lists an empty required rendering`);
    const forb = e.forbidden == null ? [] : e.forbidden;
    if (!Array.isArray(forb)) throw new GlossaryInvalid(`${where} ("${term}") has a "forbidden" that is not a list`);
    for (const f of forb) if (!String(f || '').trim()) throw new GlossaryInvalid(`${where} ("${term}") lists an empty forbidden rendering`);
    const both = e.required.find((r) => forb.some((f) => String(f).toLowerCase() === String(r).toLowerCase()));
    if (both) throw new GlossaryInvalid(`${where} ("${term}") requires and forbids "${both}", so no cell with this term could ever pass`);
  });
  return { entries: list, file: wanted, note: `${list.length} term(s) from ${wanted}` };
}

/* THE AUDIT IS A RED, NOT A SKIP. The verdict refuses a candidate before it lands; a refused cell stays English and
   is counted, which is a hold and not a failure. This is the other direction: the pack already carries a
   translation for a cell whose source has a glossary term, and that translation does not match the required
   rendering. It happens when a term is added after a cell landed, when a pack arrives from another route, or when
   a cell was edited by hand. Landing that silently would make the glossary a suggestion, so the run fails and the
   pack is not written. An English cell is not a red: it is the hold the rule asks for, and it is counted. */
export function auditPack(glossary, pack, locale) {
  const res = { cells: 0, translated: 0, english: 0, with_term: 0, violations: [] };
  for (const [key, value] of Object.entries(pack || {})) {
    if (key.startsWith('_')) continue;   /* a _ key is metadata: never a string, never counted */
    /* The two keys the product reads as structure, not as text. Their TYPE is the thing to check: a string in
       either one is what broke nur-web's chrome check on the de pack. */
    if (key === 'complete') {
      if (typeof value !== 'boolean') res.violations.push({ key, value, kind: 'metadata', why: 'complete must stay a boolean: the product reads it as "this pack claims to be finished"' });
      continue;
    }
    if (key === 'untranslated') {
      if (value === null || typeof value !== 'object' || Array.isArray(value)) res.violations.push({ key, value, kind: 'metadata', why: 'untranslated must stay a map of key -> reason: the product calls Object.keys() on it' });
      continue;
    }
    res.cells += 1;
    if (typeof value !== 'string') { res.violations.push({ key, value, kind: 'not-a-string', why: 'the cell is not a string' }); continue; }
    if (value.trim() === key.trim()) { res.english += 1; continue; }
    res.translated += 1;
    if (glossaryTermsIn(glossary, key).length) res.with_term += 1;
    const gl = glossaryVerdict(glossary, key, value);
    if (gl) { res.violations.push({ key, value, kind: 'glossary', term: gl.term, why: gl.why }); continue; }
    /* A landed cell must still pass the gate it was landed under, and keep the source's shape: the space a
       fragment carries and the mark it ends with are part of the string the app joins to a number. */
    const gate = structural(key, value, locale);
    if (gate) { res.violations.push({ key, value, kind: 'structural', why: gate }); continue; }
    const shape = shapeOf(key, value);
    if (shape) res.violations.push({ key, value, kind: 'shape', why: shape });
  }
  return res;
}

/* The source's own spacing and terminal mark, as a check rather than a repair: restoreShape fixes these on the way
   in, and this proves the pack carries them. A fragment like ' days' that lost its leading space reads as '5Tage'
   once the app joins it to a number, and no other check looks at whitespace. */
export function shapeOf(source, value) {
  if (typeof source !== 'string' || typeof value !== 'string') return null;
  const lead = (s) => /^\s/.test(s);
  const trail = (s) => /\s$/.test(s);
  if (lead(source) !== lead(value)) return 'leading-space-' + (lead(source) ? 'lost' : 'added');
  if (trail(source) !== trail(value)) return 'trailing-space-' + (trail(source) ? 'lost' : 'added');
  const mark = (s) => { const t = String(s).trim(); if (/\.\.\.$/.test(t)) return '\u2026'; const m = t.match(/([.!?:\u2026])["') \]]?$/); return m ? m[1] : ''; };
  /* "..." and "\u2026" are the same mark typed two ways: the rule is that the mark is kept, not which codepoint the
     engine chose, and a red nobody can clear without re-translating the cell is a red that gets baselined. */
  const want = mark(source), got = mark(value);
  if (want && want !== got) return 'terminal-mark-' + want + '-to-' + (got || 'none');
  /* A mark with no space after it: 'Verbindung.Der' is a lost space, not a typographic choice. */
  if (/[.!?\u2026][\p{L}]/u.test(value)) return 'no-space-after-mark';
  return null;
}

/* The source's own spacing and terminal mark, restored when the door dropped them. Never invents a character the
   source does not have. */export function restoreShape(source, candidate) {
  const lead = (source.match(/^\s+/) || [''])[0];
  const trail = (source.match(/\s+$/) || [''])[0];
  let core = String(candidate).trim();
  if (!core) return candidate;
  const srcMark = (source.trim().match(/([.!?:…])$/) || [''])[0];
  const valMark = (core.match(/([.!?:…])$/) || [''])[0];
  if (srcMark && !valMark) core += srcMark;
  return lead + core + trail;
}

async function judge(source, candidate, locale) {
  try {
  const r = await fetch(ENDPOINT + '/judge', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'user-agent': 'aethon-translate-client/1.0 (+https://datumhq.pages.dev)', 'x-aethon-product': 'aethon-desktop' },
    body: JSON.stringify({ source, candidate, locale, model: JUDGE_MODEL }),
    signal: AbortSignal.timeout(30000)
  });
  if (r.status === 404) return { available: false };
  const j = await r.json().catch(() => ({}));
  if (!STUB) spend({ product: 'i18n-land', route: 'i18n-meaning-judge', model: '@cf/meta/' + JUDGE_MODEL,
    inTokens: Math.round((String(source) + ' ' + String(candidate)).length / 4), outTokens: 8, estimated: true, strings: 1,
    ok: Boolean(j && j.verdict), refused: !(j && j.verdict), status: j && j.verdict ? 'answered' : 'refused',
    code: (j && j.error) || '', note: 'meaning judge for one cell' });
  return { available: true, verdict: j && j.verdict ? String(j.verdict).toLowerCase() : null, why: String((j && j.why) || ''), error: (j && j.error) || '' };
  } catch (e) { return { available: null, error: e.message }; }
}

/* The same audit as its own command, so a pack landed by anything can be measured, and so the check a product's
   pack commit runs costs no neurons: --audit i18n/de.json --product nur --locale de. Exit 0 clean, 1 a violation,
   3 when it read no cell. */
function auditMain() {
  const raw = opt('audit');
  const named = (raw && !String(raw).startsWith('--') ? String(raw) : (opt('pack') || '')).split(',').map((s) => s.trim()).filter(Boolean);
  if (!named.length) { console.error('COULD-NOT-RUN: --audit named no pack file, so nothing was read'); process.exit(3); }
  const product = String(opt('product') || '').toLowerCase();
  let glossary = [], glossaryFile = null, glossaryNote = '';
  try {
    const g = loadGlossary({ product, locale: opt('locale') || '', file: opt('glossary') });
    glossary = g.entries; glossaryFile = g.file; glossaryNote = g.note;
  } catch (e) { console.error('COULD-NOT-RUN: ' + e.message); process.exit(3); }
  /* AN AUDIT WITH NO RULE IS NOT A PASS. If the product has no glossary file, or the file has no entries for this
     language, the pack was measured against nothing, and exit 3 says that instead of a green tick over an
     unchecked pack. */
  if (!glossary.length) { console.error(`COULD-NOT-RUN: no rule was applied to this pack - ${glossaryNote}; this is not a pass`); process.exit(3); }
  let files = 0, cells = 0, violations = 0;
  for (const f of named) {
    if (!fs.existsSync(f)) { console.error(`COULD-NOT-RUN: ${f} is not readable, so this is not a pass`); process.exit(3); }
    const locale = opt('locale') || path.basename(f).replace(/\.json$/, '');
    let pack; try { pack = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { console.error(`COULD-NOT-RUN: ${f} is not JSON: ${e.message}`); process.exit(3); }
    files += 1;
    const g = glossaryFile ? loadGlossary({ product, locale, file: glossaryFile }).entries : glossary;
    const a = auditPack(g, pack, locale);
    cells += a.cells;
    console.log(`${f}: ${a.cells} cell(s), ${a.translated} translated, ${a.english} English, ${a.with_term} covered by a glossary term`);
    for (const v of a.violations) { violations += 1; console.log(`FAIL ${v.kind} ${locale} ${JSON.stringify(v.key)} -> ${JSON.stringify(v.value)}${v.term ? ' [term: ' + v.term + ']' : ''}: ${v.why}`); }
  }
  console.log(`read ${files} file(s) of ${named.length} named, ${cells} cell(s); glossary: ${glossaryNote}`);
  if (!cells) { console.error('COULD-NOT-RUN: the pack(s) held no cell, so nothing was measured'); process.exit(3); }
  console.log(violations ? `VERDICT FAIL [glossary audit]: ${violations} cell(s)` : 'VERDICT PASS [glossary audit]: every landed cell matches its rule');
  process.exit(violations ? 1 : 0);
}

async function main() {
  if (process.argv.includes('--audit')) return auditMain();
  const readingsFile = opt('readings'); const packFile = opt('pack'); const locale = opt('locale') || 'de';
  const outFile = opt('out'); const recordFile = opt('record'); const messageFile = opt('message');
  for (const [flag, v] of [['--readings', readingsFile], ['--pack', packFile]]) if (!v || !fs.existsSync(v)) { console.error(`COULD-NOT-RUN: ${flag} ${v || '(none)'} was not readable`); process.exit(3); }
  /* The glossary is one file per product. Absent means no domain rule for this product, which is said in the
     summary and in the commit message rather than assumed to be fine; a malformed entry stops the run, because a
     rule that cannot be read is not a rule that passed. */
  const product = String(opt('product') || '').toLowerCase();
  let glossary = [], glossaryFile = null, glossaryNote = '';
  try {
    const g = loadGlossary({ product, locale, file: opt('glossary') });
    glossary = g.entries; glossaryFile = g.file; glossaryNote = g.note;
  } catch (e) { console.error('COULD-NOT-RUN: ' + e.message); process.exit(3); }
  console.log(`glossary: ${glossary.length} term(s) for ${product || '(no product named)'}/${locale} - ${glossaryNote}`);
  /* The fragment glossary is context for a person, not a rule the tool can enforce: a fragment's right rendering
     is a decision, and the shape of one is already checked by the audit. The tool reads it only so a batch can say
     how much of it is fragment work - a batch that is 60% fragments is a different job from one that is 2%, and a
     count in the record is what makes that visible instead of a feeling. */
  let fragmentKeys = null;
  try { const fg = JSON.parse(fs.readFileSync(path.join(HERE, 'nur-fragment-glossary.json'), 'utf8')); fragmentKeys = new Set((fg.entries || []).map((e) => e.key)); }
  catch { fragmentKeys = null; }
  console.log(fragmentKeys ? `fragment glossary: ${fragmentKeys.size} key(s) from tools/release/nur-fragment-glossary.json` : 'fragment glossary: not found, so this batch cannot say how much of it is fragment work');
  const readings = new Map();
  for (const line of fs.readFileSync(readingsFile, 'utf8').split('\n')) { if (!line.trim()) continue; try { const r = JSON.parse(line); readings.set(r.string, r); } catch { /* a torn line is skipped and reported by the count below */ } }
  const pack = JSON.parse(fs.readFileSync(packFile, 'utf8'));
  /* NOT EVERY KEY IS A CELL. Measured on nur-web 2026-12-23: `complete` is a boolean the product's own chrome check
     reads as "this pack claims to be finished", and `untranslated` is a map of key -> reason for the cells held
     English on purpose. The de batch translated both because they looked like keys, which turned the boolean into
     "Komplett" and the map into "nicht übersetzt", and the chrome check died calling Object.keys() on a string.
     A pack is not a bag of strings. So these two are carried through exactly as they came in, the boolean and the
     map both, and a --chrome-keys list, when one is given, decides which keys are cells at all. */
  const RESERVED = ['complete', 'untranslated'];
  const chromeFile = opt('chrome-keys');
  let chrome = null;
  if (chromeFile) {
    if (!fs.existsSync(chromeFile)) { console.error(`COULD-NOT-RUN: --chrome-keys ${chromeFile} is not readable, so which keys are cells cannot be known`); process.exit(3); }
    const raw = JSON.parse(fs.readFileSync(chromeFile, 'utf8'));
    const list = Array.isArray(raw) ? raw : (raw.keys || raw.chrome || raw.strings || []);
    if (!Array.isArray(list) || !list.length) { console.error(`COULD-NOT-RUN: ${chromeFile} holds no list of chrome keys, so every key would be treated as a cell`); process.exit(3); }
    chrome = new Set(list.map(String));
  }
  const allKeys = Object.keys(pack);
  const notChrome = chrome ? allKeys.filter((k) => !k.startsWith('_') && !RESERVED.includes(k) && !chrome.has(k)) : [];
  const keys = allKeys.filter((k) => !k.startsWith('_') && !RESERVED.includes(k) && (!chrome || chrome.has(k)));
  const carried = RESERVED.filter((k) => k in pack);
  console.log(`read ${readings.size} reading(s) from ${readingsFile}, ${keys.length} cell(s) in ${packFile}`);
  console.log(chrome
    ? `chrome keys: ${chrome.size} from ${chromeFile}; ${notChrome.length} key(s) in the pack are not chrome and were not touched`
    : `chrome keys: no --chrome-keys list was given, so every key that is not ${RESERVED.join(' or ')} or _ is treated as a cell; ${carried.length} metadata key(s) carried through untouched (${carried.join(', ') || 'none present'})`);
  if (!readings.size) { console.error('COULD-NOT-RUN: no readings, so nothing can be landed'); process.exit(3); }
  /* RESUMABLE: a judge call per cell makes a 331-cell pack several minutes of calls, which no single command may
     hold. The record is read back and cells already decided are kept as they are; --limit stops after N new cells
     and the next run continues. A decision, once written, is not re-judged - that would pay twice for it. */
  const limit = Number(opt('limit')) || Infinity;
  /* The record is a ledger that starts empty by design; starting one is a fact the run says out loud. */
  let prior = null;
  if (recordFile && !fs.existsSync(recordFile)) {
    console.log(`note: no record at ${recordFile} yet, so this run starts one`);
  } else if (recordFile) {
    prior = JSON.parse(fs.readFileSync(recordFile, 'utf8'));
  }
  const out = prior ? { ...(opt('out') && fs.existsSync(opt('out')) ? JSON.parse(fs.readFileSync(opt('out'), 'utf8')) : {}) } : {};
  /* Carried through untouched: whatever the product put in them, a boolean and a map stay a boolean and a map. */
  for (const k of carried) out[k] = pack[k];
  const record = prior && prior.cells ? { ...prior.cells } : {}; const reasons = {};
  let shipped = 0, judged = 0, agreedFree = 0, english = 0, noReading = 0;
  let fresh = 0;
  for (const key of keys) {
    if (record[key]) continue;
    if (fresh >= limit) { console.log(`limit reached: ${fresh} cell(s) decided this pass, the rest continue next run`); break; }
    fresh += 1;
    /* A TERM WITH NO ACCEPTABLE RENDERING YET IS A FACT, NOT A RETRY. The entry says no machine rendering is good
       enough and a person must supply one, so the cell is held English and the door is not asked: asking again
       cannot change the answer, and paying for a route that the glossary will refuse anyway is spending the share
       on a question already answered. Measured 2026-12-23 on NUR de: three sentences with "reciter" came back as
       Vorleser, Leser, Reziter, Rezension and Vortragende, none of which the glossary accepts. */
    const held = glossary.find((e) => Array.isArray(e.required) && e.required.length === 0 && termPattern(String(e.term).trim().toLowerCase()).test(key.toLowerCase()));
    if (held) {
      const why = `held: no rendering is recorded for "${held.term}" yet, and a person must supply one`;
      out[key] = key; record[key] = { decision: 'english', why, glossary: held.term };
      english += 1; continue;
    }
    /* A SOURCE THAT IS THE TERM ITSELF takes the glossary's required rendering. The entry already decided it, with
       a reason, and asking the door again only gives an engine a chance to disagree with a decision a person made:
       measured on the de pack, 'Reciter' came back as 'Vorleser' (a reader) and 'Verse' as 'Verse' (the plural of a
       singular label) while the glossary said Rezitator and Vers. No judge call, because there is nothing to judge. */
    const exact = glossary.find((e) => String(e.term).trim().toLowerCase() === key.trim().toLowerCase() && Array.isArray(e.required) && e.required.length === 1);
    if (exact) {
      const v = restoreShape(key, exact.required[0]);
      if (!structural(key, v, locale)) { out[key] = v; record[key] = { decision: 'shipped', how: 'glossary: the source is the term itself, so its required rendering ships', value: v, gate: 'clean' }; shipped += 1; continue; }
    }
    const r = readings.get(key);
    if (!r || (r.m2m == null && r.instruct == null)) { out[key] = key; record[key] = { decision: 'english', why: 'no reading' }; english += 1; noReading += 1; continue; }
    const a = r.m2m == null ? null : restoreShape(key, r.m2m);
    const b = r.instruct == null ? null : restoreShape(key, r.instruct);
    const norm = (s) => String(s == null ? '' : s).trim();
    const same = a != null && b != null && norm(a) === norm(b);
    const gateA = a == null ? 'no-first-reading' : structural(key, a, locale);
    /* RULE 1: identical routes and a clean gate ship with no judge call at all. */
    if (same && !gateA) {
      const gl = glossaryVerdict(glossary, key, a);
      if (gl) { out[key] = key; record[key] = { decision: 'english', why: gl.why, glossary: gl.term, value: a }; english += 1; continue; }
      out[key] = a; record[key] = { decision: 'shipped', how: 'two routes identical, gate clean', value: a, gate: 'clean' }; shipped += 1; agreedFree += 1; continue;
    }
    /* RULE 2: one judge call per cell, on the candidate that would ship; the second only when the first fails. */
    let chosen = null, verdicts = [];
    for (const [name, cand] of [['m2m', a], ['instruct', b]]) {
      if (cand == null) continue;
      const gate = structural(key, cand, locale);
      if (gate) { verdicts.push({ route: name, gate, verdict: 'gate:' + gate }); continue; }
      /* The glossary runs before the judge: a candidate that fails it is not judged at all, which also saves the
         call. A candidate the glossary passes still has to pass the judge. */
      const gl = glossaryVerdict(glossary, key, cand);
      if (gl) { verdicts.push({ route: name, verdict: 'glossary', why: gl.why }); continue; }
      const v = await judge(key, cand, locale);
      if (v.available === false) { console.error('COULD-NOT-RUN: the door has no POST /judge, so no cell can be judged; nothing was written'); process.exit(3); }
      /* An unreachable judge is not a verdict: the cell stays English and says why. Only a 404 stops the run,
         because that is the route being absent rather than a call failing. */
      if (v.available === null) { verdicts.push({ route: name, verdict: 'judge-unreachable', why: v.error }); continue; }
      judged += 1;
      verdicts.push({ route: name, verdict: v.verdict, why: v.why, error: v.error || undefined });
      if (v.verdict === 'same') { chosen = { route: name, value: cand }; break; }
    }
    if (chosen) { out[key] = chosen.value; record[key] = { decision: 'shipped', how: 'judge accepted the ' + chosen.route + ' reading', value: chosen.value, verdicts }; shipped += 1; }
    else { out[key] = key; record[key] = { decision: 'english', why: 'no reading passed the judge and the gate', verdicts }; english += 1; }
  }
  /* THE AUDIT RUNS BEFORE THE WRITE, and it is a red. A pack that already carries a translation the glossary
     refuses - a term added after the cell landed, a cell edited by hand, a pack from another route - must not be
     written again as if it were fine. Held-English cells are not violations: they are the hold the rule asks for. */
  const audit = auditPack(glossary, out, locale);
  if (audit.violations.length) {
    console.error(`GLOSSARY RED: ${audit.violations.length} landed cell(s) of ${audit.cells} in this pack do not match the rule they were landed under`);
    for (const v of audit.violations.slice(0, 60)) console.error(`  ${v.kind} ${JSON.stringify(v.key)} -> ${JSON.stringify(v.value)}${v.term ? ' [term: ' + v.term + ']' : ''}: ${v.why}`);
    if (audit.violations.length > 60) console.error(`  ... and ${audit.violations.length - 60} more`);
    console.error('nothing was written: fix those cells, or hold them English, before this pack is landed');
    process.exit(1);
  }
  if (outFile) { fs.mkdirSync(path.dirname(outFile), { recursive: true }); fs.writeFileSync(outFile, JSON.stringify(out, null, 1) + '\n'); }
  /* Counted from the record, so a resumed pass reports the whole pack rather than the slice it just did. */
  shipped = Object.values(record).filter((r) => r.decision === 'shipped').length;
  english = Object.values(record).filter((r) => r.decision === 'english').length;
  noReading = Object.values(record).filter((r) => r.why === 'no reading').length;
  for (const r of Object.values(record)) { const why = r.decision === 'english' ? (r.why || 'kept English') : null; if (why) reasons[why] = (reasons[why] || 0) + 1; }
  /* The counts a commit message quotes must describe the whole pack, not the slice this pass decided: a resumed
     run that reports "0 judge calls" for a pack of 245 judged cells would put a false price in the commit. */
  const priorCalls = (prior && prior.summary && prior.summary.judge_calls) || 0;
  const priorFree = (prior && prior.summary && prior.summary.shipped_without_judge) || 0;
  const fragInBatch = fragmentKeys ? keys.filter((k) => fragmentKeys.has(k)) : [];
  const summary = { locale, cells: keys.length, shipped, english, no_reading: noReading,
    fragments: fragmentKeys ? { in_glossary: fragmentKeys.size, in_this_batch: fragInBatch.length,
      shipped: fragInBatch.filter((k) => record[k] && record[k].decision === 'shipped').length,
      held: fragInBatch.filter((k) => record[k] && record[k].decision === 'english').length } : null,
    not_chrome: notChrome.length, carried_metadata: carried, chrome_keys: chrome ? chrome.size : null,
    judge_calls: priorCalls + judged, judge_calls_this_pass: judged,
    shipped_without_judge: priorFree + agreedFree, judge_model: JUDGE_MODEL, reasons,
    glossary: { product, file: glossaryFile, terms: glossary.length, note: glossaryNote,
      audit: { cells: audit.cells, translated: audit.translated, english: audit.english, with_term: audit.with_term, violations: 0 } } };
  if (recordFile) { fs.mkdirSync(path.dirname(recordFile), { recursive: true }); fs.writeFileSync(recordFile, JSON.stringify({ summary, cells: record }, null, 1) + '\n'); }
  console.log(`shipped ${shipped}, kept English ${english} (${noReading} with no reading), judge calls ${judged}, shipped without a judge ${agreedFree}, model ${JUDGE_MODEL}`);
  if (fragmentKeys) console.log(`fragments: ${fragInBatch.length} of ${keys.length} cell(s) are in the fragment glossary; ${summary.fragments.shipped} shipped, ${summary.fragments.held} held English`);
  for (const [why, n] of Object.entries(reasons)) console.log(`  ${n} x ${why}`);
  if (messageFile) {
    const lines = [
      `i18n ${locale}: ${shipped} cell(s) landed under the two-route + judge standard`,
      '',
      `cells: ${keys.length}; shipped ${shipped}; kept English ${english}`,
      `judge: ${JUDGE_MODEL}, ${summary.judge_calls} call(s) in total; ${summary.shipped_without_judge} cell(s) shipped on identical routes without a judge call`,
      glossary.length
        ? `glossary: ${glossary.length} term(s) for ${product}/${locale} from ${path.relative(process.cwd(), glossaryFile)}; audit of the written pack: 0 violation(s), ${audit.with_term} landed cell(s) covered by a term`
        : `glossary: none for ${product}/${locale} (${glossaryNote}), so no domain rule was applied to this batch`,
      'gate: placeholders and brace tokens identical to the English, no English left, script and length checked,',
      '      source spacing and terminal mark restored from the source where the door dropped them',
      '',
      'Every cell this batch ships is recorded with both readings, the verdicts and the gate result in the',
      'record committed beside it. The echo count must fall by the number shipped; if it does not, revert this.',
    ];
    fs.writeFileSync(messageFile, lines.join('\n') + '\n');
  }
}

function selftest() {
  const ok = (c, m) => { if (!c) { console.error('FAIL: ' + m); process.exit(1); } console.log('ok: ' + m); };
  ok(structural('Next page', 'Nächste Seite', 'de') === null, 'a clean German rendering passes the gate');
  ok(structural('Next page', 'Next page', 'de') === 'still-english', 'English left behind is refused');
  const gl = [{ term: 'Reciters', required: ['Rezitatoren'], forbidden: ['Rektoren', 'Vortragende'], why: 'reciters' },
              { term: 'reciter', required: ['Rezitator'], forbidden: ['Vorleser', 'Leser', 'Rektor'], why: 'the singular, which the picker uses' },
              { term: 'Choose a reciter', required: [], why: 'held 2026-12-23: no route produces Rezitator, so a person must supply it' }];
  ok(glossaryVerdict(gl, 'Reciters and sources', 'Vortragende und Quellen') !== null, 'a glossary term carried as the wrong word is refused whatever the judge says');
  ok(glossaryVerdict(gl, 'Reciters and sources', 'Rezitatoren und Quellen') === null, 'the required rendering passes the glossary');
  ok(glossaryVerdict(gl, 'Next page', 'Nächste Seite') === null, 'a cell without the term is not touched by the glossary');
  ok(structural('{n} pages', 'Seiten', 'de') === 'placeholder', 'a dropped placeholder is refused');
  ok(structural('Next page', 'Go', 'de') === 'too-short-for-the-source', 'a rendering far too short for the source is refused');
  ok(structural('Next page', 'Nächste Seite auf diesem Gerät für alle', 'de') === 'too-long-for-the-source', 'far too long is refused');
  ok(structural('Next page', 'التالي', 'de') === 'wrong-script', 'a rendering in the wrong script for de is refused');
  ok(restoreShape('Text: ', 'Text') === 'Text: ', 'the source colon and space are restored');
  ok(restoreShape('Ready', 'Bereit') === 'Bereit', 'nothing is invented for a source with no mark');
  const dir = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'land-'));
  const rd = path.join(dir, 'r.jsonl'); const pk = path.join(dir, 'de.json');
  const glf = path.join(dir, 'nur-i18n-glossary.json');
  fs.writeFileSync(glf, JSON.stringify({ _note: 'test', locales: { de: gl } }));
  fs.writeFileSync(pk, JSON.stringify({ 'Next page': 'Next page', 'Save': 'Save', 'Gone': 'Gone', ' days': ' days', 'Reciter': 'Reciter', 'Choose a reciter': 'Choose a reciter', complete: false, untranslated: { 'Save': 'held: a person must supply it' } }));
  fs.writeFileSync(rd, [
    JSON.stringify({ string: 'Next page', m2m: 'Nächste Seite', instruct: 'Nächste Seite', differs: false }),
    JSON.stringify({ string: 'Save', m2m: 'Speichern', instruct: 'Sichern', differs: true }),
  ].join('\n') + '\n');
  const r = spawnSync(process.execPath, [process.argv[1], '--readings', rd, '--pack', pk, '--product', 'nur', '--glossary', glf, '--locale', 'de', '--out', path.join(dir, 'out.json'), '--endpoint', 'http://127.0.0.1:9'], { encoding: 'utf8' });
  const outPack = JSON.parse(fs.readFileSync(path.join(dir, 'out.json'), 'utf8'));
  ok(outPack['Next page'] === 'Nächste Seite', 'identical routes with a clean gate ship without any judge call');
  ok(outPack['Gone'] === 'Gone', 'a cell with no reading stays English');
  ok(/shipped 2, kept English 4/.test(r.stdout), 'the summary counts shipped and English cells');
  ok(outPack.complete === false && typeof outPack.complete === 'boolean', 'complete is carried through as the boolean it was, not translated');
  ok(JSON.stringify(outPack.untranslated) === JSON.stringify({ 'Save': 'held: a person must supply it' }), 'untranslated is carried through as the map it was, untouched');
  ok(/metadata key\(s\) carried through untouched \(complete, untranslated\)/.test(r.stdout), 'and the run says which metadata it carried');
  ok(auditPack(gl, { complete: 'Komplett', untranslated: 'nicht übersetzt' }, 'de').violations.filter((v) => v.kind === 'metadata').length === 2, 'the audit calls a translated complete or untranslated a violation, which is what broke the chrome check');
  ok(/1 x held: no rendering is recorded/.test(r.stdout) && outPack['Choose a reciter'] === 'Choose a reciter', 'a term with no acceptable rendering is held English and the door is not asked');
  ok(outPack['Reciter'] === 'Rezitator', 'a source that is the term itself ships the required rendering, with no reading and no judge call');

  /* THE GLOSSARY IS A FILE PER PRODUCT, and a defect in the file stops the run instead of being skipped. */
  const missing = loadGlossary({ product: 'orbit', file: path.join(dir, 'orbit-i18n-glossary.json') });
  ok(missing.entries.length === 0 && /does not exist/.test(missing.note), 'a product with no glossary file says so by name, and applies no rule');
  ok(/no product was named/.test((() => { try { loadGlossary({ locale: 'de' }); return ''; } catch (e) { return e.message; } })()), 'a run with no product named is refused rather than defaulted');
  const bad = (obj) => { const f = path.join(dir, 'bad-i18n-glossary.json'); fs.writeFileSync(f, JSON.stringify(obj)); try { loadGlossary({ product: 'bad', locale: 'de', file: f }); return ''; } catch (e) { return e.message; } };
  ok(/has no reason/.test(bad({ locales: { de: [{ term: 'Reciters', required: ['Rezitatoren'], why: '' }] } })), 'an entry with an empty reason is refused');
  ok(/repeats the entry/.test(bad({ locales: { de: [{ term: 'verse', required: ['Vers'], why: 'x' }, { term: 'Verse', required: ['Verse'], why: 'y' }] } })), 'two entries for one term are refused');
  ok(/requires and forbids/.test(bad({ locales: { de: [{ term: 'verse', required: ['Vers'], forbidden: ['Vers'], why: 'x' }] } })), 'an entry that requires and forbids the same rendering is refused');
  ok(/no "required" list/.test(bad({ locales: { de: [{ term: 'verse', why: 'x' }] } })), 'an entry with no required list is refused instead of holding every cell');
  const tokenFile = path.join(dir, 'token-i18n-glossary.json');
  fs.writeFileSync(tokenFile, JSON.stringify({ strings: { 'TikTok hook': { must: ['tiktok'], why: 'x' } } }));
  ok(/no "locales" block/.test(loadGlossary({ product: 'prism', locale: 'de', file: tokenFile }).note), 'a glossary in the invariant-token shape is named as a different check, not silently treated as no rule');

  /* THE AUDIT: a landed cell that breaks its rule is a red; an English cell is the hold the rule asks for. */
  const audit = auditPack(gl, { 'Reciters and sources': 'Vortragende und Quellen', 'Next page': 'Nächste Seite', 'Save': 'Save', '_meta': 'x', ' days': 'Tage' }, 'de');
  ok(audit.violations.length === 2, 'the audit finds exactly the two broken cells: the glossary term and the lost leading space');
  ok(audit.violations.some((v) => v.kind === 'glossary') && audit.violations.some((v) => v.kind === 'shape'), 'and it names which rule each one broke');
  ok(audit.english === 1 && audit.cells === 4, 'the English cell is counted as a hold, and a _ key is not a cell');
  ok(auditPack(gl, { 'Reciters and sources': 'Rezitatoren und Quellen' }, 'de').violations.length === 0, 'a pack that matches its rule audits clean');

  /* END TO END: a pack already carrying a refused translation is not written again. */
  const priorOut = path.join(dir, 'prior.json'); const priorRec = path.join(dir, 'prior-record.json');
  fs.writeFileSync(priorOut, JSON.stringify({ 'Reciters and sources': 'Vortragende und Quellen' }));
  fs.writeFileSync(priorRec, JSON.stringify({ summary: { judge_calls: 1, shipped_without_judge: 0 }, cells: { 'Reciters and sources': { decision: 'shipped', value: 'Vortragende und Quellen' } } }));
  const r2 = spawnSync(process.execPath, [process.argv[1], '--readings', rd, '--pack', pk, '--product', 'nur', '--glossary', glf, '--locale', 'de', '--limit', '1', '--out', priorOut, '--record', priorRec, '--endpoint', 'http://127.0.0.1:9'], { encoding: 'utf8' });
  ok(r2.status === 1 && /GLOSSARY RED/.test(r2.stderr), 'a landed cell that breaks the glossary stops the run with a red');
  ok(JSON.parse(fs.readFileSync(priorOut, 'utf8'))['Reciters and sources'] === 'Vortragende und Quellen', 'and the pack on disk is left exactly as it was, not written over');

  /* THE AUDIT AS ITS OWN COMMAND: 0 clean, 1 a violation, 3 nothing read. */
  const clean = path.join(dir, 'clean.json'); fs.writeFileSync(clean, JSON.stringify({ 'Next page': 'Nächste Seite', 'Save': 'Save' }));
  const empty = path.join(dir, 'empty.json'); fs.writeFileSync(empty, JSON.stringify({}));
  const a1 = spawnSync(process.execPath, [process.argv[1], '--audit', clean, '--product', 'nur', '--glossary', glf, '--locale', 'de'], { encoding: 'utf8' });
  ok(a1.status === 0 && /read 1 file\(s\) of 1 named/.test(a1.stdout), 'the audit command passes a clean pack and says how many files it read');
  const a2 = spawnSync(process.execPath, [process.argv[1], '--audit', priorOut, '--product', 'nur', '--glossary', glf, '--locale', 'de'], { encoding: 'utf8' });
  ok(a2.status === 1, 'the audit command fails a pack that breaks its rule');
  const a3 = spawnSync(process.execPath, [process.argv[1], '--audit', empty, '--product', 'nur', '--glossary', glf, '--locale', 'de'], { encoding: 'utf8' });
  ok(a3.status === 3, 'the audit command exits 3 when the pack held no cell');
  const a4 = spawnSync(process.execPath, [process.argv[1], '--audit', clean, '--product', 'nur', '--glossary', glf, '--locale', 'fr'], { encoding: 'utf8' });
  ok(a4.status === 3 && /no rule was applied/.test(a4.stderr), 'an audit in a language the glossary does not cover exits 3 instead of passing an unchecked pack');

  fs.rmSync(dir, { recursive: true, force: true });
  console.log('self-test passed: the gate refuses English, a dropped placeholder, the wrong script and the wrong length; the shape is restored from the source; identical routes ship free; a cell with no reading stays English; a glossary entry with no reason, a repeated term or a self-contradicting rendering stops the run; a landed cell that breaks its rule is a red and the pack is not written; the audit command exits 0, 1 and 3 for clean, broken and empty');
}

if (IS_PROGRAM) { if (process.argv.includes('--selftest')) selftest(); else main(); }
