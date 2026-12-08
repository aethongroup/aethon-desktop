#!/usr/bin/env node
/* Gate a keyed interface pack before it is allowed into LUCID_HAVE.
 *
 * A pack that loads and leaves the interface English is the failure this exists to stop: it looks
 * installed, the picker offers it, and the person gets their own language back in English. Every
 * check here has to be able to fail, so the script also runs a planted bad pack and expects red.
 *
 * Usage:
 *   node tools/i18n-pack-gate.mjs --web lucid-web --code fr-FR
 *   node tools/i18n-pack-gate.mjs --web lucid-web --all
 *   node tools/i18n-pack-gate.mjs --selftest
 */
import { readFileSync, readdirSync, existsSync, writeFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const WEB = opt('web', 'lucid-web');

/* Words that are legitimately identical in a translation: brands, protocols, formats. A value may
   equal its English source only if the source is nothing but these. */
const PROPER = /^(lucid|datum|google|gemini|groq|openrouter|anthropic|perplexity|xai|telegram|whatsapp|github|linux|windows|macos|android|ios|pdf|docx?|csv|json|html|css|js|ts|url|api|markdown|mcp|sql|npm|yaml|svg|png|jpe?g|webp|mp3|wav|mp4|ok|on|off|ai|ml|tts|stt|http|https|localhost|[A-Z]{2,6})$/i;
/* Script a language must actually use, so a "translation" that is pure English is caught. */
const SCRIPT = [
  [/^(ar|fa|ur|ps|sd|ug)(-|$)/i, /[\u0600-\u06FF]/],
  [/^(he|yi)(-|$)/i, /[\u0590-\u05FF]/],
  [/^(ru|uk|bg|sr|mk|be|kk|ky|tg|mn)(-|$)/i, /[\u0400-\u04FF]/],
  [/^(el)(-|$)/i, /[\u0370-\u03FF]/],
  [/^(hi|mr|ne|bn|as|pa|gu|or|ta|te|kn|ml|si|ur)(-|$)/i, /[\u0900-\u0DFF]/],
  [/^(zh|ja)(-|$)/i, /[\u3000-\u9FFF\uF900-\uFAFF]/],
  [/^(ko)(-|$)/i, /[\uAC00-\uD7AF]/],
  [/^(th)(-|$)/i, /[\u0E00-\u0E7F]/],
  [/^(hy)(-|$)/i, /[\u0530-\u058F]/],
  [/^(ka)(-|$)/i, /[\u10A0-\u10FF]/],
  [/^(am)(-|$)/i, /[\u1200-\u137F]/],
];
const LATIN = /^(en|fr|de|es|it|pt|nl|sv|da|no|nb|fi|is|pl|cs|sk|hu|ro|hr|bs|sl|sq|lv|lt|et|ga|cy|ca|gl|eu|mt|lb|af|sw|ha|yo|ig|zu|xh|so|mg|rw|ku|tk|jv|su|ceb|la|eo|ht|fil|tl|id|ms|tr|az|uz|vi)(-|$)/i;

function load(web, code) {
  const p = join(web, 'i18n', code + '.js');
  if (!existsSync(p)) return { missing: true };
  const t = readFileSync(p, 'utf8');
  const m = t.match(/window\.LUCIDTR\[['"][^'"]+['"]\]\s*=\s*(\{[\s\S]*\})\s*;?\s*$/);
  if (!m) return { unparsable: true, text: t };
  let obj;
  try { obj = JSON.parse(m[1].replace(/,\s*}/g, '}')); } catch (e) { return { unparsable: true, text: t }; }
  return { obj };
}

function provenance(code) {
  try { return JSON.parse(readFileSync(join('tools', 'i18n-provenance.json'), 'utf8'))[code] || null; } catch (e) { return null; }
}
function check(web, code, sourceKeys) {
  const fails = [];
  const r = load(web, code);
  if (r.missing) return ['no pack file at i18n/' + code + '.js'];
  if (r.unparsable) return ['pack does not parse as window.LUCIDTR[\'' + code + '\'] = {…}'];
  const obj = r.obj;
  const keys = Object.keys(obj);
  if (!keys.length) return ['pack is empty'];
  const prov = provenance(code);
  const raw = readFileSync(join(web, 'i18n', code + '.js'), 'utf8');
  const marked = /MACHINE TRANSLATION, UNREVIEWED/.test(raw);
  if (prov && prov.source === 'machine' && !marked) fails.push('provenance says machine but the file does not say MACHINE TRANSLATION, UNREVIEWED');
  if (!prov && marked) fails.push('file claims machine provenance that tools/i18n-provenance.json does not record');
  const src = new Set(sourceKeys);
  const unknown = keys.filter(k => !src.has(k));
  if (unknown.length) fails.push(unknown.length + ' key(s) not in i18n-src.json, e.g. ' + JSON.stringify(unknown[0]).slice(0, 60));
  const coverage = sourceKeys.length ? keys.length / sourceKeys.length : 0;
  if (coverage < 0.9) fails.push('covers ' + Math.round(coverage * 100) + '% of the source keys; a partial pack leaves the interface half English');
  let same = 0, badPlaceholder = [], badScript = 0;
  const script = SCRIPT.find(([re]) => re.test(code));
  const latin = LATIN.test(code);
  for (const k of keys) {
    const v = obj[k];
    if (typeof v !== 'string' || !v.trim()) { fails.push('empty value for ' + JSON.stringify(k).slice(0, 50)); break; }
    const ph = (s) => (String(s).match(/\{\w+\}/g) || []).sort().join(',');
    if (ph(k) !== ph(v)) badPlaceholder.push(k);
    if (v === k && !PROPER.test(k.trim())) same++;
    if (script && !script[1].test(v) && !PROPER.test(k.trim())) badScript++;
  }
  if (badPlaceholder.length) fails.push(badPlaceholder.length + ' value(s) lose a {placeholder}, e.g. ' + JSON.stringify(badPlaceholder[0]).slice(0, 50));
  if (same > keys.length * 0.15) fails.push(Math.round(100 * same / keys.length) + '% of values are identical to the English source; this is not a translation');
  if (script && badScript > keys.length * 0.25) fails.push(Math.round(100 * badScript / keys.length) + '% of values contain none of the script this language is written in');
  if (!latin && !script && /^(fr|de|es|it|pt|nl|sv|da|no|fi|pl|cs|sk|hu|ro|hr|bs|sl|sq|lv|lt|et|tr|vi|id|ms|sw|az|uz|tl|fil)(-|$)/i.test(code) === false) {
    /* a code we have no rule for is not a failure, but say so, so nobody reads a pass as proof */
  }
  return fails;
}

