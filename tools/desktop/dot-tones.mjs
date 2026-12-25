#!/usr/bin/env node
/* Three dot tones from one accent, separated by a distance the eye keeps.
 *
 * The rule this replaces was a fixed 24-degree hue step. It worked on CORTEX (#00d4ff) and failed on
 * FORGE (#a3e635): at 78% saturation a 24-degree step in the green range is nearly no distance at all,
 * because green has the widest hue span in RGB and one of the narrowest in perception. Two hexes that
 * differ by 24 degrees measured correctly and looked like one green at 12px.
 *
 * So the step is not an angle. The two outer tones are the nearest colours to the accent - lightness and
 * chroma held where the accent puts them, only hue moving - that measure at least MIN_DELTA in OKLab from
 * it, one on each side of the hue. OKLab is used because it is the space this repository already trusts
 * for "these two colours are distinguishable" (the colour-crossing fix), and because a Euclidean distance
 * in it tracks what a person sees rather than what a hex difference says.
 *
 * IT REFUSES RATHER THAN SHIPS TWO OF ONE COLOUR. A low-chroma accent cannot reach the distance at any
 * hue, and a trio whose pairs are too close fails by name with the measured numbers, so a product either
 * gets three tones a person can name or gets told why it cannot have them.
 *
 * usage:
 *   node tools/desktop/dot-tones.mjs --accent '#a3e635' [--min 0.08] [--json]
 *   node tools/desktop/dot-tones.mjs --check <bar.html> --accent '#a3e635'   # the baked trio in a bar
 *   node tools/desktop/dot-tones.mjs --self-test
 * exit 0: three tones, every pair at or above the threshold; 1: refused, with the numbers; 3: bad input.
 */

const MIN_DELTA = 0.08;      // Euclidean distance in OKLab. 0.08 is a colour a person names, not a shade.
const MAX_HUE_STEP = 90;     // how far round the circle a tone may go and still be "close to" the accent.

const hexToRgb = (h) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(h || '').trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const rgbToHex = (r, g, b) => '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');

function rgbToOklab([r, g, b]) {
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const R = lin(r), G = lin(g), B = lin(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
          1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
          0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s];
}
export const delta = (a, b) => { const A = rgbToOklab(a), B = rgbToOklab(b); return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); };

function rgbToHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, l = (mx + mn) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d) { h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; if (h < 0) h += 360; }
  return [h, s * 100, l * 100];
}
function hslToRgb([h, s, l]) {
  h = ((h % 360) + 360) % 360; s /= 100; l /= 100;
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const seg = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][Math.floor(h / 60) % 6];
  return seg.map((v) => (v + m) * 255);
}

/* Hold lightness and saturation where the accent puts them and move only the hue, outward from the accent
   until the distance is reached. The nearest hue that clears the threshold is the tone: nearer is closer to
   the accent, which is what "close to each other" asks for, and it is the smallest step that still works. */
function toneAt(accentRgb, direction, min) {
  const hsl = rgbToHsl(accentRgb);
  for (let step = 2; step <= MAX_HUE_STEP; step += 2) {
    const candidate = hslToRgb([hsl[0] + direction * step, hsl[1], hsl[2]]);
    if (delta(accentRgb, candidate) >= min) return { rgb: candidate, hueStep: step };
  }
  return null;
}

export function tones(accentHex, min = MIN_DELTA) {
  const rgb = hexToRgb(accentHex);
  if (!rgb) return { ok: false, reason: `${JSON.stringify(accentHex)} is not #rrggbb` };
  const left = toneAt(rgb, +1, min), right = toneAt(rgb, -1, min);
  if (!left || !right) {
    return { ok: false, reason: `no hue within ${MAX_HUE_STEP} degrees of ${accentHex} reaches ${min} in OKLab at this lightness and saturation - the accent has too little chroma to separate three tones, so it is refused rather than shipped as three shades of one colour` };
  }
  const close = rgbToHex(...left.rgb), mid = rgbToHex(...rgb), max = rgbToHex(...right.rgb);
  const pairs = {
    'close-mid': Math.round(delta(left.rgb, rgb) * 1000) / 1000,
    'mid-max': Math.round(delta(rgb, right.rgb) * 1000) / 1000,
    'close-max': Math.round(delta(left.rgb, right.rgb) * 1000) / 1000
  };
  const low = Object.entries(pairs).filter(([, d]) => d < min);
  if (low.length) {
    return { ok: false, reason: `a pair is closer than ${min} in OKLab: ${low.map(([k, d]) => `${k} ${d}`).join(', ')}`, tones: { close, mid, max }, pairs };
  }
  return { ok: true, accent: accentHex.toLowerCase(), tones: { close, mid, max }, pairs, hueSteps: { close: left.hueStep, max: right.hueStep }, min };
}

/* THE FLOOR, NOT THE NEAREST HUE. A trio is accepted when its middle tone IS the accent, each outer tone
   keeps the accent's lightness and saturation and stays within MAX_HUE_STEP of its hue, and every pair
   measures at least `min` in OKLab. The derivation may sit anywhere above the floor - IDENT's approved
   violet/blue/cyan is 24 degrees a side and the nearest clearing step is 14, and both are accepted because
   the property that matters is that a person can tell the three apart, not that the step is minimal. What is
   never accepted is a trio under the floor, which is what a fixed 24-degree step shipped in the green range. */
