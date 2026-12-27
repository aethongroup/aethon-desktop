// IDENT colour cycle — the single source of truth for the light AND the accent.
//
// Order is his, in writing (2026-12-27):
//   رصاصي ← أخضر ← أزرق ← بنفسجي ← وردي ← أحمر غامق ← رصاصي
// Colours that resemble each other sit one after another; the loop is continuous.
//
// Timing is his too (2026-12-13): a noticeable but not sudden change,
// 42s hold + 18s transition per colour, one continuous loop.
//
// The light (the colour that shows only from the bottom edge) and the accent
// (buttons, open tab, badges, borders) are resolved by the SAME function, from
// the same index. That is deliberate: on 2026-12-21 the login button and the
// open tab sat stuck on blue while the light moved. If they can only be read
// from one place, they cannot drift apart again.

export const CYCLE = [
  { key: "grey",   ar: "رصاصي",     en: "Grey",     hex: "#8892a6" },
  { key: "green",  ar: "أخضر",      en: "Green",    hex: "#12a866" },
  { key: "blue",   ar: "أزرق",      en: "Blue",     hex: "#2f6bff" },
  { key: "violet", ar: "بنفسجي",    en: "Violet",   hex: "#7b5cff" },
  { key: "pink",   ar: "وردي",      en: "Pink",     hex: "#ff4f9a" },
  { key: "red",    ar: "أحمر غامق", en: "Deep red", hex: "#b3202a" },
];

// THE LOOP IS FIVE MINUTES BECAUSE HE SAID FIVE MINUTES. The per-colour numbers are the derived value, not the
// authority: with six colours, a 300s loop gives 35s hold and 15s transition, and that is where these come from.
// The lane's first cut computed 42/18 (six minutes) from per-colour numbers written when the cycle had five
// colours, which is the shape this file exists to stop - a duration that is right for the wrong count.
export const LOOP_SECONDS = 300;
export const TIMING = Object.freeze({ holdMs: 35000, transitionMs: 15000 });
export const STEP_MS = TIMING.holdMs + TIMING.transitionMs; // 50s per colour
export const LOOP_MS = STEP_MS * CYCLE.length;              // 6 colours = 5:00

// Every carrier of the accent. All of them point at the same custom property,
// so none of them can be given a colour of its own.
export const ACCENT_TOKENS = Object.freeze({
  liftButton: "--acc",
  openTab: "--acc",
  badge: "--acc",
  border: "--acc",
  avatar: "--acc",
  nodeSelection: "--acc",
  light: "--acc",
});

/** Where the cycle is at `ms`: which colour holds, and the blend into the next. */
export function phaseAt(ms) {
  const t = ((ms % LOOP_MS) + LOOP_MS) % LOOP_MS;
  const index = Math.floor(t / STEP_MS);
  const inStep = t - index * STEP_MS;
  const next = (index + 1) % CYCLE.length;
  if (inStep < TIMING.holdMs) {
    return { index, next: index, from: CYCLE[index], to: CYCLE[index], t: 0, moving: false };
  }
  const p = (inStep - TIMING.holdMs) / TIMING.transitionMs;
  return { index, next, from: CYCLE[index], to: CYCLE[next], t: p, moving: true };
}

/** The light. */
export function lightAt(ms) {
  return phaseAt(ms);
}

/** The accent. Same function on purpose — see the header. */
export function accentAt(ms) {
  return phaseAt(ms);
}

/** One call for a render frame: light and accent are the same object. */
export function frameAt(ms) {
  const p = phaseAt(ms);
  return { light: p, accent: p, css: cssAccent(p), fg: accentInk(p) };
}

/** The accent as a CSS value, blending only between two neighbours. */
export function cssAccent(p) {
  if (!p.t) return p.from.hex;
  const a = Math.round((1 - p.t) * 100);
  return `color-mix(in srgb, ${p.from.hex} ${a}%, ${p.to.hex})`;
}

/** Readable ink on top of the accent. */
export function accentInk(p) {
  const hex = p.t < 0.5 ? p.from.hex : p.to.hex;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return l > 0.55 ? "#0a0c12" : "#ffffff";
}

/** Write the current colour onto an element; every token follows. */
export function applyAccent(root, ms) {
  const p = phaseAt(ms);
  root.style.setProperty("--acc", p.from.hex);
  root.style.setProperty("--acc-2", p.to.hex);
  root.style.setProperty("--acc-t", String(p.t));
  root.style.setProperty("--accfg", accentInk(p));
  return p;
}

/** The same loop at a different total length (e.g. 300s keeps the old 5:00). */
export function timingForLoopSeconds(seconds) {
  const stepMs = Math.round((seconds * 1000) / CYCLE.length);
  const ratio = TIMING.holdMs / STEP_MS; // keep his hold:transition proportion
  return { holdMs: Math.round(stepMs * ratio), transitionMs: stepMs - Math.round(stepMs * ratio), stepMs };
}

export default { CYCLE, TIMING, STEP_MS, LOOP_MS, ACCENT_TOKENS, phaseAt, lightAt, accentAt, frameAt, cssAccent, accentInk, applyAccent, timingForLoopSeconds };
