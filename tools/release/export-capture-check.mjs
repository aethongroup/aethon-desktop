#!/usr/bin/env node
/* Which surface does the export record?
 *
 * Why: PRISM's WebM path recorded the editor's own preview canvas, so everything the preview painted
 * landed inside the file. A dashed selection box shipped inside an export that way. MP4 draws on its own
 * canvas and was never affected, which is why it survived: the default tile was clean.
 *
 * Hiding the overlays for the duration of the export would paper over it and leave the next overlay to be
 * found the same way, so the fix is structural and this checks the structure: an export function may draw
 * on a canvas it made itself, and may not record the preview.
 *
 *   node tools/release/export-capture-check.mjs [app dir]      (default prism/desk-src/app)
 *
 * Exit 0 clean, 1 the export records the editor, 2 the page could not be read.
 */
import fs from 'node:fs';
import path from 'node:path';

const app = process.argv[2] || 'prism/desk-src/app';
let html;
try { html = fs.readFileSync(path.join(app, 'index.html'), 'utf8'); }
catch (e) { console.error('FAIL [export capture]: cannot read ' + app + '/index.html'); process.exit(2); }

/* The export functions, read from their first line to the end of the region they own. Brace matching
   over the whole page is not reliable here: a regex or a template literal inside any other function can
   swallow the rest of the file. A window is enough to see which surface the function records. */
function body(name) {
  const i = html.indexOf(`async function ${name}(`);
  if (i < 0) return null;
  const rest = html.slice(i + 10);
  const next = rest.search(/\n(?:async )?function /);
  return html.slice(i, i + 10 + (next < 0 ? 4000 : next));
}

const strip = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const exports = ['exportWebm', 'exportMp4'];
const bad = [];
for (const fn of exports) {
  const raw = body(fn);
  const b = raw == null ? null : strip(raw);
  if (b == null) { bad.push(`${fn}: not found in the page`); continue; }
  /* Recording the preview element, or driving it, puts the editor's chrome in the file. */
  if (/drawPreview\s*\(/.test(b)) bad.push(`${fn}: drives drawPreview(), which paints the editor's overlays`);
  if (/\$\("preview"\)/.test(b)) bad.push(`${fn}: records the preview canvas`);
  /* The canvas it records has to be one it created, not the editor's. */
  if (fn === 'exportWebm' && !/document\.createElement\("canvas"\)/.test(b)) bad.push(`${fn}: records a canvas it did not create`);
}

console.log(`export functions checked: ${exports.length}`);
for (const line of bad) console.log('  ' + line);
if (bad.length) {
  console.error('FAIL [export capture]: an export records a surface the editor draws on, so editor chrome can land in the file');
  process.exit(1);
}
console.log('VERDICT PASS [export capture]: every export draws on its own canvas');
