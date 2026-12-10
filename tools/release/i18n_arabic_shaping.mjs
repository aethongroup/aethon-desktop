#!/usr/bin/env node
/* Arabic is shaped: the letters of a word join into one cursive run, and a font that gives every glyph its own
 * fixed cell cannot do that. A monospace face therefore renders an Arabic word as its isolated letters, and the
 * reader sees a word that is not written in Arabic while every character is correct.
 *
 * This is the defect a tracking guard cannot fix. Measured in Chromium by the Sentrix lane on the same word:
 * 55.55px at letter-spacing 0, at 2.24px and at 3px - tracking is not applied inside a shaped Arabic run at all.
 * A monospace face measured exactly the sum of the isolated letters (ratio 1.000); system-ui measured 0.715.
 *
 * The measurement, per surface:
 *     ratio = width of a known Arabic word through the surface's computed font
 *             / sum of the widths of its letters, one per element, in that same font
 * A shaping face is about 0.7. A monospace face is 1.000 by construction. A text surface fails at 0.90 or above.
 *
 * Every monospace declaration in a product stylesheet must be classified here as one of
 *   text  the surface can hold natural language: it must shape Arabic, the ratio is enforced, and a product
 *         stylesheet has to carry an Arabic override for it
 *   data  the surface holds machine text only (digits, hex, code, URLs): monospace is correct there. It is still
 *         measured and printed with the reason, so nobody has to trust the label
 * A monospace surface that is in neither list FAILS the run, and so does a monospace mention in a stylesheet
 * built in JavaScript that no injected entry covers. A new surface cannot slip in without a decision.
 *
 *   node tools/release/i18n_arabic_shaping.mjs            # scan, measure, judge
 *   node tools/release/i18n_arabic_shaping.mjs --static   # the scan and the classification only
 *
 * Exit 1 on any failure.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const argv = process.argv.slice(2);
const ONLY_STATIC = argv.includes('--static');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '../..');

const SHEETS = [
  ['EON', 'eon-web/eon.css'],
  ['EON android', 'eon-android-src/www/eon.css'],
  ['CORTEX site', 'cortex/site-src/public/app.css'],
  ['CORTEX desk', 'cortex/desk-src/app/app.css'],
  ['LUCID', 'lucid-web/styles.css'],
  ['LUCID looks', 'lucid-web/looks.css'],
  ['LUCID redesign', 'lucid-web/redesign.css'],
  ['FORGE site', 'forge-site/index.html'],
  ['PRISM', 'prism/desk-src/app/index.html'],
];

/* probe: the smallest markup that satisfies the selector, so the product's own rule applies to the node that is
   measured. node: the element inside the probe whose computed font is the surface's font.
   override: a string that must exist in the file, because the fix is a rule and a rule that is not there is the
   defect. Only text surfaces carry one. */
