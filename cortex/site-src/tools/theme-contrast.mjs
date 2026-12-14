#!/usr/bin/env node
/* Contrast, per theme, on that theme's own background.
 *
 * Why this exists: the theme audit measured CORTEX's palette against one assumed background. Two themes
 * here are light (frost, lavender, arctic) and the rest are dark, so a single measurement says nothing
 * about the other half - and the muted footer token that read 4.79 on emerald is a different number on
 * paper. A palette is only as readable as its worst theme, and the only way to know that number is to
 * compute it for each one.
 *
 * The floor is 5.5, not 4.5: AA is the legal minimum and this is the privacy and terms line, so a future
 * tweak should have somewhere to go before it starts failing. A theme under the floor fails this check.
 *
 * Measured 2026-12-14 before the fix: seventeen themes under 5.5 and three under AA itself - frost 3.04,
 * lavender 3.52, arctic 3.62 - because the faint token was tuned on a dark background and inherited by
 * three light ones. The dark themes now sit at 5.87-6.67 and the light ones at 5.81-5.84.
 *
 * On the AMOLED chip: it is not untranslated. Every locale keeps the acronym in Latin and translates the
 * word beside it ("أسود AMOLED", "AMOLED Swart"), which is what a display technology's name does, and the
 * right-to-left rendering puts the Latin first on the chip. Left as it is on purpose.
 *
 * Usage:
 *   node cortex/site-src/tools/theme-contrast.mjs            # the table, exit 1 if any theme is under
 *   node cortex/site-src/tools/theme-contrast.mjs --json
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FILES = ['public/app.css', 'public/cortex-mix.css'];
const FLOOR = 5.5;

const parse = (hex) => {
  let h = String(hex).trim().replace(/^#/, '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (!/^[0-9a-f]{6}$/i.test(h)) return null;
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
};
const lum = (rgb) => {
  const [r, g, b] = rgb.map((v) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

/* Every `body[data-theme="x"]{...}` block, in file order, later blocks winning - which is how the cascade
   reads for custom properties on the same element. */
const themes = new Map();
for (const f of FILES) {
  const css = readFileSync(ROOT + f, 'utf8');
  for (const m of css.matchAll(/body\[data-theme="([a-z-]+)"\]\s*\{([^}]*)\}/g)) {
    const name = m[1];
    const vars = themes.get(name) || {};
    for (const v of m[2].matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+)/g)) vars[v[1]] = v[2].trim();
    themes.set(name, vars);
  }
}
// The base palette: what a theme inherits when it does not name a variable itself.
const base = {};
{
  const css = readFileSync(ROOT + 'public/cortex-mix.css', 'utf8');
  const root = css.match(/:root\s*\{([^}]*)\}/);
  if (root) for (const v of root[1].matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+)/g)) base[v[1]] = v[2].trim();
}

const rows = [];
for (const [name, vars] of [...themes].sort((a, b) => a[0].localeCompare(b[0]))) {
  const bgHex = vars['--bg'] || base['--bg'];
  const bg = bgHex ? parse(bgHex) : null;
  if (!bg) { rows.push({ theme: name, error: 'no --bg, so nothing to measure against' }); continue; }
  const worst = [];
  for (const [token, label] of [['--text', 'body text'], ['--muted', 'muted'], ['--muted2', 'faint (privacy/terms footer)']]) {
    const hex = vars[token] || base[token];
    const rgb = hex ? parse(hex) : null;
    if (!rgb) { worst.push({ label, ratio: null, hex: hex || 'missing' }); continue; }
    worst.push({ label, ratio: +ratio(rgb, bg).toFixed(2), hex });
  }
  const lowest = worst.filter((w) => w.ratio != null).sort((a, b) => a.ratio - b.ratio)[0];
  rows.push({ theme: name, bg: bgHex, worst: lowest, all: worst });
}

if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ floor: FLOOR, rows }, null, 2));
} else {
  console.log(`contrast per theme, on that theme's own background (floor ${FLOOR})\n`);
  console.log('theme      background  worst ratio  token');
  for (const r of rows) {
    if (r.error) { console.log(`${r.theme.padEnd(10)} ${r.error}`); continue; }
    const flag = r.worst.ratio < FLOOR ? '  UNDER' : '';
    console.log(`${r.theme.padEnd(10)} ${r.bg.padEnd(11)} ${String(r.worst.ratio).padEnd(12)} ${r.worst.label} ${r.worst.hex}${flag}`);
  }
}

const under = rows.filter((r) => r.error || (r.worst && r.worst.ratio < FLOOR));
if (under.length) {
  console.log(`\nFAIL: ${under.length} theme(s) under the floor of ${FLOOR}: ${under.map((r) => r.theme).join(', ')}`);
  process.exit(1);
}
console.log(`\nPASS: every theme clears ${FLOOR} on its own background`);
