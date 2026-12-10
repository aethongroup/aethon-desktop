#!/usr/bin/env node
/* A run that could not see must never look like a run that saw nothing wrong.
 *
 * Which face actually draws the Arabic.
 *
 * A stack whose first entries carry no Arabic glyph does not fail: the browser resolves the missing glyphs one at
 * a time from whatever the device has, so an Arabic heading comes out in the phone's own Arabic face and the same
 * page looks like a different product in Arabic than in English. CORTEX shipped that way - Iowan Old Style and
 * Palatino in --serif, neither with an Arabic glyph.
 *
 * This measures the face instead of reading the stack, because reading the stack is what missed it:
 *   - a known Arabic phrase is rendered through each text stack the product uses
 *   - the same phrase is rendered through each Arabic-capable face the product bundles, and through the generic
 *     sans and serif the device falls back to
 *   - two different phrases are measured, so two faces agreeing on one width by coincidence is not a verdict
 * The stack passes only when its widths match a BUNDLED face and not the generic fallback. "Bundled" means an
 * @font-face in the product's own files; a system face that happens to be installed on this machine does not count,
 * because the next device may not have it.
 *
 *   node tools/release/i18n_arabic_faces.mjs
 *   node tools/release/i18n_arabic_faces.mjs --json
 *
 * What a passing row claims, exactly: a bundled face draws the Arabic. It does not claim the intended family
 * does - two family names for one file have identical widths, and the tool matches whichever it happens to try
 * first. Do not quote the label as proof of the family.
 *
 * Exit 3 when any row could not be measured (no bundled Arabic face reported as loaded), 1 when a text stack
 * resolves to a face the product does not ship, 0 when clean.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const argv = process.argv.slice(2);
const JSON_OUT = argv.includes('--json');
const arg = (k) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : ''; };
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '../..');

/* One row per product: the sheet that holds its fonts and stacks, and the selectors that carry its text. The
   selector list is the product's own reading of itself: body, a heading, and a second-level heading. */
const PRODUCTS = [
  { name: 'EON', sheet: 'eon-web/eon.css', stacks: [['body', 'body'], ['h1', 'h1'], ['h2', 'h2']] },
  { name: 'CORTEX desk', sheet: 'cortex/desk-src/app/app.css', stacks: [['body', 'body'], ['h1', 'h1'], ['window title', '.w-title']] },
  { name: 'CORTEX site', sheet: 'cortex/site-src/public/app.css', stacks: [['body', 'body'], ['h1', 'h1'], ['window title', '.w-title']] },
  { name: 'LUCID', sheet: 'lucid-web/styles.css', stacks: [['body', 'body'], ['h1', 'h1'], ['h2', 'h2']] },
  { name: 'FORGE site', sheet: 'forge-site/index.html', stacks: [['body', 'body'], ['h1', 'h1'], ['h2', 'h2']] },
  { name: 'PRISM', sheet: 'prism/desk-src/app/index.html', stacks: [['body', 'body'], ['h1', 'h1'], ['h2', 'h2']] },
];

const ARABIC_FACE = /(amiri|cairo|tajawal|plex arabic|naskh|kufi|scheherazade|noto sans arabic|noto serif arabic|traditional arabic|arabic)/i;
/* Two words with no space between them on purpose: a space is a Latin-range glyph, so a stack whose first face
   has no Arabic but does have a space draws the space from that face and the word from the fallback. Comparing
   phrases with spaces measured that mixture and matched no face, which is how this was found. */
const PHRASES = ['السلام', 'مكتبة'];