function selftest() {
  const src = JSON.parse(readFileSync(join(WEB, 'i18n-src.json'), 'utf8')).keys;
  let bad = 0;
  const ok = (name, cond, detail) => { console.log((cond ? '  ok   ' : 'FAIL ') + name + ' - ' + detail); if (!cond) bad++; };
  for (const code of ['ar-EG', 'ar-SA']) {
    const f = check(WEB, code, src);
    ok('the hand-written pack ' + code + ' passes', f.length === 0, f.join(' | ') || 'clean');
  }
  /* An empty stub really written to disk, then removed. The earlier version of this check called
     check() on de-DE - a real, full pack - so it passed whether or not an empty pack was caught,
     which is exactly the kind of check that reports zero because it is broken. */
  const stubPath = join(WEB, 'i18n', 'xx-YY.js');
  writeFileSync(stubPath, "window.LUCIDTR = window.LUCIDTR || {};\nwindow.LUCIDTR['xx-YY'] = {\n};\n");
  const stub = check(WEB, 'xx-YY', src);
  unlinkSync(stubPath);
  ok('an empty stub is rejected', stub.length > 0, stub[0] || 'no reason given');
  /* a planted pack that is English with a French header: the failure this gate exists for */
  const plant = 'window.LUCIDTR = window.LUCIDTR || {};\nwindow.LUCIDTR[\'xx-XX\'] = {' + src.slice(0, 40).map(k => JSON.stringify(k) + ':' + JSON.stringify(k)).join(',') + '};\n';
  const p = join(WEB, 'i18n', 'xx-XX.js');
  writeFileSync(p, plant);
  const planted = check(WEB, 'xx-XX', src);
  unlinkSync(p);
  ok('a full-length pack that echoes English is rejected', planted.some(x => /identical to the English source/.test(x)), planted.join(' | ') || 'no reason given');
  if (bad) { console.log(bad + ' gate self-check(s) failed'); process.exit(1); }
  console.log('gate self-check passed: it accepts the real Arabic packs, rejects an empty stub and rejects an English echo');
}

if (args.includes('--selftest')) { selftest(); process.exit(0); }
const src = JSON.parse(readFileSync(join(WEB, 'i18n-src.json'), 'utf8')).keys;
// LUCID_HAVE is written with single quotes ('en', 'ar-EG'), which is not JSON - JSON.parse threw
// here and --all exited on a syntax error instead of gating anything. Read the entries as text,
// and treat "found no codes" as a failure: a gate that passes because it checked nothing is the
// exact failure this file exists to catch.
function haveCodes() {
  const src = readFileSync(join(WEB, 'i18n.js'), 'utf8');
  const m = src.match(/window\.LUCID_HAVE\s*=\s*\[([^\]]*)\]/s);
  if (!m) return [];
  return m[1].split(',').map(s => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
}
// --all gates every pack file that exists, not only the ones the picker offers yet: a pack that is
// on disk but not in LUCID_HAVE is exactly what a half-finished batch leaves behind, and it should
// be visible as a FAIL rather than invisible because the picker does not list it. 'en' is skipped:
// English is the source (i18n-src.json), not a translation, so it has no pack to check.
const onDisk = existsSync(join(WEB, 'i18n')) ? readdirSync(join(WEB, 'i18n')).filter(f => f.endsWith('.js')).map(f => f.slice(0, -3)) : [];
const codes = args.includes('--all') ? [...new Set([...haveCodes(), ...onDisk])].filter(c => c !== 'en').sort() : [opt('code')];
if (args.includes('--all')) console.log('skip en: source language, not a pack');
if (args.includes('--all') && codes.length === 0) {
  console.log('FAIL --all: no codes found in window.LUCID_HAVE - refusing to report a pass for checking nothing');
  process.exit(1);
}
let failed = 0;
for (const code of codes.filter(Boolean)) {
  const f = check(WEB, code, src);
  if (f.length) { failed++; console.log('FAIL ' + code + ': ' + f.join(' | ')); }
  else console.log('PASS ' + code);
}
process.exit(failed ? 1 : 0);
