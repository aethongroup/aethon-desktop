#!/usr/bin/env node
/* presentation-test.mjs - where the controls sit, as a test that can fail.
 *
 * The rule this answers is his: a result that reaches him has already passed a presentation test. A
 * picture is a claim about a screen, and a claim about a screen is checkable - every control has a
 * rectangle, every screen has an order, and "the buttons are in the wrong place" is a statement with
 * numbers in it.
 *
 * Two halves, on purpose:
 *   - the rules here are product-agnostic. A spec names the screens, the controls and the rules for
 *     each; this file knows nothing about FERRY or any other program.
 *   - a shooter (per product) measures the running page and writes the rectangles to JSON. This file
 *     reads that JSON, so the rules run with no browser, and the same rules run on the next product
 *     by writing another spec.
 *
 * Every failure prints the numbers that made it fail. Exit 0 when every rule holds, 1 when one does not.
 *
 * usage:
 *   node presentation-test.mjs --spec <spec.json> --measures <measures.json>
 */
import fs from 'node:fs';

const R = {
  order(m, rule) {
    const dir = m.dir === 'rtl' ? -1 : 1;
    const got = rule.controls.map(s => ({ s, ...(m.rects[s] || {}) }));
    const missing = got.filter(g => g.x === undefined);
    if (missing.length) return [`${missing.map(x => x.s).join(', ')} not on the screen`];
    const sorted = [...got].sort((a, b) => (a.x - b.x) * dir);
    const out = [];
    got.forEach((g, i) => {
      const at = sorted.findIndex(x => x.s === g.s) + 1;
      if (at !== i + 1) out.push(`order: expected ${g.s} at position ${i + 1} in reading order, it is at ${at} (${got.map(x => x.s + '=' + x.x).join(', ')}, dir=${m.dir})`);
    });
    return out;
  },
  topBand(m, rule) {
    const row = m.rects[rule.row];
    if (!row) return [`${rule.row} is not on the screen`];
    const out = [];
    if (row.y > rule.maxTop) out.push(`${rule.row} starts at y=${row.y}, the top band ends at y=${rule.maxTop}`);
    if (rule.minTop !== undefined && row.y < rule.minTop) out.push(`${rule.row} starts at y=${row.y}, above the header it belongs under (y=${rule.minTop})`);
    for (const s of rule.above || []) {
      const e = m.rects[s];
      if (e && e.y < row.y) out.push(`${s} sits above ${rule.row} (y=${e.y} < ${row.y})`);
    }
    if (rule.static) {
      const pos = (m.positions || {})[rule.row];
      if (pos && pos !== 'static' && pos !== 'relative') out.push(`${rule.row} is position:${pos}, so it is not in the flow of the screen`);
    }
    return out;
  },
  round(m, rule) {
    const out = [];
    for (const s of rule.controls) {
      const e = m.rects[s];
      if (!e) { out.push(`${s} is not on the screen`); continue; }
      if (e.radius !== undefined && e.radius < e.h / 2 - 0.5) out.push(`${s} has radius ${e.radius}px on a ${e.h}px control, round needs ${e.h / 2}px`);
    }
    return out;
  },
  below(m, rule) {
    const row = m.rects[rule.row];
    if (!row) return [`${rule.row} is not on the screen`];
    const out = [];
    for (const s of rule.below) {
      const e = m.rects[s];
      if (e && e.y < row.bottom - 1) out.push(`${s} starts at y=${e.y}, above the bottom of ${rule.row} (y=${row.bottom})`);
    }
    return out;
  },
  equalWidth(m, rule) {
    const ws = rule.controls.map(s => ({ s, w: (m.rects[s] || {}).w })).filter(x => x.w !== undefined);
    if (ws.length < 2) return [];
    const min = Math.min(...ws.map(x => x.w)), max = Math.max(...ws.map(x => x.w));
    return max - min > rule.tolerance ? [`widths differ by ${max - min}px: ${ws.map(x => x.s + '=' + x.w).join(', ')}`] : [];
  },
  inFlow(m, rule) {
    const pos = (m.positions || {})[rule.selector];
    return pos && pos !== 'static' && pos !== 'relative'
      ? [`${rule.selector} is position:${pos}, so it floats over the screen instead of sitting in it`] : [];
  },
  /* inViewport: the control is not merely on the page, it is on the screen. A box that exists at
   * y=624 in a 640-tall screen is a control nobody can press without scrolling, and every rule that
   * measures rectangles passes while it sits there - which is exactly how the send step shipped with
   * its code card below the fold and the gate, not the test, found it. */
  inViewport(m, rule) {
    const out = [];
    const win = m.win || {};
    for (const s of rule.controls) {
      const e = m.rects[s];
      if (!e) { out.push(`${s} is not on the screen`); continue; }
      const top = e.y - (rule.slack || 0), bottom = e.bottom + (rule.slack || 0);
      if (top < 0) out.push(`${s} starts at y=${e.y}, above the top of the ${win.h}px viewport`);
      if (bottom > win.h) out.push(`${s} ends at y=${e.bottom}, past the bottom of the ${win.h}px viewport (${Math.round(e.bottom - win.h)}px below the fold)`);
    }
    return out;
  },
  /* survivesRepeat: pressing the control a second time does not undo what it opened. A mode button
   * that toggles itself off looks right to every rule that measures one screen, and a person finds it
   * in ten seconds by tapping Send twice. The device gate found it because it presses twice; this is
   * the cheapest rule in the set and it is here so the next program gets it for free. */
  survivesRepeat(m, rule) {
    const after = m.afterRepeat;
    if (!after) return [`${rule.control} was not pressed twice, so there is nothing to judge`];
    const kept = after.rects[rule.keeps];
    const out = [];
    if (!kept) { out.push(`after a second press on ${rule.control}, ${rule.keeps} is gone from the screen`); return out; }
    const win = after.win || {};
    if (kept.bottom > win.h) out.push(`after a second press on ${rule.control}, ${rule.keeps} ends at y=${kept.bottom}, past the ${win.h}px viewport`);
    if (kept.y < 0) out.push(`after a second press on ${rule.control}, ${rule.keeps} starts above the viewport at y=${kept.y}`);
    return out;
  },
  present(m, rule) {
    return rule.selector && !m.rects[rule.selector] ? [`${rule.selector} is missing from this screen`] : [];
  },
  absent(m, rule) {
    return m.rects[rule.selector] ? [`${rule.selector} is on this screen and should not be`] : [];
  },
};

