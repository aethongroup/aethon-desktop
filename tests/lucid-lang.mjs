#!/usr/bin/env node
/* The opening language, as a rule rather than a hope: LUCID opens in its own fixed default and nothing
 * in the web tree reads the device's language.
 *
 * This file used to prove the opposite - that deviceLang() turned an Arabic phone into the Arabic pack -
 * and it is now the gate on his rule of 2026-12-25: no app may pick its language from the device; every
 * app opens in one chosen default and the person changes it in Settings. The behavioural half of the
 * proof (a real page load under a foreign device language, a pick in Settings, a reload) is
 * tests/lucid-language-boot.mjs and the language probe in tools/qa/lang-probe.js; this is the static
 * half, so a device read cannot come back without a red.
 */
import fs from 'node:fs';
const WEB = new URL('../lucid-web/', import.meta.url).pathname;
const files = ['app.js', 'index.html', 'i18n.js'];
const results = [];
const ck = (name, ok, detail) => { results.push(ok); console.log((ok ? 'ok   ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); };

const src = Object.fromEntries(files.map(f => [f, fs.readFileSync(WEB + f, 'utf8')]));

for (const f of files) {
  const hits = src[f].split('\n').map((l, i) => [i + 1, l]).filter(([, l]) => /navigator\.languages?\b/.test(l));
  ck('no device-language read in ' + f, hits.length === 0, hits.map(([n, l]) => 'line ' + n + ': ' + l.trim().slice(0, 60)).join(' | '));
}
ck('the fixed default is English', /const DEFAULT_LANG = 'en';/.test(src['app.js']));
ck('a fresh record opens in that default', /lang: DEFAULT_LANG, langAuto: false,/.test(src['app.js']));
ck('a record that followed the device opens in the default', /if \(s\.langAuto \|\| !s\.lang\) \{ s\.lang = DEFAULT_LANG; s\.langAuto = false; \}/.test(src['app.js']));
ck('the pre-paint writes the default when nothing is stored', /document\.documentElement\.lang='en';\s*\n\s*document\.documentElement\.dir='ltr';/.test(src['index.html']));
ck('no "follow the device" option in the picker', !/value="auto"/.test(src['index.html']) && !/autoOpt/.test(src['app.js']));

const bad = results.filter(x => !x).length;
console.log(bad ? 'FAIL lang: ' + bad + ' of ' + results.length : 'PASS lang: ' + results.length + ' checks');
process.exit(bad ? 1 : 0);
