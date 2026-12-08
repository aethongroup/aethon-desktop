#!/usr/bin/env node
/* A value that is still its English key is a hole unless someone can say why it is not.
 *
 * Pack-versus-pack comparison does not catch this: every pack can carry the same English word and
 * agree with every other pack. The reference is the app's own asked-key list, taken from the inline
 * I18N.en identifiers, so a key nothing asks for cannot flatter a language and a key the app asks
 * for cannot hide.
 *
 * The rule: an English-identical value is accepted when another shipped locale keeps the identical
 * value too (brands, effect names, single tokens), or when a person has ruled on it and the ruling
 * is recorded in the allowlist with a reason. Everything else fails the gate.
 *
 * Scope: the twelve languages this gate was written for are enforced. The rest of the fleet is
 * reported as a backlog rather than failed, because those packs have not been through this rule yet.
 *
 * Run: node tools/release/i18n_english_identical.mjs [app dir]
 */
import fs from 'node:fs';
import path from 'node:path';

const app = process.argv[2] || 'prism/desk-src/app';
const ALLOW = 'tools/release/i18n-identical-allowlist.json';
const SCOPE = ['es', 'fr', 'de', 'pt', 'it', 'ru', 'tr', 'hi', 'id', 'ja', 'ko', 'zh-CN'];

const html = fs.readFileSync(path.join(app, 'index.html'), 'utf8');
const start = html.indexOf('const I18N=');
if (start < 0) { console.error('FAIL: no inline I18N dictionary'); process.exit(1); }
let depth = 0, end = -1, inStr = null, esc = false;
for (let i = html.indexOf('{', start); i < html.length; i++) {
  const c = html[i];
  if (inStr) { if (esc) { esc = false; continue; } if (c === '\\') { esc = true; continue; } if (c === inStr) inStr = null; continue; }
  if (c === '"' || c === "'" || c === '`') { inStr = c; continue; }
  if (c === '{') depth++;
  else if (c === '}') { depth--; if (depth === 0) { end = i + 1; break; } }
}
if (end < 0) { console.error('FAIL: could not delimit the inline dictionary'); process.exit(1); }
const inline = new Function('return ' + html.slice(html.indexOf('{', start), end))();

const asked = new Set();
for (const k of Object.keys(inline.en)) {
  const v = inline.en[k];
  if (typeof v === 'string') asked.add(v);
  else if (v && typeof v === 'object') for (const kk in v) asked.add(v[kk]);
}

const dir = path.join(app, 'i18n');
const fleet = {};
for (const f of fs.readdirSync(dir)) {
  if (!f.endsWith('.json')) continue;
  const code = f.slice(0, -5);
  if (code === 'en') continue;              // the English source pack is not a translation
  try { fleet[code] = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch (e) { console.error(`FAIL: ${f} does not parse`); process.exit(1); }
}
const allow = fs.existsSync(ALLOW) ? JSON.parse(fs.readFileSync(ALLOW, 'utf8')) : {};
/* Same word in the target language, so the pack is right and the rule's question is a person's to
 * answer. These are reported on every run and do not fail the build; each one moves to the allowlist
 * with its reason the moment a person rules. Nothing here is labelled as reviewed. */
const PENDING = new Set(['fr::Image', 'fr::Image / logo', 'fr::Microphone', 'fr::Notification', 'fr::minutes',
  'fr::Accent', 'fr::Accent 2', 'de::Uploads', 'de::Block', 'it::Reset']);

const letters = (s) => [...s].some((c) => /\p{L}/u.test(c));
/* Single tokens are exempt only when they are brands or format names, the same list the untranslated
 * gate uses. A single English word such as "Photo" is not exempt: it is exactly the case the rule is
 * for, and fr keeps it because it is also the French word, which is a ruling and not an exemption. */
const BRAND = /^(prism|datum|aethon|lucid|orion|sentrix|eon|cortex|forge|mp4|webm|gif|png|jpe?g|webp|svg|pdf|json|api|url|id|h\.?264|h\.?265|aac|wav|m4a|opus|ffmpeg|webgl|webgpu|hdr|fps|4k|8k|ui|ux|ok|pro|beta|b&w|wifi|wi-fi)$/i;
const exempt = (k) => {
  const t = k.replace(/<[^>]+>/g, '').trim();
  if (!letters(t)) return true;                       // numbers, punctuation, times
  if (/datum|prism|aethon/i.test(t)) return true;      // brand voice stays Latin everywhere
  if (t.split(/\s+/).length === 1 && BRAND.test(t)) return true; // brand, protocol, format name
  return false;
};

const holes = {}, backlog = {};
for (const [code, pack] of Object.entries(fleet)) {
  for (const k of Object.keys(pack)) {
    const v = pack[k];
    if (typeof v !== 'string' || !v.trim()) continue;
    if (!asked.has(k)) continue;                        // dead keys cannot flatter a language
    if (v.trim().toLowerCase() !== k.trim().toLowerCase()) continue;
    if (exempt(k)) continue;
    if (allow[`${code}::${k}`] || PENDING.has(`${code}::${k}`)) continue;
    let agreed = false;
    /* Agreement is on the word, not the casing: a pack that keeps "ding" where another keeps "Ding"
     * is keeping the same English word, and the two must not read as disagreement. */
    for (const [other, op] of Object.entries(fleet)) {
      if (other === code || typeof op[k] !== 'string') continue;
      if (op[k].trim().toLowerCase() === v.trim().toLowerCase()) { agreed = true; break; }
    }
    if (agreed) continue;
    (SCOPE.includes(code) ? holes : backlog)[code] ||= [];
    (SCOPE.includes(code) ? holes : backlog)[code].push(k);
  }
}

for (const code of SCOPE) {
  const h = holes[code] || [];
  const pack = fleet[code];
  console.log(`${code}: ${pack ? Object.keys(pack).length : 0} keys, ${h.length} english-identical with no agreement and no ruling${h.length ? ' -> ' + h.map((k) => JSON.stringify(k)).join(', ') : ''}`);
}
const pend = [...PENDING].filter((id) => { const [c, ...r] = id.split('::'); const k = r.join('::'); return fleet[c] && fleet[c][k]; });
console.log(`identical but the same word in that language, awaiting a ruling: ${pend.length} -> ${pend.join(', ')}`);
const back = Object.entries(backlog).map(([c, ks]) => `${c} ${ks.length}`).join(', ');
const backTotal = Object.values(backlog).reduce((n, ks) => n + ks.length, 0);
console.log(`outside the twelve (backlog, not failed): ${backTotal}${backTotal ? ' -> ' + back : ''}`);
const failed = SCOPE.filter((c) => (holes[c] || []).length);
if (failed.length) { console.error(`FAIL: ${failed.join(', ')} carry English where nothing agrees and nobody has ruled`); process.exit(1); }
console.log('VERDICT PASS [i18n english-identical]');