const SURFACES = {
  'eon-web/eon.css': [
    { sel: '.log', kind: 'text', node: '.log', probe: '<div class="log"></div>', override: 'html[lang^="ar"] .log', why: 'audit log lines: the action and the target are localized strings, so an Arabic reader sees Arabic here' },
    { sel: '.clk', kind: 'data', node: '.clk', probe: '<span class="clk"></span>', why: 'the clock: digits only' },
  ],
  'eon-android-src/www/eon.css': [
    { sel: '.log', kind: 'text', node: '.log', probe: '<div class="log"></div>', override: 'html[lang^="ar"] .log', why: 'the same audit log in the Android build' },
    { sel: '.clk', kind: 'data', node: '.clk', probe: '<span class="clk"></span>', why: 'the clock: digits only' },
  ],
  'cortex/site-src/public/app.css': [
    { sel: '.mono', kind: 'data', node: '.mono', probe: '<p class="mono"></p>', why: 'addresses, app ids and cortex:// URLs' },
    { sel: '.wc-addr', kind: 'data', node: '.wc-addr', probe: '<div class="wc-addr"></div>', why: 'a wallet address, hex' },
  ],
  'cortex/desk-src/app/app.css': [
    { sel: '.mono', kind: 'data', node: '.mono', probe: '<p class="mono"></p>', why: 'addresses, app ids and cortex:// URLs' },
    { sel: '.wc-addr', kind: 'data', node: '.wc-addr', probe: '<div class="wc-addr"></div>', why: 'a wallet address, hex' },
  ],
  'lucid-web/styles.css': [
    { sel: '.bubble code', kind: 'data', node: '.bubble code', probe: '<div class="bubble"><code></code></div>', why: 'code inside a reply' },
    { sel: '.cv-code', kind: 'data', node: '.cv-code', probe: '<div class="cv-code"></div>', why: 'the code canvas' },
    { sel: '.df-out', kind: 'data', node: '.df-out', probe: '<div class="df-out"></div>', why: 'diff output' },
  ],
  'lucid-web/looks.css': [
    { sel: '.ver-line', kind: 'data', node: '.ver-line', probe: '<div class="ver-line"></div>', why: 'a version line' },
    { sel: '.tm-log', kind: 'text', node: '.tm-log', probe: '<div class="tm-log"></div>', override: 'html[lang^="ar"] .tm-log', why: 'the terminal log echoes what the person typed, which can be Arabic' },
    { sel: '.tm-prompt', kind: 'data', node: '.tm-prompt', probe: '<div class="tm-prompt"></div>', why: 'the prompt sigil' },
    { sel: '.tm-in', kind: 'text', node: '.tm-in', probe: '<input class="tm-in">', override: 'html[lang^="ar"] .tm-in', why: 'the terminal input: the person types into it' },
    { sel: '.tm-diffbody', kind: 'data', node: '.tm-diffbody', probe: '<div class="tm-diffbody"></div>', why: 'diff body' },
  ],
  'lucid-web/redesign.css': [],
  'forge-site/index.html': [
    { sel: '#fintro .fdmk', kind: 'data', node: '#fintro .fdmk', probe: '<div id="fintro"><span class="fdmk"></span><span class="fn"></span></div>', why: 'the DATUM mark glyph' },
    { sel: '#fintro .fn', kind: 'data', node: '#fintro .fn', probe: '<div id="fintro"><span class="fdmk"></span><span class="fn"></span></div>', why: 'the product name Forge, Latin by construction' },
    /* Stylesheets built in JavaScript cannot be read as CSS from the file, so these are classified by their
       source line and, where they hold text, required to carry an Arabic override in the same string. */
    { sel: 'theme MONO face', kind: 'data', injected: true, match: /MONO="ui-monospace/, why: 'the monospace face the theme hands to code surfaces' },
    { sel: 'content editor textarea', kind: 'text', injected: true, match: /ta\.style\.cssText="[^"]*ui-monospace/, override: 'textarea[translate="no"]', why: 'the person writes the site content here, which can be Arabic' },
    { sel: '#ovfi pre build output', kind: 'data', injected: true, match: /#ovfi pre\{[^}]*monospace/, why: 'build output' },
    { sel: '#pubdlg publish dialog', kind: 'text', injected: true, match: /var\(--mono,ui-monospace/, override: '#pubdlg>div', why: 'a dialog with headings, rows and buttons: its labels are product copy and can be Arabic' },
    { sel: '#qrurl caption', kind: 'data', injected: true, match: /qrurl/, why: 'a URL, LTR by design' },
  ],
  'prism/desk-src/app/index.html': [
    { sel: '.desk-file', kind: 'text', injected: true, match: /\.desk-file\s*\{/, override: 'html[lang^="ar"] .desk-file', why: 'a file name: a person can name a file in Arabic' },
    { sel: 'audit panel', kind: 'data', injected: true, match: /abBuild/, why: 'the developer audit panel, pre-wrapped machine text' },
    { sel: 'auditBadge', kind: 'data', injected: true, match: /auditBadge[\s\S]{0,240}monospace/, why: 'the developer audit badge' },
    { sel: "font picker 'Courier New'", kind: 'data', injected: true, match: /Courier New['"],\s*monospace/, why: 'a face the person picks on purpose, offered beside an Arabic one' },
  ],
};

const MONO = /(ui-monospace|monospace|Menlo|Consolas|Courier|SFMono|Cascadia)/i;
const WORD = 'الباسورد';
const SHAPING_MAX_RATIO = 0.90;

let failed = 0;

const cssSource = (file, text) => (/\.html?$/.test(file)
  /* An HTML file carries its CSS in <style> blocks. Parsing the whole file treats minified JavaScript as CSS and
     produced selectors like `let b=$("auditBadge")`, which is how this scan first reported nonsense. */
  ? [...text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join('\n')
  : text);

const cssRules = (text) => {
  const t = text.replace(/\/\*[\s\S]*?\*\//g, '');
  const out = [];
  for (const m of t.matchAll(/([^{}@]+)\{([^{}]*)\}/g)) out.push([m[1].trim().replace(/\s+/g, ' '), m[2]]);
  return out;
};

const familyOf = (body) => {
  const ff = body.match(/font-family\s*:\s*([^;}]+)/i);
  const fs_ = body.match(/(^|[;\s])font\s*:\s*([^;}]+)/i);
  return (ff && ff[1]) || (fs_ && fs_[2]) || '';
};

console.log('-- scan: every monospace declaration in a product stylesheet must be classified');
const found = [];
for (const [name, rel] of SHEETS) {
  const p = path.join(ROOT, rel);
  if (!fs.existsSync(p)) { console.log(`${name.padEnd(14)} MISSING ${rel}`); failed++; continue; }
  const raw = fs.readFileSync(p, 'utf8');
  const entries = SURFACES[rel] || [];
  const known = new Map(entries.filter((e) => !e.injected).map((e) => [e.sel, e]));
  const seen = new Set();
  for (const [sel, body] of cssRules(cssSource(rel, raw))) {
    const fam = familyOf(body);
    if (!fam || !MONO.test(fam)) continue;
    const k = known.get(sel);
    if (!k) { failed++; console.log(`${name.padEnd(14)} ${sel.padEnd(18)} UNCLASSIFIED monospace surface - decide whether it holds text or machine data, and say why`); }
    else if (!seen.has(sel)) { seen.add(sel); found.push({ ...k, product: name, rel }); }
  }
  for (const sel of known.keys()) {
    /* A classification for a surface that no longer exists is stale information, not a pass. */
    if (!seen.has(sel)) console.log(`${name.padEnd(14)} ${sel.padEnd(18)} classified but no longer a monospace surface - drop the entry`);
  }
  if (/\.html?$/.test(rel)) {
    const spans = [...raw.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => [m.index, m.index + m[0].length]);
    const lines = raw.split('\n');
    let offset = 0, injected = 0;
    for (let i = 0; i < lines.length; i++) {
      const at = offset; offset += lines[i].length + 1;
      if (!/monospace/i.test(lines[i])) continue;
      /* A surface is a declaration, not prose. A comment that explains why a face was replaced must not be
         read as an unclassified surface, or the instrument punishes its own documentation. */
      if (/^\s*(\/\*|\*|\/\/)/.test(lines[i])) continue;
      if (spans.some(([a, b]) => at >= a && at < b)) continue;
      const cover = entries.find((e) => e.injected && e.match && e.match.test(lines[i]));
      if (!cover) { failed++; console.log(`${name.padEnd(14)} line ${i + 1}: monospace outside <style> that no injected surface covers - classify it`); }
      else injected++;
    }
    if (injected) console.log(`${name.padEnd(14)} ${injected} monospace mention(s) in a JS-built stylesheet, all classified`);
  }
  /* A text surface with no Arabic override in the product's own CSS is a fix that was described and not made. */
  for (const e of entries.filter((x) => x.kind === 'text')) {
    if (!e.override || !raw.includes(e.override)) { failed++; console.log(`${name.padEnd(14)} ${e.sel.padEnd(18)} TEXT SURFACE with no Arabic override in this file - expected to find ${e.override || '(none declared)'}`); }
  }
}
console.log(`   ${found.length} rendered surface(s): ${found.filter((f) => f.kind === 'text').length} text, ${found.filter((f) => f.kind === 'data').length} data`);

if (!ONLY_STATIC) {
  const chrome = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((p) => fs.existsSync(p));
  if (!chrome) {
    console.log('shaping: UNMEASURED - no Chrome on this machine, so no ratio was read. Not a pass.');
    failed++;
  } else {
    const bySheet = new Map();
    for (const f of found) { if (!bySheet.has(f.rel)) bySheet.set(f.rel, []); bySheet.get(f.rel).push(f); }
    console.log('\n-- shaped width against the sum of the isolated letters (a shaping face is about 0.7, monospace is 1.000)');
    for (const [rel, list] of bySheet) {
      /* An HTML sheet's CSS lives in <style> blocks: linking the HTML file as a stylesheet loads nothing, which
         is how a first run measured the browser default serif and called it the product's face. */
      let css = path.join(ROOT, rel);
      if (/\.html?$/.test(rel)) {
        const extracted = cssSource(rel, fs.readFileSync(css, 'utf8'));
        if (!extracted.trim()) { console.log(`  ${rel}: no CSS in the file to render (its stylesheet is built in JS); classified and asserted, not measured`); continue; }
        css = path.join('/tmp', 'sheet-' + Math.random().toString(36).slice(2) + '.css');
        fs.writeFileSync(css, extracted);
      }
      const probes = list.map((f, i) => `<div data-probe="${i}">${f.probe}</div>`).join('');
      const nodes = JSON.stringify(list.map((f) => f.node));
      /* The probe markup carries the product's own class so the product's rule applies; the word is written into
         the measured node by script, and the isolated letters are measured in a span that copies that node's
         computed font, so an input or a textarea is measured the same way as a paragraph. */
      const page = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">
<link rel="stylesheet" href="file://${css}"></head><body style="margin:0">${probes}
<script>
const WORD=${JSON.stringify(WORD)}, NODES=${nodes}, out=[];
const PROPS=['fontFamily','fontSize','fontWeight','fontStyle','fontStretch','fontFeatureSettings','fontVariationSettings','fontKerning','letterSpacing','wordSpacing','textRendering'];
const mirror=(cs,text)=>{const s=document.createElement('span');s.style.whiteSpace='nowrap';s.style.position='absolute';s.style.visibility='hidden';s.style.left='-9999px';
 for(const p of PROPS) s.style[p]=cs[p]; s.textContent=text; document.body.appendChild(s);
 const w=s.getBoundingClientRect().width; s.remove(); return w;};
NODES.forEach((sel,i)=>{
 const root=document.querySelector('[data-probe="'+i+'"]'); const el=root&&root.querySelector(sel);
 if(!el){out.push({sel,err:'node not found'});return;}
 const cs=getComputedStyle(el);
 const shaped=mirror(cs,WORD);
 let isolated=0; for(const ch of WORD) isolated+=mirror(cs,ch);
 out.push({sel,shaped:+shaped.toFixed(2),isolated:+isolated.toFixed(2),ratio:+(shaped/isolated).toFixed(3),ff:cs.fontFamily.split(',')[0],fs:cs.fontSize});
});
document.title='S '+JSON.stringify(out);
</script></body></html>`;
      const tmp = path.join('/tmp', 'arabic-shaping-' + Math.random().toString(36).slice(2) + '.html');
      fs.writeFileSync(tmp, page);
      let dom = '';
      try { dom = execFileSync(chrome, ['--headless=new', '--disable-gpu', '--no-sandbox', '--virtual-time-budget=3000', '--dump-dom', 'file://' + tmp], { encoding: 'utf8', maxBuffer: 1 << 24 }); } catch (e) { dom = String((e && e.stdout) || ''); }
      const m = dom.match(/S (\[[^<]*\])/);
      if (!m) { console.log(`  ${rel}: UNMEASURED - the page did not report widths. Not a pass.`); failed++; continue; }
      for (const row of JSON.parse(m[1].replace(/&quot;/g, '"'))) {
        const f = list.find((x) => x.node === row.sel);
        if (!f || row.err) { failed++; console.log(`  ${rel} ${row.sel}: ${row.err || 'no classification'} - not measured`); continue; }
        const bad = f.kind === 'text' && row.ratio >= SHAPING_MAX_RATIO;
        if (bad) failed++;
        console.log(`  ${f.product.padEnd(13)} ${f.sel.padEnd(18)} ${String(row.shaped).padStart(7)}px shaped / ${String(row.isolated).padStart(7)}px isolated = ${row.ratio.toFixed(3)}  ${(row.ff + (f.kind === 'text' ? ' (inherited)' : '')).padEnd(16)} ${f.kind === 'data' ? 'data, monospace is correct here' : bad ? 'FAIL: Arabic does not shape' : 'text, shapes'}`);
      }
    }
  }
}

console.log(failed ? `\nFAIL: ${failed} problem(s) - an Arabic word that does not shape, or a surface nobody classified` : '\nok: every text surface shapes Arabic, every monospace surface is classified, every text surface carries its Arabic override');
process.exit(failed ? 1 : 0);
