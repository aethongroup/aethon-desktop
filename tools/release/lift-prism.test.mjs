/* PRISM Export carries Lift: a gradient fill, neutral depth at rest, a 3px drop with no shadow
 * under a held press, and a label that stays legible across the whole gradient.
 *
 * Run: node tools/release/lift-prism.test.mjs            (the tree in this checkout)
 *      node tools/release/lift-prism.test.mjs --plant-failure   (the same page with the rule removed;
 *                                                                the measurements must then fail)
 */
import fs from 'node:fs';
import path from 'node:path';
import { chrome, serve, connect, measure, report } from './lift-press.mjs';

const argv = process.argv.slice(2);
const plant = argv.includes('--plant-failure');
const dir = path.resolve('prism/desk-src/app');
const css = path.join(dir, 'soft-glass.css');
if (!fs.existsSync(css)) { console.log('COULD-NOT-MEASURE: ' + css + ' is not in this checkout'); process.exit(3); }

const strip = (rel, text) => rel.endsWith('soft-glass.css') && plant
  ? text.replace(/\/\* Lift \(Al-Hayat treatment 5\)[\s\S]*$/m, '')
  : text;

const server = await serve(dir, strip);
const url = 'http://127.0.0.1:' + server.address().port + '/';
const b = await chrome();
const { ws, send } = await connect(b.wsUrl);
const cases = [];
try {
  for (const theme of ['dark', 'light']) {
    const m = await measure(send, { url, selector: '#btnExport', theme, themeAttr: 'data-theme' });
    const label = theme + ' Export';
    const ok = !plant;
    cases.push({ name: label + ': rests level', ok: m.rest.transform === 'matrix(1, 0, 0, 1, 0, 0)', detail: m.rest.transform });
    cases.push({ name: label + ': drops exactly 3px held', ok: Math.abs(m.travel - 3) < 0.05, detail: 'travel ' + m.travel });
    // Export intentionally uses neutral depth at rest. A held press removes it, not replaces it with an accent glow.
    cases.push({ name: label + ': held Export has no shadow', ok: m.pressed.shadow === 'none', detail: m.pressed.shadow });
    cases.push({ name: label + ': shadow is not the rest shadow', ok: m.rest.shadow !== m.pressed.shadow, detail: m.rest.shadow + ' -> ' + m.pressed.shadow });
    cases.push({ name: label + ': label contrast at least 4.5:1', ok: m.contrast >= 4.5, detail: 'contrast ' + m.contrast });
    cases.push({ name: label + ': the button keeps its size', ok: Math.abs(m.pressed.w - m.rest.w) < 0.1 && Math.abs(m.pressed.h - m.rest.h) < 0.1, detail: m.rest.w + 'x' + m.rest.h + ' -> ' + m.pressed.w + 'x' + m.pressed.h });
    if (plant) cases.push({ name: label + ': planted failure was detected', ok: !ok, detail: 'the rule is removed, so this run must fail' });
  }
} finally {
  ws.close(); b.child.kill('SIGTERM'); server.close();
}
if (plant) {
  const measured = cases.filter((c) => !/planted failure/.test(c.name));
  const failed = measured.filter((c) => !c.ok).length;
  console.log(`planted failure: ${failed} of ${measured.length} measurements failed without the rule`);
  process.exit(failed > 0 ? 0 : 1);
}
process.exit(report('lift-prism', cases));