export function check(spec, measures) {
  const fails = [];
  for (const [screen, sspec] of Object.entries(spec.screens)) {
    const m = measures[screen];
    if (!m) { fails.push({ screen, rule: 'screen', message: `no measurement for screen ${screen}` }); continue; }
    for (const rule of sspec.rules) {
      const fn = R[rule.kind];
      if (!fn) { fails.push({ screen, rule: rule.kind, message: `unknown rule kind ${rule.kind}` }); continue; }
      for (const message of fn(m, rule)) fails.push({ screen, rule: rule.kind, message });
    }
  }
  return fails;
}

const args = process.argv.slice(2);
const arg = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
if (arg('spec')) {
  const spec = JSON.parse(fs.readFileSync(arg('spec'), 'utf8'));
  const measures = JSON.parse(fs.readFileSync(arg('measures'), 'utf8'));
  const fails = check(spec, measures);
  const screens = Object.keys(spec.screens);
  const rules = screens.reduce((n, s) => n + spec.screens[s].rules.length, 0);
  if (!fails.length) {
    console.log(`PASS ${spec.name}: ${screens.length} screen(s), ${rules} rule(s) - every control where the direction puts it`);
    process.exit(0);
  }
  console.log(`FAIL ${spec.name}: ${fails.length} presentation violation(s)`);
  for (const f of fails) console.log(`  [${f.screen}] ${f.rule}: ${f.message}`);
  process.exit(1);
}
