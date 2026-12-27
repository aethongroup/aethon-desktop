// Proof for the IDENT colour cycle. Run: node --test cycle/
import test from "node:test";
import assert from "node:assert/strict";
import {
  CYCLE, TIMING, STEP_MS, LOOP_MS, ACCENT_TOKENS,
  phaseAt, lightAt, accentAt, frameAt, applyAccent, timingForLoopSeconds,
} from "./ident-cycle.mjs";

// ---------- colour maths ----------
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

function hsl(hex) {
  const [r, g, b] = rgb(hex);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  const l = (max + min) / 2;
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  return { h, s, l };
}

function lab(hex) {
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const [r, g, b] = rgb(hex).map(lin);
  const X = r * 0.4124 + g * 0.3576 + b * 0.1805;
  const Y = r * 0.2126 + g * 0.7152 + b * 0.0722;
  const Z = r * 0.0193 + g * 0.1192 + b * 0.9505;
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const [fx, fy, fz] = [f(X / 0.95047), f(Y), f(Z / 1.08883)];
  return { L: 116 * fy - 16, a: 500 * (fx - fy), b: 200 * (fy - fz) };
}

const hueGap = (a, b) => {
  const d = Math.abs(hsl(a).h - hsl(b).h) % 360;
  return Math.round(d > 180 ? 360 - d : d);
};
const ACHROMATIC = 0.2; // saturation below this: the colour has no hue to jump from

const pairs = () => {
  const out = [];
  for (let i = 0; i < CYCLE.length; i++) {
    const a = CYCLE[i], b = CYCLE[(i + 1) % CYCLE.length];
    out.push({ i, a, b, wrap: i === CYCLE.length - 1 });
  }
  return out;
};

// ---------- 1. the order he wrote ----------
test("the six colours sit in his order", () => {
  assert.deepEqual(CYCLE.map((c) => c.key), ["grey", "green", "blue", "violet", "pink", "red"]);
  assert.deepEqual(CYCLE.map((c) => c.ar), ["رصاصي", "أخضر", "أزرق", "بنفسجي", "وردي", "أحمر غامق"]);
  assert.equal(new Set(CYCLE.map((c) => c.hex)).size, 6, "six distinct colours");
});

// ---------- 2. neighbours, not jumps ----------
test("every step between two colours with a hue is a small hue step (<= 90 degrees)", () => {
  const rows = [];
  for (const { a, b, wrap } of pairs()) {
    const ca = hsl(a.hex), cb = hsl(b.hex);
    if (ca.s < ACHROMATIC || cb.s < ACHROMATIC) {
      rows.push(`${a.key} -> ${b.key}: through the grey anchor (no hue step)${wrap ? " [wrap]" : ""}`);
      continue;
    }
    const gap = hueGap(a.hex, b.hex);
    rows.push(`${a.key} -> ${b.key}: ${gap}deg${wrap ? " [wrap]" : ""}`);
    assert.ok(gap <= 90, `${a.key} -> ${b.key} jumps ${gap}deg`);
  }
  console.log("hue steps:\n  " + rows.join("\n  "));
});

test("the grey anchor is achromatic, and its steps change brightness, not hue", () => {
  for (const c of CYCLE) {
    if (c.key !== "grey") continue;
    assert.ok(hsl(c.hex).s < ACHROMATIC, `grey saturation ${hsl(c.hex).s.toFixed(3)} must be under ${ACHROMATIC}`);
  }
  for (const { a, b } of pairs()) {
    if (hsl(a.hex).s >= ACHROMATIC && hsl(b.hex).s >= ACHROMATIC) continue;
    const dL = Math.abs(lab(a.hex).L - lab(b.hex).L);
    console.log(`${a.key} -> ${b.key}: |dL*| ${dL.toFixed(1)}`);
    assert.ok(dL <= 25, `${a.key} -> ${b.key} changes lightness by ${dL.toFixed(1)} - too far for a desaturation step`);
  }
});

