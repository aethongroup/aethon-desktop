/* FORGE's send key carries Lift. FORGE's page is one self-contained HTML file, and at both widths its
 * interface is the chat, so the control that commits something is the send key.
 *
 * The fill for that one control is written by a small script, not only by the stylesheet: the page's
 * glass pass sets its background inline with !important, and an inline !important declaration beats any
 * stylesheet. This test therefore measures the rendered control, which is the only way to tell whether
 * that script ran.
 *
 * FORGE's source lives in aethongroup/forge, which is not in this checkout. Point --dir at a clone:
 *   node tools/release/lift-forge.test.mjs --dir /tmp/forge/public
 *   node tools/release/lift-forge.test.mjs --dir /tmp/forge/public --plant-failure
 * With no --dir it exits 3 (could not measure), which is not a pass and not a failure.
 */
import fs from 'node:fs';
import path from 'node:path';
import { chrome, serve, connect, measure, report } from './lift-press.mjs';

const argv = process.argv.slice(2);
const opt = (n, d = null) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
const plant = argv.includes('--plant-failure');
const dir = opt('--dir');
if (!dir) { console.log('COULD-NOT-MEASURE: FORGE\'s source is not in this checkout; pass --dir at a clone of aethongroup/forge'); process.exit(3); }
if (!fs.existsSync(path.join(dir, 'index.html'))) { console.log('COULD-NOT-MEASURE: no index.html in ' + dir); process.exit(3); }

const strip = (rel, text) => plant && rel.endsWith('.html')
  ? text.replace(/<style id="forge-lift">[\s\S]*?<\/style>/g, '').replace(/<script id="forge-lift-js">[\s\S]*?<\/script>/g, '')
  : text;

const server = await serve(path.resolve(dir), strip);
const url = 'http://127.0.0.1:' + server.address().port + '/';
const b = await chrome();
const { ws, send } = await connect(b.wsUrl);
const cases = [];
try {
  for (const theme of ['dark', 'light']) {
    const m = await measure(send, { url, selector: '#cxsend', theme });
    const label = theme + ' send key';
    cases.push({ name: label + ': rests level', ok: m.rest.transform === 'matrix(1, 0, 0, 1, 0, 0)', detail: m.rest.transform });
    cases.push({ name: label + ': drops exactly 3px held', ok: Math.abs(m.travel - 3) < 0.05, detail: 'travel ' + m.travel });
    cases.push({ name: label + ': shadow tightens to 2px 6px', ok: /2px 6px/.test(m.pressed.shadow), detail: m.pressed.shadow });
    cases.push({ name: label + ': carries a gradient, not the flat glass fill', ok: /gradient/.test(m.rest.bg), detail: m.rest.bg });
    cases.push({ name: label + ': label contrast at least 4.5:1', ok: m.contrast >= 4.5, detail: 'contrast ' + m.contrast });
    cases.push({ name: label + ': the key keeps its size', ok: Math.abs(m.pressed.w - m.rest.w) < 0.1 && Math.abs(m.pressed.h - m.rest.h) < 0.1, detail: m.rest.w + 'x' + m.rest.h + ' -> ' + m.pressed.w + 'x' + m.pressed.h });
  }
} finally { ws.close(); b.child.kill('SIGTERM'); server.close(); }

if (plant) {
  const failed = cases.filter((c) => !c.ok).length;
  console.log(`planted failure: ${failed} of ${cases.length} measurements failed without the rule`);
  process.exit(failed > 0 ? 0 : 1);
}
process.exit(report('lift-forge', cases));
