#!/usr/bin/env node
/* Planted cases for the pack allowlist in pack_source.mjs.
 *
 * The rule these exist for: "every .json in i18n/ is a pack" wrote a window.__I18NPACK=<report>; sibling
 * for LUCID's four report files into every staged tree, so the payload carried 257 web files while the
 * site served 253. The fix is an allowlist - a pack is named like a language code AND the product declares
 * it - and an allowlist nobody has watched reject the next report file is a rule nobody has tested.
 *
 * Case 2 is the one the reviewer asked for: a fifth invented report name, flat strings, no nesting to give
 * it away. Only the name and the declaration can refuse it, and both are exercised.
 *
 * Usage: node tools/i18n/pack_source.selftest.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { emitPacks, loaderNamespace, checkLoaderNamespace } from './pack_source.mjs';

let fails = 0;
const ok = (name, cond, detail = '') => {
  console.log(`  ${name.padEnd(62)} ${cond ? 'ok' : 'WRONG'}`);
  if (!cond) { fails += 1; if (detail) console.log('    ' + detail.split('\n').join('\n    ')); }
};

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'packsel-'));
const app = (name, files, i18nJs) => {
  const dir = path.join(tmp, name);
  fs.mkdirSync(path.join(dir, 'i18n'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><title>t</title>\n');
  if (i18nJs) fs.writeFileSync(path.join(dir, 'i18n.js'), i18nJs);
  for (const [f, body] of Object.entries(files)) fs.writeFileSync(path.join(dir, 'i18n', f), body);
  return dir;
};
const flat = (o) => JSON.stringify(o, null, 1);
const quiet = () => {};

try {
  /* 1. The LUCID model: the declaration is window.<NAME>LANGS in i18n.js, the packs are declared codes,
   *    and the report files beside them are not. */
  const lucid = app('lucid', {
    'en-US.json': flat({ Hello: 'Hello' }),
    'ar-EG.json': flat({ nav: { home: 'الرئيسية' } }),          // nested, the way FORGE's packs are
    'coverage.json': flat({ Hello: 'Hello', Bye: 'Bye' }),      // the fifth invented report name
    'origin.json': flat({ rule: 'machine', packs: { 'ar-EG': 'ai' } }),
    'aaa.json': flat({ Hello: 'Hello' }),                        // code-shaped, never declared
  }, "window.LUCID_LANGS = [['en-US','English'],['ar-EG','العربية (مصر)']];\n");
  let lines = [];
  let r = emitPacks(lucid, (m) => lines.push(m));
  const written = fs.readdirSync(path.join(lucid, 'i18n')).filter((f) => f.endsWith('.js')).sort();
  ok('declared codes: exactly the declared packs are written', JSON.stringify(written) === '["ar-EG.js","en-US.js"]', written.join(' '));
  ok('a nested pack is still a pack', written.includes('ar-EG.js'));
  ok('a fifth invented report name does not become a pack', !written.includes('coverage.js'));
  ok('a report that is not code-named does not become a pack', !written.includes('origin.js'));
  ok('a code-shaped file the product never declared does not become a pack', !written.includes('aaa.js'));
  ok('every refusal is named in the output', ['coverage.json', 'origin.json', 'aaa.json'].every((n) => lines.join(' ').includes(n)), lines.join('\n'));
  ok('the returned pack list is the files that exist', r.packs.every((p) => fs.existsSync(path.join(lucid, 'i18n', p))) && r.packs.length === written.length, JSON.stringify(r.packs));

  /* 2. The PRISM/CORTEX model: i18n/index.json declares the codes. */
  const prism = app('prism', {
    'index.json': flat({ languages: ['af', 'am'], generated: 'x' }),
    'af.json': flat({ Hello: 'Hallo' }),
    'am.json': flat({ Hello: 'ሰላም' }),
    'notice.json': flat({ rule: 'machine' }),
  });
  r = emitPacks(prism, quiet);
  ok('index.json languages: declared packs only', JSON.stringify(r.packs) === '["af.js","am.js"]', JSON.stringify(r.packs));
  ok('index.json itself is never a pack', !r.packs.includes('index.js'));

  /* 3. The FORGE model: no declaration at all, every code-named .json is a pack. */
  const forge = app('forge', {
    'af.json': flat({ nav: { home: 'Tuis' } }),
    'am.json': flat({ nav: { home: 'መነሻ' } }),
    'index.json': flat({ note: 'not a pack' }),
  });
  r = emitPacks(forge, quiet);
  ok('no declaration: every code-named .json is a pack', JSON.stringify(r.packs) === '["af.js","am.js"]', JSON.stringify(r.packs));

  /* 4. A second run writes nothing: the same tree produces the same packs. */
  const again = emitPacks(forge, quiet);
  ok('a second run writes nothing', again.written === 0, String(again.written));

  /* 5. A declaration that cannot be read fails loudly. Silently generating nothing is the failure this
   *    module exists to prevent: the app would paint English and every gate would stay green. */
  const broken = app('broken', { 'af.json': flat({ Hello: 'Hallo' }), 'index.json': '{"languages": []}' });
  let threw = '';
  try { emitPacks(broken, quiet); } catch (e) { threw = e.message; }
  ok('an unreadable declaration throws instead of generating nothing', /names no code/.test(threw), threw);

  /* 6. A product whose packs are tracked .js has no pack .json and must not be refused for it. */
  const jsmodel = app('jsmodel', { 'en-US.js': 'window.__I18NPACK={"Hello":"Hello"};\n', 'ar-EG.js': 'window.__I18NPACK={"Hello":"x"};\n' },
    "window.LUCID_LANGS = [['en-US','English'],['ar-EG','x']];\n");
  r = emitPacks(jsmodel, quiet);
  ok('.js-only product generates nothing and refuses nothing', r.packs.length === 0 && r.skipped.length === 0, JSON.stringify(r));

  /* 7. THE DEFECT THIS FILE WAS FIXED FOR, PLANTED. LUCID's loader reads window.LUCIDTR; 1.10.121's APK
   *    shipped every pack as window.__I18NPACK, so Arabic fell back to English on the phone while every
   *    count said 104 of 104. Two cases: the loader's namespace is read out of the app, and a pack that
   *    does not define it is a red row rather than a translated language. */
  const nsApp = app('nsapp', { 'ar.json': flat({ 'New chat': 'محادثة جديدة' }) },
    "const packOf = (code) => (window.LUCIDTR && window.LUCIDTR[code]) || {};\nif (window.LUCIDTR && window.LUCIDTR['ar']) {}\n");
  ok('the namespace is read out of the app that reads it', loaderNamespace(nsApp) === 'LUCIDTR', String(loaderNamespace(nsApp)));
  emitPacks(nsApp, quiet);
  const emitted = fs.readFileSync(path.join(nsApp, 'i18n', 'ar.js'), 'utf8');
  ok('an emitted pack defines the namespace the loader reads', /^window\.LUCIDTR=window\.LUCIDTR\|\|\{};/.test(emitted), emitted.slice(0, 60));
  ok('a pack in the loader namespace passes the package check', checkLoaderNamespace(nsApp, quiet) === 0, 'rc');
  fs.writeFileSync(path.join(nsApp, 'i18n', 'ar.js'), 'window.__I18NPACK={"New chat":"محادثة جديدة"};\n');
  ok('a pack in the wrong namespace is refused, not counted as complete', checkLoaderNamespace(nsApp, quiet) === 1, 'rc');

  /* 8. A hand-written pack is not a stale generated one: LUCID's ar.js carries a header and 335 keys where
   *    its .json carries 333, so regenerating it would drop the header and lose two strings. */
  const hand = app('hand', { 'ar.json': flat({ 'New chat': 'x' }) },
    "const packOf = (code) => (window.LUCIDTR && window.LUCIDTR[code]) || {};\n");
  const handwritten = '/* ar - written by hand */\nwindow.LUCIDTR = window.LUCIDTR || {};\nwindow.LUCIDTR["ar"] = {"New chat":"محادثة جديدة","Only in the hand file":"نص"};\n';
  fs.writeFileSync(path.join(hand, 'i18n', 'ar.js'), handwritten);
  const kept = emitPacks(hand, quiet);
  ok('a hand-written pack is kept as it is', kept.written === 0 && fs.readFileSync(path.join(hand, 'i18n', 'ar.js'), 'utf8') === handwritten, String(kept.written));
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

if (fails) {
  console.log(`FAIL: ${fails} planted case(s) did not behave; an allowlist nobody has watched reject a report file is not a rule`);
  process.exit(1);
}
console.log('pack_source allowlist: every planted case behaves');