test("the jump he complained about is gone", () => {
  const pink = CYCLE.find((c) => c.key === "pink").hex;
  const green = CYCLE.find((c) => c.key === "green").hex;
  console.log(`pink <-> green (the old jump): ${hueGap(pink, green)}deg`);
  assert.ok(hueGap(pink, green) > 90, "pink and green are genuinely far apart in hue");
  for (const { a, b } of pairs()) {
    const bad = (a.key === "pink" && b.key === "green") || (a.key === "green" && b.key === "pink");
    assert.ok(!bad, "pink and green must never be neighbours in the cycle");
  }
});

// ---------- 3. the loop closes ----------
test("walking the whole loop visits all six in order and returns to the first", () => {
  const seen = [];
  for (let i = 0; i < CYCLE.length; i++) seen.push(phaseAt(i * STEP_MS).from.key);
  assert.deepEqual(seen, CYCLE.map((c) => c.key));
  assert.equal(phaseAt(LOOP_MS).from.key, CYCLE[0].key, "after one full loop we are back on the first colour");
  assert.equal(phaseAt(LOOP_MS * 7 + 5).from.key, CYCLE[0].key, "and the loop keeps closing, run after run");
  assert.equal(phaseAt(-STEP_MS).from.key, CYCLE[CYCLE.length - 1].key, "going backwards wraps too");
});

// ---------- 4. his timing ----------
test("35s hold + 15s transition per colour, and the loop is exactly five minutes", () => {
  assert.equal(TIMING.holdMs, 35000);
  assert.equal(TIMING.transitionMs, 15000);
  assert.equal(STEP_MS, 50000);
  assert.equal(LOOP_MS, 300000, "six colours, five minutes");
  const held = phaseAt(0);
  assert.equal(held.moving, false);
  assert.equal(held.t, 0);
  assert.equal(phaseAt(34999).moving, false, "still holding at 34.999s");
  const moving = phaseAt(35000);
  assert.equal(moving.moving, true, "the transition starts at 35s");
  assert.equal(moving.from.key, "grey");
  assert.equal(moving.to.key, "green");
  assert.ok(Math.abs(phaseAt(42500).t - 0.5) < 1e-9, "halfway through the transition at 42.5s");
  assert.equal(phaseAt(50000).from.key, "green", "the next colour holds at 50s");
  console.log("timing:", JSON.stringify(timingForLoopSeconds(300)), "= a 5:00 loop if he wants the old length back");
});

// ---------- 5. the accent cannot drift (the 12-21 defect) ----------
test("the light and the accent are the same colour at every instant", () => {
  for (let ms = 0; ms < LOOP_MS * 2; ms += 250) {
    const l = lightAt(ms), a = accentAt(ms);
    assert.equal(a.from.hex, l.from.hex, `accent left the light at ${ms}ms`);
    assert.equal(a.to.hex, l.to.hex);
    assert.equal(a.t, l.t);
    const f = frameAt(ms);
    assert.equal(f.light, f.accent, "one object, one index");
  }
});

test("every accent carrier reads the one custom property, none has its own colour", () => {
  const names = Object.keys(ACCENT_TOKENS);
  assert.ok(names.length >= 6);
  for (const [name, value] of Object.entries(ACCENT_TOKENS)) {
    assert.match(value, /^--[a-z-]+$/, `${name} must point at a custom property`);
    assert.equal(value, "--acc", `${name} must follow the cycle, not a colour of its own`);
  }
});

test("applyAccent writes the same colour it reports", () => {
  const written = {};
  const root = { style: { setProperty: (k, v) => { written[k] = v; } } };
  for (const i of [0, 2, 5]) {
    const p = applyAccent(root, i * STEP_MS);
    assert.equal(written["--acc"], CYCLE[i].hex);
    assert.equal(written["--acc"], p.from.hex);
    assert.ok(["--acc", "--acc-2", "--acc-t", "--accfg"].every((k) => k in written));
  }
});