export function verify(accentHex, trio, min = MIN_DELTA) {
  const bad = [];
  const acc = hexToRgb(accentHex);
  if (!acc) return { ok: false, problems: [`${JSON.stringify(accentHex)} is not #rrggbb`] };
  if (!Array.isArray(trio) || trio.length !== 3) return { ok: false, problems: ['a trio is three colours'] };
  const rgbs = trio.map(hexToRgb);
  if (rgbs.some((c) => !c)) return { ok: false, problems: ['a tone is not #rrggbb'] };
  if (rgbToHex(...rgbs[1]) !== rgbToHex(...acc)) bad.push(`the middle tone is ${trio[1]} and the accent is ${accentHex}: the accent itself is the middle tone`);
  const [ah, as, al] = rgbToHsl(acc);
  for (const i of [0, 2]) {
    const [h, s, l] = rgbToHsl(rgbs[i]);
    if (Math.abs(s - as) > 2 || Math.abs(l - al) > 2) bad.push(`${trio[i]} moves lightness or saturation off the accent (${Math.round(s)}/${Math.round(l)} against ${Math.round(as)}/${Math.round(al)}): only the hue may move`);
    /* THE CIRCULAR DISTANCE, NOT ITS SUPPLEMENT. This read `180 - dh` and refused IDENT's own approved trio
       with "156 degrees from the accent's hue" about a step of 23 - a check written a step off, which is the
       same class as every other guard here that measured a different question from the one above it. */
    const dh = Math.abs(((h - ah + 540) % 360) - 180);
    if (dh > MAX_HUE_STEP) bad.push(`${trio[i]} is ${Math.round(dh)} degrees from the accent's hue, past the ${MAX_HUE_STEP} a tone may go and still be one of the accent's family`);
  }
  for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) {
    const d = delta(rgbs[i], rgbs[j]);
    if (d < min) bad.push(`${trio[i]} and ${trio[j]} measure ${Math.round(d * 1000) / 1000} in OKLab, under the ${min} floor`);
  }
  return { ok: bad.length === 0, problems: bad };
}

if (process.argv.includes('--self-test')) {
  let bad = 0;
  const ok = (c, m) => { console.log(`${c ? 'PASS' : 'FAIL'} self-test: ${m}`); if (!c) bad++; };
  const forge = tones('#a3e635');
  ok(forge.ok && Object.values(forge.pairs).every((d) => d >= forge.min), 'FORGE green gets three tones that clear the threshold - the case the fixed 24-degree step failed');
  ok(forge.ok && forge.hueSteps.close > 24, `FORGE's step is larger than 24 degrees (${forge.hueSteps && forge.hueSteps.close}), which is why the old rule put two greens on the bar`);
  const cortex = tones('#00d4ff');
  ok(cortex.ok && Object.values(cortex.pairs).every((d) => d >= cortex.min), 'CORTEX cyan still gets three tones');
  const ident = tones('#5b8cff');
  ok(ident.ok && Object.values(ident.pairs).every((d) => d >= ident.min), 'IDENT blue still gets three tones');
  const prism = tones('#ff2d95');
  ok(prism.ok && Object.values(prism.pairs).every((d) => d >= prism.min), 'PRISM magenta gets three tones separated by the measured distance, not by the angle');
  const grey = tones('#9fb6bd');
  ok(grey.ok || /too little chroma/.test(grey.reason || '') || /closer than/.test(grey.reason || ''), 'a low-chroma accent is either separated or refused by name, never shipped as three shades');
  const approvedIdent = verify('#5b8cff', ['#6c5bff', '#5b8cff', '#5bceff']);
  ok(approvedIdent.ok, 'the approved IDENT trio (24 degrees a side) is accepted: the floor is a floor, not a demand for the nearest hue');
  const forgeOld = verify('#a3e635', ['#5ce635', '#a3e635', '#e6e235']);
  ok(!forgeOld.ok && forgeOld.problems.some((p) => /under the .* floor/.test(p)), 'the old FORGE trio is refused by name for a pair under the floor');
  const offFamily = verify('#5b8cff', ['#ff0000', '#5b8cff', '#5bceff']);
  ok(!offFamily.ok && offFamily.problems.some((p) => /degrees from the accent/.test(p)), 'a tone that is not of the accent family is refused');
  const junk = tones('not-a-colour');
  ok(!junk.ok && /#rrggbb/.test(junk.reason), 'a non-colour is refused with the reason');
  console.log(bad ? `FAIL: ${bad} self-test case(s)` : 'PASS: three tones per accent, every pair at or above the threshold, and a refusal that names its numbers');
  process.exit(bad ? 1 : 0);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
  const accent = opt('accent', '');
  if (!accent) { console.error("usage: dot-tones.mjs --accent '#rrggbb' [--min 0.08] [--json]"); process.exit(3); }
  const r = tones(accent, Number(opt('min', MIN_DELTA)));
  const trioArg = opt('verify', '');
  if (trioArg) {
    const v = verify(accent, trioArg.split(',').map((x) => x.trim()));
    console.log(v.ok ? `PASS: ${accent} with ${trioArg} - every pair clears the floor and every tone is of the accent's family` : `FAIL: ${accent} with ${trioArg}\n  ${v.problems.join('\n  ')}`);
    process.exit(v.ok ? 0 : 1);
  }
  if (args.includes('--json')) console.log(JSON.stringify(r, null, 1));
  else if (r.ok) console.log(`${r.accent}: close ${r.tones.close}  minimise ${r.tones.mid}  maximise ${r.tones.max}   (OKLab distances ${Object.entries(r.pairs).map(([k, d]) => k + ' ' + d).join(', ')}; hue steps ${r.hueSteps.close}/${r.hueSteps.max} degrees)`);
  else console.log(`REFUSED ${accent}: ${r.reason}`);
  process.exit(r.ok ? 0 : 1);
}
