/* Every app opens on its own mark.
   The first-open screen draws one mark per app, from a table keyed by app id. Four apps - tv, system,
   accounts, cloud - had no entry, so each of them opened on the same fallback glyph and four unrelated
   programs showed one picture. A missing entry is silent by construction: the fallback is a mark, so
   nothing looks broken. This makes it loud at build time instead. */
import { readFileSync } from 'node:fs';
const fail = (m) => { console.error('overture: FAIL - ' + m); process.exit(1); };

const overture = readFileSync(new URL('../src/overture.js', import.meta.url), 'utf8');
const ofBlock = overture.slice(overture.indexOf('const OF = {'), overture.indexOf('};', overture.indexOf('const OF = {')));
const of = Object.fromEntries([...ofBlock.matchAll(/([A-Za-z'-]+):\s*'([a-z]+)'/g)].map((m) => [m[1], m[2]]));

const icons = readFileSync(new URL('../src/icons.js', import.meta.url), 'utf8');
const mBlock = icons.slice(icons.indexOf('const M = {'), icons.indexOf('};', icons.indexOf('const M = {')));
const marks = new Set([...mBlock.matchAll(/^\s{2}([a-zA-Z]+):/gm)].map((m) => m[1]));

const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
const appsBlock = main.slice(main.indexOf('export const APPS = {'), main.indexOf('};', main.indexOf('export const APPS = {')));
const ids = [...appsBlock.matchAll(/^\s{2}([a-zA-Z]+):\s*\{/gm)].map((m) => m[1]);

if (!ids.length) fail('no app ids could be read from src/main.js, so this check would pass by reading nothing');
const missing = ids.filter((id) => !of[id]);
const dangling = ids.filter((id) => of[id] && !marks.has(of[id]));
console.log('overture: ' + ids.length + ' app ids, ' + ids.filter((id) => of[id]).length + ' with their own mark');
if (missing.length) fail('no first-open mark for: ' + missing.join(', ') + ' - each would open on the shared fallback glyph');
if (dangling.length) fail('these apps name a mark that icons.js does not draw: ' + dangling.map((id) => id + ' -> ' + of[id]).join(', '));
console.log('overture: every app opens on a mark of its own');
