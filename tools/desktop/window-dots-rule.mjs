#!/usr/bin/env node
/* The three window dots: what they are, where they sit, and what each one is painted.
 *
 * This is the decision on its own, with no browser in it, so a fixture can drive the same code the checker
 * runs instead of a copy of it. check-window-dots.mjs renders a bar and hands the measurements here; the
 * fixture in tools/ci/window-dots.test.sh hands hand-built bars here and proves the verdict flips.
 *
 * THE RULE, settled 2026-12-25 in the owner's own words: minimise violet #6c5bff, maximise blue #5b8cff,
 * close cyan #5bceff, read from the inline start. That is one fixed trio in every product and every theme -
 * not three tones derived from a product's accent, which is what this file's predecessor did for part of
 * that day and why a bar could pass while painting three colours nobody chose.
 *
 * The ORDER is the one thing the platform changes. macOS puts close first (close, minimise, maximise);
 * Windows and Linux put close last (minimise, maximise, close). Both arrangements run left to right
 * violet, blue, cyan, so the colours are checked by position and the actions are checked by name - and the
 * action check only runs when the bar labels its controls, because a dot with no label is an unknown, and
 * an unknown is reported as not checked, never as a pass.
 *
 * usage:
 *   node tools/desktop/window-dots-rule.mjs --judge <bar.json>   # {"os":"win32","controls":[{...}]}
 *   node tools/desktop/window-dots-rule.mjs --trio               # the trio, for anything that needs to quote it
 * exit 0: no departure / exit 1: a departure, each one named / exit 3: the input could not be read.
 */
import { readFileSync } from 'node:fs';

export const TRIO = Object.freeze({ min: '#6c5bff', max: '#5b8cff', close: '#5bceff' });
export const INLINE_START = Object.freeze(['min', 'max', 'close']);
export const ORDER = Object.freeze({
  darwin: Object.freeze(['close', 'min', 'max']),
  win32: INLINE_START,
  linux: INLINE_START,
});

/* WHAT A CONTROL IS, from the label a person or a screen reader reads. The class and the id are the last
   resort and are not trusted alone: FERRY's dots still carry the classes "red", "yellow" and "green" from the
   Mac palette, and an id of "x" means close in three products and maximise in a fourth. */
export function actionOf(control = {}) {
  const label = String(control.label || control.ariaLabel || control.title || '').toLowerCase();
  const byLabel = (t) => {
    if (!t) return null;
    if (/\b(close|dismiss|quit)\b/.test(t)) return 'close';
    if (/\b(minimi[sz]e|min)\b/.test(t)) return 'min';
    if (/\b(maximi[sz]e|max|zoom|full ?screen)\b/.test(t)) return 'max';
    return null;
  };
  return byLabel(label) || byLabel(String(control.id || '').toLowerCase().replace(/[^a-z]/g, ''))
    || byLabel(String(control.cls || '').toLowerCase().replace(/[^a-z ]/g, ' '));
}

const hex = (rgb) => {
  const t = String(rgb || '').trim().toLowerCase();
  /* A bar measured in a browser answers in rgb(), a bar built by a fixture answers in hex. Both are the same
     colour, and a rule that only understood one of them refused the other as unreadable. */
  const h = /^#([0-9a-f]{6})$/.exec(t);
  if (h) return '#' + h[1];
  const m = /rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/.exec(t);
  return m ? '#' + [1, 2, 3].map((i) => Number(m[i]).toString(16).padStart(2, '0')).join('') : '';
};

/* judge(bar, {os}) -> {problems, actions, orderChecked, colours}
   bar.controls: the measured dots in VISUAL order (left to right in an LTR bar), each
   {color|bg, label|ariaLabel|title, id, cls, glyphs?: string}. */
export function judge(bar = {}, opts = {}) {
  const os = String(opts.os || bar.os || 'win32');
  const controls = Array.isArray(bar.controls) ? bar.controls : [];
  const problems = [];
  const expectedOrder = ORDER[os] || INLINE_START;

  if (controls.length !== 3) {
    problems.push(`${controls.length} control(s) found where the rule has three`);
    return { problems, actions: [], orderChecked: false, colours: [] };
  }

  const colours = controls.map((c) => hex(c.color || c.bg));
  const unread = colours.map((c, i) => [c, i]).filter(([c]) => !c);
  if (unread.length) {
    /* A colour that could not be read is not a colour that matched. */
    problems.push(`${unread.length} control(s) painted a colour that could not be read: ${unread.map(([, i]) => `#${i + 1} from the left`).join(', ')}`);
  }
  colours.forEach((c, i) => {
    const want = TRIO[INLINE_START[i]];
    if (c && c !== want) {
      const who = actionOf(controls[i]);
      problems.push(`control ${i + 1} from the left${who ? ` (${who})` : ''} is ${c}, and the trio from the inline start is ${TRIO.min} ${TRIO.max} ${TRIO.close} - so this one should be ${want}`);
    }
  });

  const actions = controls.map((c) => actionOf(c));
  const orderChecked = actions.every(Boolean);
  if (orderChecked) {
    actions.forEach((a, i) => {
      if (a !== expectedOrder[i]) {
        problems.push(`on ${os} the order is ${expectedOrder.join(', ')} and control ${i + 1} from the left is ${a}`);
      }
    });
  }

  for (const [i, c] of controls.entries()) {
    if (c.glyphs) problems.push(`control ${i + 1} from the left: a glyph where the rule has none - ${c.glyphs}`);
  }

  return { problems, actions, orderChecked, colours };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const args = process.argv.slice(2);
  if (args.includes('--trio')) {
    console.log(JSON.stringify(TRIO));
  } else if (args.includes('--judge')) {
    const file = args[args.indexOf('--judge') + 1];
    let bar;
    try { bar = JSON.parse(readFileSync(file, 'utf8')); }
    catch (e) { console.error(`COULD-NOT-RUN: ${file} could not be read as a bar: ${e.message}`); process.exit(3); }
    const v = judge(bar, { os: bar.os });
    for (const p of v.problems) console.log('   ' + p);
    if (!v.orderChecked) console.log('   (the order of the actions was not checked: this bar does not label its controls)');
    console.log(v.problems.length ? `FAIL: ${v.problems.length} departure(s)` : 'PASS: violet, blue, cyan from the inline start');
    process.exitCode = v.problems.length ? 1 : 0;
  } else {
    console.error('usage: window-dots-rule --judge <bar.json> | --trio');
    process.exitCode = 3;
  }
}
