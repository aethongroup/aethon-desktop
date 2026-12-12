/* L() must resolve through the same dictionary as T(), or a string can be in the product, in the packs, and
 * in no key list - which is how eight strings became invisible to both i18n gates.
 *
 * This pulls the real T() and L() out of the page and runs them against a pack, so the assertion is about the
 * shipped code and not about a copy of it.
 */
import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../prism/desk-src/app/index.html', import.meta.url), 'utf8');
const grab = (startMarker, endMarker) => {
  const a = html.indexOf(startMarker);
  if (a < 0) throw new Error('missing ' + startMarker);
  const b = html.indexOf(endMarker, a);
  if (b < 0) throw new Error('missing ' + endMarker);
  return html.slice(a, b + endMarker.length);
};
const tSrc = grab('const T=k=>{', '\n};');
const lStart = html.indexOf('const L=(en,arn)=>');
const lSrc = html.slice(lStart, html.indexOf('\n', lStart));

const run = (lang, XT, ar) => {
  const ctx = {
    I18N: { en: { t_refresh: 'Refresh' }, ar: { t_refresh: 'تحديث' } },
    LANG: lang, XT, ar: () => ar,
    bidiNum: (s) => s,
    console,
  };
  vm.createContext(ctx);
  vm.runInContext(tSrc, ctx);
  vm.runInContext(lSrc, ctx);
  vm.runInContext('globalThis.__T=T;globalThis.__L=L;', ctx);
  return { T: ctx.__T, L: ctx.__L };
};

let pass = 0, fail = 0;
const ok = (n, c) => { if (c) { pass++; console.log('ok: ' + n); } else { fail++; console.log('FAIL: ' + n); } };

const de = run('de', { Refresh: 'Aktualisieren', 'Show the whole timeline': 'Ganze Zeitleiste zeigen' }, false);
ok('a raw English key reaches the pack through T', de.T('Refresh') === 'Aktualisieren');
ok('L reaches the same pack for the same key', de.L('Refresh', 'تحديث') === 'Aktualisieren');

const en = run('en', null, false);
ok('English stays English when no pack is loaded', en.L('Refresh', 'تحديث') === 'Refresh');

const ar = run('ar', null, true);
ok('with no pack, Arabic still answers from the literal at the call site', ar.L('Refresh', 'تحديث') === 'تحديث');

const arPack = run('ar', { Refresh: 'تحديث' }, true);
ok('with a pack, Arabic answers from the pack, not the literal', arPack.L('Refresh', 'nonsense') === 'تحديث');

console.log(`${fail ? 'FAIL' : 'PASS'}: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
