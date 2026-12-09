/* Labels wrap at spaces, never inside a word.
 *
 * A German compound (Netzwerkverwaltung) or a Welsh label (Rheolwr Rhwydwaith) runs two to three
 * times the length of its English key, and a tile is 96px on the desktop grid, 74-84px on a phone.
 * Breaking such a word at an arbitrary character - "Einstellunge / n" - reads as a typo, so the
 * label is scaled down until its longest word fits its box and the whole label fits its line
 * budget, down to an 8px floor that is still readable on a phone (24 device pixels on a 3x screen). Only a word that cannot fit even at
 * the floor is cut with an ellipsis, which is honest about the cut instead of hiding it.
 *
 * Everything here is measured from the real font in the real box, so a new language needs no list
 * of special cases: the longest word and the wrapped height decide the size.
 *
 * CSS keeps the labels wrapping normally with no line clamp: Chrome in this build caps a clamped
 * box below one line (a 14px label measured 4px tall), which cut labels instead of limiting them.
 * The line budget lives here, where it can be measured.
 */
const SEL = '.os-grid .ai-name, .sm-grid .ai-name, .tv-apps .ai-name, .os-dock .ai-name, .qs-tile > span, .lm-item .lm-native';
const FLOOR_PX = 8;
const base = new WeakMap();
let ctx = null;
let mo = null;

function canvas() {
  if (ctx) return ctx;
  try { const c = document.createElement('canvas'); ctx = c.getContext('2d'); } catch { ctx = null; }
  return ctx;
}

/* The longest run that cannot be broken. A hyphen or a slash is a legal break point in German and
   English ("CORTEX-App-Store" breaks after the hyphen and reads correctly), so it is measured as a
   boundary, while a run of letters inside one word is not breakable at all. */
function longestWord(text) {
  let best = '';
  for (const w of String(text).split(/\s+/)) {
    for (const seg of w.split(/(?<=[-/\u2013\u2014])/)) if (seg.length > best.length) best = seg;
  }
  return best;
}

function widthOf(text, weight, size, family) {
  const c = canvas();
  if (!c) return 0;
  c.font = `${weight} ${size}px ${family}`;
  return c.measureText(text).width;
}

function lineHeightOf(el, fallback) {
  const lh = parseFloat(getComputedStyle(el).lineHeight);
  return Number.isFinite(lh) && lh > 0 ? lh : fallback * 1.2;
}

function fitOne(el) {
  const text = (el.textContent || '').trim();
  if (!text) return;
  if (!base.has(el)) base.set(el, parseFloat(getComputedStyle(el).fontSize) || 12);
  const start = base.get(el);
  if (el.style.fontSize) el.style.fontSize = '';
  const box = el.clientWidth;
  if (!box) return;
  const cs = getComputedStyle(el);
  const weight = cs.fontWeight, family = cs.fontFamily;
  const word = longestWord(text);
  const budget = el.closest('.tv-apps') ? 2 : 3;

  let size = start;
  const need = widthOf(word, weight, start, family);
  if (need > box) size = Math.max(FLOOR_PX, start * (box / need));

  // a label can also be too tall while every word fits: shrink until it fits the line budget
  el.style.fontSize = size.toFixed(2) + 'px';
  for (let i = 0; i < 48; i++) {
    const h = el.getBoundingClientRect().height;
    if (h <= lineHeightOf(el, size) * budget + 1 || size <= FLOOR_PX) break;
    size = Math.max(FLOOR_PX, size - 0.25);
    el.style.fontSize = size.toFixed(2) + 'px';
  }

  const tight = widthOf(word, weight, size, family) > box + 0.5;
  if (tight) el.style.fontSize = FLOOR_PX + 'px';
  if (tight !== el.classList.contains('lbl-tight')) el.classList.toggle('lbl-tight', tight);
}

export function fitLabels(root) {
  const scope = root && root.querySelectorAll ? root : document;
  let list;
  try { list = scope.querySelectorAll(SEL); } catch { return; }
  if (mo) mo.disconnect();
  for (const el of list) {
    try { fitOne(el); } catch {}
  }
  observe();
}

function observe() {
  if (!mo) return;
  try { mo.observe(document.body, { childList: true, subtree: true }); } catch {}
}

let queued = 0;
function queue(root) {
  if (queued) return;
  queued = requestAnimationFrame(() => { queued = 0; fitLabels(root); });
}

export function initLabelFit() {
  try { mo = new MutationObserver(() => queue()); } catch { mo = null; }
  fitLabels();
  document.addEventListener('omni:lang', () => queue());
  document.addEventListener('omni:ui', () => queue());
  document.addEventListener('omni:home', () => queue());
  let t = 0;
  window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => fitLabels(), 140); });
  try { document.fonts && document.fonts.ready && document.fonts.ready.then(() => fitLabels()); } catch {}
  try { window.__labelfit = { fit: fitLabels, floor: FLOOR_PX }; } catch {}
}
