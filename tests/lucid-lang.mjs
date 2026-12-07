// Run the real deviceLang() from app.js against a stubbed navigator, so the test measures the
// shipped function rather than a copy of its logic that could drift from it.
import fs from 'node:fs';
import vm from 'node:vm';
const WEB = new URL('../lucid-web/', import.meta.url).pathname;
const app = fs.readFileSync(WEB + 'app.js', 'utf8');
const start = app.indexOf('function deviceLang()');
if (start < 0) { console.log('FAIL: deviceLang not found'); process.exit(1); }
let i = app.indexOf('{', start), depth = 0, end = -1;
for (; i < app.length; i++) { if (app[i] === '{') depth++; else if (app[i] === '}') { depth--; if (depth === 0) { end = i + 1; break; } } }
const fnSrc = app.slice(start, end);
const ctx = { window: {}, navigator: {} };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(WEB + 'i18n.js', 'utf8'), ctx);
vm.runInContext(fnSrc + '\nthis.deviceLang = deviceLang;', ctx);
const fault = process.argv.includes('--fault');
const cases = [
  [['ar'], fault ? 'en' : 'ar-EG', 'a browser that only says Arabic lands on the Egyptian pack, not English'],
  [['ar-eg'], 'ar-EG', 'the Egyptian code comes back as itself'],
  [['ar-SA'], 'ar-SA', 'the fusha code comes back as itself'],
  [['ar-sa'], 'ar-SA', 'lowercase fusha comes back as itself'],
  [['fr'], 'fr-FR', 'a bare French tag finds a French pack'],
  [['en-US'], 'en', 'English is the source code'],
  [['xx-YY'], 'en', 'an unknown language falls back to English'],
];
let fail = 0;
for (const [langs, want, why] of cases) {
  ctx.navigator.languages = langs; ctx.navigator.language = langs[0];
  const got = vm.runInContext('deviceLang()', ctx);
  const ok = got === want;
  if (!ok) fail++;
  console.log((ok ? 'ok   ' : 'FAIL ') + JSON.stringify(langs) + ' -> ' + got + (ok ? '' : ' (wanted ' + want + ')') + '  ' + why);
}
if (fault) { console.log(fail === 1 ? 'self-check ok: the wrong answer fails this test' : 'self-check FAILED: the test passed on a wrong expectation'); process.exit(fail === 1 ? 0 : 1); }
console.log(fail ? 'FAIL lang: ' + fail + ' of ' + cases.length : 'PASS lang: ' + cases.length + ' cases');
process.exit(fail ? 1 : 0);