const cssSource = (file, text) => (/\.html?$/.test(file)
  ? [...text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join('\n')
  : text);

/* Every @font-face in the product's own files, and whether its files are shipped in this tree. */
const faces = (sheet) => {
  /* Every file next to the sheet, because a product can declare its Arabic companion face in a different file
     from the one that uses it - CORTEX's display face is declared apart from the stack that names it. */
  const dir = path.dirname(path.join(ROOT, sheet));
  const files = [];
  const walk = (d, depth) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (depth > 2) return;
      if (e.isDirectory()) { if (!/^(node_modules|\.git|fonts?)$/i.test(e.name)) walk(path.join(d, e.name), depth + 1); continue; }
      if (/\.(css|html?)$/i.test(e.name)) files.push(path.join(d, e.name));
    }
  };
  try { walk(dir, 0); } catch { files.push(path.join(ROOT, sheet)); }
  const out = [];
  for (const f of files) {
   const raw = fs.readFileSync(f, 'utf8');
   for (const m of raw.matchAll(/@font-face\s*\{([^}]*)\}/gi)) {
    const fam = m[1].match(/font-family\s*:\s*["']?([^;"']+)/i);
    const src = m[1].match(/url\(\s*["']?([^"')]+)/i);
    const ur = m[1].match(/unicode-range\s*:\s*([^;}]+)/i);
    if (!fam) continue;
    out.push({ family: fam[1].trim(), file: src ? src[1] : '', range: ur ? ur[1].trim() : '', arabic: ARABIC_FACE.test(fam[1]) || (ur && /0600|06FF|0750|08A0/i.test(ur)) });
   }
  }
  return out;
};

/* Any lane can point this at its own product without editing the list:
     node tools/release/i18n_arabic_faces.mjs --sheet web/app.css --name "My product" \
          --stacks body:body,h1:h1,.card-title:.card-title
   The default list is the six products in this tree; a lane with its own sheet passes --sheet. */
if (arg('sheet')) {
  const stacks = (arg('stacks') || 'body:body,h1:h1,h2:h2').split(',').map((x) => x.split(':')).map(([n, sel]) => [n, sel]);
  PRODUCTS.length = 0;
  PRODUCTS.push({ name: arg('name') || arg('sheet'), sheet: arg('sheet'), stacks });
}

const chrome = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((p) => fs.existsSync(p));
if (!chrome) { console.log('UNMEASURED - no Chrome on this machine, so no face was resolved. Not a pass.'); process.exit(1); }

const rows = [];
let failed = 0;
for (const p of PRODUCTS) {
  const sheetPath = path.join(ROOT, p.sheet);
  if (!fs.existsSync(sheetPath)) { console.log(`${p.name}: MISSING ${p.sheet}`); failed++; continue; }
  const bundled = faces(p.sheet).filter((f) => f.arabic);
  const families = [...new Set(bundled.map((f) => f.family))];
  /* The page needs the product's own CSS and its font files reachable: a copy of the sheet next to the fonts, so
     relative url() in @font-face still resolves. */
  /* Always a copy, always beside the original, and a url() that starts at the site root is made relative to the
     sheet. A leading slash means "from the site root", and a copy that keeps it points at the root of nothing: the
     face then fails to load, and a face that failed to load measures as the fallback on both sides of the
     comparison, which reads as a pass. Serving anything is not an option - a tool that hangs is worse than one
     that cannot measure. */
  const base = path.dirname(sheetPath);
  const rawSheet = /\.html?$/.test(p.sheet)
    ? cssSource(p.sheet, fs.readFileSync(sheetPath, 'utf8'))
    : fs.readFileSync(sheetPath, 'utf8');
  /* A product that builds its stylesheet in JavaScript has no CSS in the file to render. Rendering it anyway
     measures the browser's defaults and reports them as the product's - which is how PRISM first produced a table
     row at all. Those rows are COULD-NOT-MEASURE, never a pass and never a fail. */
  if (!rawSheet.trim()) {
    for (const [key] of p.stacks) {
      rows.push({ product: p.name, stack: key, verdict: 'COULD-NOT-MEASURE: the stylesheet is built in JavaScript, so there is nothing in the file to render', unmeasured: true });
      if (!JSON_OUT) console.log(`${p.name.padEnd(12)} ${key.padEnd(14)} COULD-NOT-MEASURE  its stylesheet is built in JavaScript: nothing in the file to render, so no face was measured`);
    }
    continue;
  }
  const css = path.join(base, '.faces-sheet-' + Math.random().toString(36).slice(2) + '.css');
  fs.writeFileSync(css, rawSheet.replace(/url\(\s*(['"]?)\//g, 'url($1'));
  const cssHref = path.basename(css);
  const probe = (sel) => `<div data-s="${sel}"></div>`;
  const page = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">
<link rel="stylesheet" href="file://${css}">
<script>window.__base=${JSON.stringify('file://' + base + '/')}</script></head><body>
${p.stacks.map(([n, sel]) => (sel === 'body'
  /* The body stack is measured on <body> itself: a probe element with class="body" picks up any product rule that
     styles a class by that name, which is how FORGE's body first measured as monospace at 13px. */
  ? `<div data-k="${n}" data-self="1"></div>`
  : `<div data-k="${n}"><h1 class="${sel.replace(/^[.#]/, '')}" style="font-weight:600"></h1></div>`)).join('')}

<script>
const PHRASES=${JSON.stringify(PHRASES)};
const PROPS=['fontSize','fontWeight','fontStyle','fontStretch','fontFeatureSettings','fontVariationSettings','fontKerning','letterSpacing','wordSpacing','textRendering','fontVariant','fontVariantLigatures','fontVariantCaps','fontVariantNumeric','fontOpticalSizing','fontSynthesis','textTransform','direction','unicodeBidi'];
const meas=(el,t)=>{const s=document.createElement('span');s.style.whiteSpace='nowrap';s.style.position='absolute';s.style.visibility='hidden';s.style.left='-9999px';
  const cs=getComputedStyle(el); s.style.fontFamily=cs.fontFamily; for(const k of PROPS) s.style[k]=cs[k];
  s.textContent=t; document.body.appendChild(s); const w=s.getBoundingClientRect().width; s.remove(); return +w.toFixed(2);};
document.fonts.ready.then(async()=>{
  const out={stacks:{}};
  const FACES=${JSON.stringify(families)};
  /* A face is only measured once it is loaded: measuring a family nothing on the page uses reads the fallback,
     so the first version compared the fallback against the fallback and matched nothing. The font shorthand is
     weight before size - "22px 600 'Face'" is invalid and throws, and because the load sat inside a try/catch the
     throw was silent and the weight-specific face was simply never loaded. */
  for(const f of FACES){ try{ await document.fonts.load("16px '"+f+"'", PHRASES.join(' ')); }catch(e){} }
  /* Each candidate face is measured at the stack's own size and weight: comparing a 27px heading against a 20px
     span is how a first version of the tracking fixture called a clean element broken. */
  /* The candidate face is measured with the stack's own spacing and feature settings, not just its family and
     size: leaving letter-spacing behind made every comparison differ by about a pixel, so nothing matched. */
  const at=(cs,fam,t)=>{const s=document.createElement('span');s.style.whiteSpace='nowrap';s.style.position='absolute';s.style.visibility='hidden';s.style.left='-9999px';
    for(const k of PROPS) s.style[k]=cs[k]; s.style.fontFamily=fam;
    s.textContent=t;document.body.appendChild(s);const w=s.getBoundingClientRect().width;s.remove();return +w.toFixed(2);};
  /* A for loop, not forEach: awaiting a font load inside a callback is a syntax error, and a syntax error in this
     script reports "no widths", which reads like a browser problem instead of my own bug. */
  for(const d of document.querySelectorAll('[data-k]')){
    const el=d.dataset.self?document.body:d.firstElementChild; if(!el) continue;
    const cs=getComputedStyle(el);
    const loaded={};
    for(const f of FACES){
      const spec=cs.fontWeight+' '+cs.fontSize+" '"+f+"'";
      try{ await document.fonts.load(spec, PHRASES.join(' ')); }catch(e){}
      /* Assert the face is there before comparing against it. A face that did not load measures as the fallback, and
         the fallback compared with itself is a pass - so an unloaded face must never reach the comparison. */
      try{ loaded[f]=document.fonts.check(spec, PHRASES[0]); }catch(e){ loaded[f]=false; }
    }
    const row={family:cs.fontFamily.split(',')[0].replace(/["']/g,''),size:cs.fontSize,weight:cs.fontWeight,
      w:PHRASES.map(t=>meas(el,t)),faces:{},loaded,generic:{}};
    for(const f of FACES) if(loaded[f]) row.faces[f]=PHRASES.map(t=>at(cs,"'"+f+"'",t));
    row.generic.sans=PHRASES.map(t=>at(cs,'sans-serif',t));
    row.generic.serif=PHRASES.map(t=>at(cs,'serif',t));
    out.stacks[d.dataset.k]=row;
  }
  document.title='F '+JSON.stringify(out);
});
</script></body></html>`;
  const tmp = path.join('/tmp', 'faces-' + Math.random().toString(36).slice(2) + '.html');
  fs.writeFileSync(tmp, page);
  let dom = '';
  try { dom = execFileSync(chrome, ['--headless=new', '--disable-gpu', '--no-sandbox', '--allow-file-access-from-files', '--virtual-time-budget=4000', '--dump-dom', 'file://' + tmp], { encoding: 'utf8', maxBuffer: 1 << 24 }); } catch (e) { dom = String((e && e.stdout) || ''); }
  const m = dom.match(/F (\{[^<]*\})/);
  if (!m) { console.log(`${p.name}: UNMEASURED - the page did not report widths. Not a pass.`); failed++; continue; }
  const res = JSON.parse(m[1].replace(/&quot;/g, '"'));
  try { fs.unlinkSync(css); } catch (e) {}
  const near = (a, b) => a.every((w, i) => Math.abs(w - b[i]) < 0.6);
  for (const [key, v] of Object.entries(res.stacks)) {
    /* A face that measures exactly like the generic fallback is not being used, whatever document.fonts.check says:
       that is how a declared-but-inert @font-face, or a subset with no glyph for the word, reads as a pass. */
    const sameAsFallback = (w) => near(w, v.generic.sans) || near(w, v.generic.serif);
    const usable = families.filter((f) => v.loaded && v.loaded[f] && v.faces[f] && !sameAsFallback(v.faces[f]));
    if (!usable.length) {
      rows.push({ product: p.name, stack: key, family: v.family, widths: v.w, verdict: 'COULD-NOT-MEASURE: no bundled Arabic face reported as loaded', ok: false, unmeasured: true });
      if (!JSON_OUT) console.log(`${p.name.padEnd(12)} ${key.padEnd(14)} ${v.size.padEnd(6)} ${v.family.padEnd(18)} ${v.w.map((w) => w.toFixed(2)).join(' / ').padEnd(18)} COULD-NOT-MEASURE  no bundled Arabic face reported as loaded`);
      continue;
    }
    const which = usable.find((f) => near(v.w, v.faces[f] || []));
    const generic = near(v.w, v.generic.sans) ? 'sans-serif' : near(v.w, v.generic.serif) ? 'serif' : '';
    const verdict = which ? `bundled: ${which}` : generic ? `SYSTEM FALLBACK: ${generic}` : 'no bundled face and not the generic fallback';
    const ok = Boolean(which);
    if (!ok) failed++;
    rows.push({ product: p.name, stack: key, family: v.family, widths: v.w, verdict, ok });
    if (!JSON_OUT) console.log(`${p.name.padEnd(12)} ${key.padEnd(14)} ${v.size.padEnd(6)} ${v.family.padEnd(18)} ${v.w.map((w) => w.toFixed(2)).join(' / ').padEnd(18)} ${ok ? verdict : 'FAIL  ' + verdict}`);
  }
  if (!families.length && !JSON_OUT) console.log(`${p.name.padEnd(12)} (no Arabic-capable face is bundled with this product at all)`);
}
if (JSON_OUT) console.log(JSON.stringify(rows, null, 1));
const unmeasured = rows.filter((r) => r.unmeasured).length;
if (unmeasured) console.log(`\nCOULD NOT MEASURE: ${unmeasured} row(s) had no loaded bundled face, so nothing is claimed about them.${failed > unmeasured ? ` ${failed - unmeasured} row(s) failed.` : ''}`);
else console.log(failed ? `\nFAIL: ${failed} text stack(s) resolve to a face the product does not ship` : '\nok: every text stack draws Arabic with a face the product ships, and every face used was asserted loaded');
process.exit(unmeasured ? 3 : failed ? 1 : 0);
