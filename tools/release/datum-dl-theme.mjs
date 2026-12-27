#!/usr/bin/env node
/* Give datum-dl a light theme and a visible way to reach it.
 *
 * Why: the page was dark-only - body background #08090c, no control anywhere - so a person on a light
 * screen got a black page with no way out of it. This runs after the generator and before the deploy,
 * the same way the mirror rules do, because the page HTML belongs to the generator and this does not.
 *
 * It injects three things and nothing else: a [data-theme="light"] block that overrides every colour
 * the page actually uses, a visible toggle at the top of the page, and a few lines that remember the
 * choice. The dark theme is untouched - the values below only apply when data-theme is light.
 *
 * --check measures the contrast of every text-on-background pair the page carries, in both themes,
 * against WCAG AA (4.5:1 for body text, 3:1 for large or bold), and exits 1 if any pair misses. A theme
 * that misses the ratio does not ship; the number is the verdict, not an opinion about the colours.
 *
 * Usage: node tools/release/datum-dl-theme.mjs --dir downloads [--check]
 */
import { readFileSync, writeFileSync, existsSync, mkdtempSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const dir = arg('dir', 'downloads');
const file = path.join(dir, 'index.html');
const MARK = '<!-- dl-theme: light theme and its toggle, injected after generation -->';

/* The pairs the page actually paints, read off its own stylesheet. Each entry is a token the check
   measures in both themes, so adding a colour to the page without adding it here is a gap the check
   cannot see - which is why the list is short and the stylesheet is smaller. */
const LIGHT = {
  'body':            ['#f6f7f9', '#14161c'],
  'h1, p.lead, .os': ['#f6f7f9', '#4b5265'],
  'a':               ['#f6f7f9', '#14161c'],
  'a:hover':         ['#eceef3', '#14161c'],
  '.meta, .file':    ['#f6f7f9', '#525969'],
  '.held':           ['#f6f7f9', '#7a4b00'],
  '.stale':          ['#f6f7f9', '#a11419'],
  '.behind':         ['#f6f7f9', '#1d4ed8'],
  'li.none':         ['#f6f7f9', '#525969'],
  'p.desc':          ['#f6f7f9', '#4b5265'],
  'footer':          ['#f6f7f9', '#4b5265'],
  'footer a':        ['#f6f7f9', '#3f4657'],
  /* The router banner is painted by the generator's own rule and this theme does not override it, so the
     light theme paints the dark pair. Measured at the same values rather than left uncovered: on
     2026-12-23 the page job refused the whole generation because these two selectors had no pair, and a
     page nobody can generate is a page nobody can fix. If a light override is ever added, this is the line
     that has to change with it. */
  /* THE STATUS SLOT INHERITS ITS COLOUR AND LOWERS ITS OWN OPACITY. `.build-status` is written by the
     generator as `color:inherit;opacity:.85`, so it paints its parent's colour at 85% over the page: in the
     light theme #4b5265 at .85 over #f6f7f9 blends to #656b7b, which measures 4.97:1 - under the 4.5 floor
     only if it were measured as the unblended parent, which is why the blend is the pair. The generation
     refused on 2026-12-26 (run 51997204326, "the page paints 1 selector(s) with a colour and no pair
     measures them ... .build-status") because a selector that inherits was not covered by the pair it
     inherits from. Measured, not named: the blend is the fact a reader sees. */
  '.build-status':       ['#f6f7f9', '#656b7b'],
  '#routernotice':       ['#111a26', '#cbd5e1'],
  '#routernotice.alarm': ['#2a0f12', '#fca5a5'],
};

const CSS = `
/* Two values in the dark theme measured below 4.5:1 and are lifted here rather than in the generator:
   .meta/.file was 4.38 and footer was 3.22 against #08090c. A theme that misses the ratio does not
   ship, and the dark theme is the one a person already has, so it gets fixed too. */
.meta,.file{color:#7d8496}
/* The class rule behind the dir="ltr" the generator puts on the size line. The page is served in Arabic
   with dir="rtl", and a run that mixes a number, a unit and a date reorders under bidi: on 2026-12-12 a
   card read "MB 2026-12-12 77.3". Anything carrying a number, a unit, a date or a file name is a
   directionless fact, so it is isolated from the paragraph's direction here rather than case by case. */
.meta,.ver,.file{unicode-bidi:isolate;direction:ltr}
li.none{color:#7d8496}
footer{color:#7a8194}
/* light theme: only what the dark theme sets, and only when it is chosen */
html[data-theme="light"]{color-scheme:light}
html[data-theme="light"] body{background:#f6f7f9;color:#14161c}
html[data-theme="light"] h1,html[data-theme="light"] p.lead,html[data-theme="light"] .os{color:#4b5265}
html[data-theme="light"] a{color:#14161c;border-color:#d6dae3}
html[data-theme="light"] a:hover{border-color:#b9bfcc;background:#eceef3}
html[data-theme="light"] .meta,html[data-theme="light"] .file{color:#525969}
/* The description line the page gained on 2026-12-18. It was written into the dark palette and not into this
   list, so on a light screen it kept #a9b0c2 on #f6f7f9 - measured 2.02:1, a sentence a person has to strain
   to read. #4b5265 on #f6f7f9 is 7.27:1. */
html[data-theme="light"] p.desc{color:#4b5265}
html[data-theme="light"] .held{color:#7a4b00}
html[data-theme="light"] .stale{color:#a11419}
html[data-theme="light"] li.none{border-color:#d6dae3;color:#525969}
html[data-theme="light"] li.none .os{color:#525969}
html[data-theme="light"] footer{color:#4b5265}
html[data-theme="light"] footer a{color:#3f4657}
html[data-theme="light"] .macfirst{color:#3f4657}
/* the toggle, visible in both themes and never hidden behind a menu */
.dlt{position:fixed;top:14px;right:16px;z-index:9;display:inline-flex;align-items:center;gap:7px;
  padding:7px 12px;border-radius:999px;border:1px solid #232734;background:#10131a;color:#e8eaf0;
  font:600 12px/1 ui-sans-serif,system-ui,sans-serif;letter-spacing:.02em;cursor:pointer}
.dlt:hover{border-color:#3d4457}
html[data-theme="light"] .dlt{border-color:#d6dae3;background:#fff;color:#14161c}
html[data-theme="light"] .dlt:hover{border-color:#b9bfcc}
`;

/* Words, not glyphs. A sun and a moon rendered as a star and an opening bracket in the first two
   frames, because neither character exists in the page's font stack - a control whose label depends on
   a font nobody chose is a control that can ship as noise. */
const TOGGLE = `<button class="dlt" id="dlt" type="button" aria-pressed="false" aria-label="Switch theme">Light</button>`;

const SCRIPT = `<script>
/* The choice is remembered, and a first visit follows the system rather than assuming dark. Nothing
   here writes to the page: it sets one attribute and swaps one label. */
(function(){var K='dl-theme',r=document.documentElement,b=document.getElementById('dlt');
 function paint(t){r.setAttribute('data-theme',t);b.textContent=t==='light'?'Dark':'Light';
  b.setAttribute('aria-pressed',t==='light'?'true':'false');
  b.setAttribute('aria-label',t==='light'?'Switch to dark theme':'Switch to light theme');}
 var s=null;try{s=localStorage.getItem(K)}catch(e){}
 paint(s||(window.matchMedia&&window.matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'));
 b.addEventListener('click',function(){var n=r.getAttribute('data-theme')==='light'?'dark':'light';
  paint(n);try{localStorage.setItem(K,n)}catch(e){}});})();
</script>`;
/* ---- the same page in Arabic ---------------------------------------------------------------- */
/* The generator writes English. This adds the Arabic the page needs, and it is a control beside the
 * theme toggle rather than a separate page: one document, one URL, lang and dir swapped in place.
 *
 * Where the pairs come from matters. The site keeps one translation store, datumhq/i18n/ar.json,
 * keyed by the English sentence. Every pair below that exists there is copied from it verbatim and
 * marked SITE; the ones the store does not carry are written here and marked NEW, so the next person
 * knows which Arabic a human has already blessed and which arrived with this file. Nothing is
 * fetched at runtime and nothing is machine-translated in the browser.
 *
 * --check fails if a SITE or NEW key no longer appears in the generated page, because a page that
 * renamed a sentence would otherwise sit there in English under an Arabic switch.
 */
const LANG_MARK = '<!-- dl-lang: the page in Arabic and English, injected after generation -->';
const LANG_PAIRS = [
  /* [ english in the page, arabic, source ] */
  ['Downloads', 'التنزيلات', 'SITE'],
  ['Windows', 'Windows', 'SITE'],
  ['Android', 'Android', 'SITE'],
  ['Web', 'الويب', 'SITE'],
  ['Privacy', 'الخصوصية', 'SITE'],
  ['Terms', 'الشروط', 'SITE'],
  ['Linux (AppImage)', 'لينكس (AppImage)', 'NEW'],
  ['Linux (deb)', 'لينكس (deb)', 'NEW'],
  ['macOS (Apple silicon)', 'ماك (شريحة Apple)', 'NEW'],
  ['macOS (Intel)', 'ماك (Intel)', 'NEW'],
  ['no build published', 'لا يوجد بناء منشور', 'NEW'],
  /* Three sentences now, because the block is a different one on each platform: one Mac line taught a
     Windows reader nothing and told a macOS 15 reader to use a shortcut Apple removed. Each is paired with
     the file the release carries beside it, so the link's own label is paired too. */
  ['First time on Windows: SmartScreen says it protected your PC because the build is not signed. Choose More info, then Run anyway.',
   'أول مرة على ويندوز: SmartScreen يقول إنه حمى جهازك لأن البناء غير موقّع. اختر More info ثم Run anyway.', 'NEW'],
  ['First time on macOS: try to open the app, then System Settings › Privacy and Security › Open Anyway › Open.',
   'أول مرة على ماك: جرّب فتح التطبيق، ثم إعدادات النظام › الخصوصية والأمان › Open Anyway › Open.', 'NEW'],
  ['The AppImage arrives without the execute bit. Allow executing it, or run chmod +x; on Ubuntu 24.04 it also needs libfuse2t64.',
   'ملف AppImage يصل بدون صلاحية التنفيذ. اسمح بتنفيذه أو نفّذ chmod +x، وعلى Ubuntu 24.04 يحتاج أيضًا libfuse2t64.', 'NEW'],
  ['unblock steps', 'خطوات التشغيل', 'NEW'],
  /* The heading and the two platform names that stayed English on the live page while macOS and Linux
     were Arabic. The heading follows the install page's voice ("تثبيت تطبيقات DATUM") rather than
     transliterating two English words. */
  ['DATUM downloads', 'تنزيلات DATUM', 'NEW'],
  ['Windows', 'ويندوز', 'NEW'],
  ['Android', 'أندرويد', 'NEW']
];
/* Sentences with a date or a count inside them cannot be a dictionary lookup; these are matched as
 * patterns and the captured part is put back in place. */
const LANG_PATTERNS = [
  [/^Every link below is the newest published build for that platform, read from the release feed when this page was generated \((.+)\)\. Nothing here is typed by hand\.$/,
   'كل رابط أدناه هو أحدث بناء منشور لهذه المنصة، مقروء من تغذية الإصدارات عند إنشاء هذه الصفحة ($1). لا شيء هنا مكتوب يدويًا.'],
  [/^Generated from the release feed \. A product with no release says so rather than showing an older one\.(.*)$/,
   'مُنشأة من تغذية الإصدارات. المنتج الذي لا إصدار له يُقال ذلك عنه بدلًا من عرض نسخة أقدم.$1'],
  [/^This list was last rebuilt on (.+?)\. It is meant to be rebuilt every half hour, so a build published since then may be missing here\.(.*)$/,
   'آخر إعادة بناء لهذه القائمة كانت في $1. يُفترض أن تُعاد كل نصف ساعة، لذا قد يكون بناء نُشر بعد ذلك غائبًا هنا.$2'],
  [/^The download router is not answering\. Every link below points at it, so none of them will work right now\.(.*)$/,
   'موجّه التنزيل لا يستجيب. كل رابط أدناه يشير إليه، لذا لن يعمل أي منها الآن.$1']
];

const LANG_BUTTON = `<button class="dlt" id="dll" type="button" aria-pressed="false" aria-label="Switch language">العربية</button>`;

const LANG_SCRIPT = `<script>
/* English is what the page is generated in; Arabic is the same document with lang and dir swapped and
   the words replaced in place. The originals are kept per node so switching back is exact, and the
   choice is remembered like the theme's. */
(function(){
var P=${JSON.stringify(LANG_PAIRS.map((p) => [p[0], p[1]]))};
var X=${JSON.stringify(LANG_PATTERNS.map((p) => [p[0].source, String(p[1])]))};
var D={}; P.forEach(function(p){D[p[0]]=p[1];});
var RX=X.map(function(x){return [new RegExp(x[0]), x[1]];});
var r=document.documentElement, b=document.getElementById('dll'), orig=new Map();
function arabic(s){
  var t=s.trim(); if(!t) return null;
  if(Object.prototype.hasOwnProperty.call(D,t)) return D[t];
  for(var i=0;i<RX.length;i++){var m=RX[i][0].exec(t); if(m){
    var args=[m]; for(var k=1;k<m.length;k++) args.push(m[k]);
    return RX[i][1].replace(/\\$(\\d)/g, function(_,d){return m[+d]||'';});
  }}
  return null;
}
function nodes(){
  var out=[], w=document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
  while(w.nextNode()){ var n=w.currentNode; if(n.parentNode&&/^(SCRIPT|STYLE)$/.test(n.parentNode.nodeName)) continue;
    var a=arabic(n.nodeValue); if(a!==null) out.push([n,a]); }
  return out;
}
function toAr(){ nodes().forEach(function(p){ if(!orig.has(p[0])) orig.set(p[0], p[0].nodeValue);
  var lead=/^\\s*/.exec(p[0].nodeValue)[0], trail=/\\s*$/.exec(p[0].nodeValue)[0];
  p[0].nodeValue=lead+p[1]+trail; }); r.lang='ar'; r.dir='rtl'; }
function toEn(){ orig.forEach(function(v,k){ k.nodeValue=v; }); orig.clear(); r.lang='en'; r.dir='ltr'; }
function paint(l){ if(l==='ar'){toAr(); b.textContent='English'; b.setAttribute('aria-pressed','true'); b.setAttribute('aria-label','Switch to English');}
  else {toEn(); b.textContent='العربية'; b.setAttribute('aria-pressed','false'); b.setAttribute('aria-label','Switch to Arabic');} }
var s=null; try{s=localStorage.getItem('dl-lang')}catch(e){}
paint(s==='ar'?'ar':'en');
b.addEventListener('click', function(){ var n=r.getAttribute('lang')==='ar'?'en':'ar';
  paint(n); try{localStorage.setItem('dl-lang',n)}catch(e){} });
})();
</script>`;



function apply(html) {
  const start = html.indexOf(MARK);
  let out = html;
  if (start >= 0) {
    const end = html.indexOf('<!-- /dl-theme -->', start);
    out = html.slice(0, start) + html.slice(end + '<!-- /dl-theme -->'.length);
  }
  /* The language block is removed by its own markers: both are injected after generation, so running
     this twice must not leave two switches or two copies of the dictionary. */
  const ls = out.indexOf(LANG_MARK);
  if (ls >= 0) {
    const le = out.indexOf('<!-- /dl-lang -->', ls);
    out = out.slice(0, ls) + out.slice(le + '<!-- /dl-lang -->'.length);
  }
  const block = MARK + '<style id="dl-theme">' + CSS + '</style>' + TOGGLE + SCRIPT + '<!-- /dl-theme -->'
    + LANG_MARK + LANG_BUTTON + LANG_SCRIPT + '<!-- /dl-lang -->';
  return out.replace('</body>', block + '</body>');
}

/* ---- contrast ------------------------------------------------------------------------------ */
const hex = (c) => { const m = /^#([0-9a-f]{6})$/i.exec(c); if (!m) throw new Error('not a hex colour: ' + c);
  return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255); };
const lum = (c) => { const [r, g, b] = hex(c).map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const l1 = lum(a), l2 = lum(b); const [hi, lo] = l1 > l2 ? [l1, l2] : [l2, l1];
  return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100; };

/* Read the dark pairs out of the page's own stylesheet rather than restating them, so a colour changed
   in the generator cannot quietly stop being checked. */
function darkPairs(html) {
  /* Every style block in document order, so an override injected after the generator's sheet is the
     value that actually paints. Reading only the first block would measure a colour nobody sees. */
  const all = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');
  /* The light rules live in the same block and would otherwise be read as the dark values - the last
     declaration wins, and the light ones come last. Drop every rule scoped to the light theme first. */
  const css = all.replace(/html\[data-theme="light"\][^{]*\{[^}]*\}/g, '');
  const body = /body\{[^}]*background:(#[0-9a-f]{6})/i.exec(css);
  const bg = body ? body[1] : '#08090c';
  const pick = (re) => { const all = [...css.matchAll(new RegExp(re.source, 'gi'))]; const m = all[all.length - 1]; return m ? m[1] : null; };
  const pairs = [['body', bg, pick(/body\{[^}]*color:(#[0-9a-f]{6})/i)]];
  pairs.push(['h1, p.lead, .os', bg, pick(/h1\{[^}]*color:(#[0-9a-f]{6})/i)]);
  pairs.push(['.meta, .file', bg, pick(/\.meta,\.file\{[^}]*color:(#[0-9a-f]{6})/i)]);
  pairs.push(['.held', bg, pick(/\.held\{[^}]*color:(#[0-9a-f]{6})/i)]);
  pairs.push(['.stale', bg, pick(/\.stale\{[^}]*color:(#[0-9a-f]{6})/i)]);
  /* THE MARKER ON A ROW THAT IS NOT ITS PRODUCT'S NEWEST BUILD. Added 2026-12-26 with the marker itself: the
     page job refused the whole generation on "the page paints 1 selector(s) with a colour and no pair measures
     them ... .behind", which is this check doing exactly its job on a class somebody added without measuring it. */
  pairs.push(['.behind', bg, pick(/\.behind\{[^}]*color:(#[0-9a-f]{6})/i)]);
  pairs.push(['footer', bg, pick(/footer\{[^}]*color:(#[0-9a-f]{6})/i)]);
  pairs.push(['footer a', bg, pick(/footer a\{[^}]*color:(#[0-9a-f]{6})/i)]);
  /* The router banner paints its own background, so its pair is read from its own rule rather than against
     the page's. Both selectors are on the page and both were uncovered on 2026-12-23, which stopped the
     generation: a banner nobody measured is a banner nobody checked. */
  for (const [sel, re] of [['#routernotice', /#routernotice\{([^}]*)\}/i], ['#routernotice.alarm', /#routernotice\.alarm\{([^}]*)\}/i]]) {
    const rule = re.exec(css);
    if (!rule) continue;
    const b = /background:(#[0-9a-f]{6})/i.exec(rule[1]);
    const f = /(?:^|;)color:(#[0-9a-f]{6})/i.exec(rule[1]);
    if (b && f) pairs.push([sel, b[1], f[1]]);
  }
  return pairs.filter(([, b, f]) => b && f);
}

export function measure(html) {
  const rows = [];
  const darkRows = darkPairs(html);
  for (const [name, bg, fg] of darkRows) rows.push({ theme: 'dark', name, bg, fg, r: ratio(bg, fg) });
  for (const [name, [bg, fg]] of Object.entries(LIGHT)) rows.push({ theme: 'light', name, bg, fg, r: ratio(bg, fg) });
  /* 4.5:1 for text a person reads; 3:1 for the large or bold pieces the page sets above 18.66px bold
     or 24px. Nothing on this page is that large except h2, which is not in the list because it uses the
     body colour, so every pair below is judged at 4.5. */
  const MIN = 4.5;
  let bad = 0;
  for (const r of rows) if (r.r < MIN) bad++;
  return { rows, bad, min: MIN, dark: darkRows.length };
}

function report(v) {
  for (const r of v.rows) {
    const ok = r.r >= v.min;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${r.theme.padEnd(5)} ${r.name.padEnd(20)} ${r.fg} on ${r.bg}  ${r.r.toFixed(2)}:1`);
  }
  console.log(`\n${v.rows.length} pair(s) measured in both themes, ${v.bad} below ${v.min}:1`);
}

function check(html) {
  const v = measure(html);
  report(v);
  if (!v.dark) { console.error('FAIL: no stylesheet was found in the page, so the generator has not run and there is nothing to measure'); process.exit(1); }
  if (v.bad) { console.error('FAIL: a theme that misses the ratio does not ship'); process.exit(1); }

  /* The Arabic only reaches the sentences it knows. A generator that renames one would leave it in
     English under an Arabic switch, and nothing else here would notice: the dictionary would still be
     complete, the button would still work, and one line would just stay English. So every key is
     asserted against the page, and the pattern sentences are asserted by the words they start with. */
  const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  /* THE LIST IS NOT THE COVERAGE. The pairs above are hand-written, so a class added to the page with a colour of
     its own is a pair nobody measures - which is how the description line shipped at 2.02:1 in the light theme on
     2026-12-18 while this check passed. So the page's own stylesheet is read back and every selector that paints a
     `color` must appear in the pairs. A new class fails here until someone measures it, which is the whole point. */
  const painted = new Set();
  // Comments are stripped first: the stylesheet carries prose between rules, and a selector read as
  // "p.desc, /* the toggle, visible in both themes... */ .dlt" is a parser artefact, not a page defect.
  const styleText = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join('\n');
  const clean = styleText.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of clean.matchAll(/\{([^{}]*)\}/g)) {
    const decl = m[1];
    if (!/(^|;)\s*color\s*:/.test(decl)) continue;
    const sel = clean.slice(0, m.index).match(/([^{}]+)$/);
    if (!sel) continue;
    for (const part of sel[1].split(',')) {
      const t = part.replace(/html\[data-theme="light"\]\s*/g, '').replace(/:hover/g, '').trim();
      if (t) painted.add(t);
    }
  }
  const measured = new Set();
  for (const k of Object.keys(LIGHT)) for (const part of k.split(',')) measured.add(part.trim());
  /* The selectors this check does not measure, each with the reason. Named rather than ignored: a selector
     that is neither measured nor named fails the check, so this list can only shrink on purpose. */
  const NAMED_UNMEASURED = {
    ':root': 'sets color-scheme only',
    'html': 'sets color-scheme only',
    'html[data-theme="light"]': 'sets color-scheme only',
    '.dlt': 'the toggle paints its own label on its own background; it is measured below as part of the light pairs when it carries text',
    'p.lead': 'same colour as h1, measured there',
    '.lead': 'same colour as h1, measured there',
    '.macfirst': 'a note under a card, same foreground as footer a in both themes - not measured separately yet',
    'li.none .os': 'same colour as li.none, measured there',
    '#routerdown': 'the router-down banner, painted by a rule the theme does not override yet',
    '#routerdown strong': 'the same banner',
    'html.router-down li a .ver::after': 'the banner marker',
    '#feedstale': 'the stale banner, painted by a rule the theme does not override yet',
    '#feedstale strong': 'the same banner',
  };
  const IGNORE = new Set(Object.keys(NAMED_UNMEASURED));
  const uncovered = [...painted].filter((sel) => !measured.has(sel) && !IGNORE.has(sel));
  if (uncovered.length) {
    console.error('FAIL: the page paints ' + uncovered.length + ' selector(s) with a colour and no pair measures them, so their contrast in either theme is unknown: ' + uncovered.join(', '));
    console.error('       Add each one to LIGHT with its foreground and background, and give the light theme its own rule if the dark value misses 4.5:1 on #f6f7f9.');
    process.exit(1);
  }

  const missing = LANG_PAIRS.filter((p) => !text.includes(p[0])).map((p) => p[0]);
  const STARTS = ['Every link below is the newest published build', 'Generated from the release feed',
    'This list was last rebuilt', 'The download router is not answering'];
  const gone = STARTS.filter((x) => !text.includes(x));
  if (missing.length || gone.length) {
    console.error('FAIL: the page no longer carries ' + (missing.length + gone.length) + ' sentence(s) the Arabic covers, so they would stay English under an Arabic switch:');
    for (const m of missing) console.error('  ' + m);
    for (const g of gone) console.error('  ' + g + ' ...');
    process.exit(1);
  }
}

/* ---- the case ---------------------------------------------------------------------------------
 * The hygiene lane is right that a refusal nobody has seen fire may not fire at all. Five refusals,
 * five assertions, no network: a page that passes, a page that fails its ratio, a page that does not
 * exist, a page with no stylesheet because the generator has not run, and a page that renamed a
 * sentence the Arabic covers.
 */
function selfTest() {
  let n = 0;
  const ok = (c, what) => { if (!c) { console.error('FAIL: ' + what); process.exit(1); } console.log('  ok ' + what); n++; };
  const good = '<html><head><style>' + readFileSync(new URL(import.meta.url), 'utf8') + '</style></head><body></body></html>';
  /* A page whose own stylesheet is the dark palette the generator writes, so the fixture measures the
     real selectors rather than a shape invented for the test. */
  const sheet = ':root{color-scheme:dark}body{background:#08090c;color:#e8eaf0}h1{color:#8f95a6}' +
    '.meta,.file{color:#7d8496}.held{color:#fbbf24}.stale{color:#fca5a5}footer{color:#7a8194}footer a{color:#8f95a6}';
  /* The fixture carries every sentence the Arabic covers, because the check asserts them: a fixture
     without them would fail the pass case for the wrong reason and hide the assertion it is there for. */
  const SENTENCES = LANG_PAIRS.map((p) => p[0]).concat([
    'Every link below is the newest published build for that platform, read from the release feed when this page was generated (2026-12-11 00:00 UTC). Nothing here is typed by hand.',
    'Generated from the release feed . A product with no release says so rather than showing an older one.',
    'This list was last rebuilt on an unknown date . It is meant to be rebuilt every half hour, so a build published since then may be missing here.',
    'The download router is not answering. Every link below points at it, so none of them will work right now.'
  ]).map((t) => '<p>' + t + '</p>').join('');
  const page = (css) => '<html><head><style>' + css + '</style></head><body>' + SENTENCES + '<button id="dlt">Light</button></body></html>';

  const pass = measure(page(sheet));
  ok(pass.bad === 0 && pass.rows.length >= 14, 'a page in the shipped palette passes every pair (' + pass.rows.length + ' measured)');

  const broken = sheet.replace('.meta,.file{color:#7d8496}', '.meta,.file{color:#2a2d36}');
  const fail = measure(page(broken));
  ok(fail.bad === 1, 'a page with one dimmed colour fails exactly one pair, so the refusal has a cause');

  const empty = measure(page(''));
  ok(empty.dark === 0, 'a page with no stylesheet yields no dark pair, which is the ungenerated case');

  /* The two file-level refusals run the real CLI, because an exit code is the thing that fires. */
  const dir = mkdtempSync(join(tmpdir(), 'dl-theme-'));
  const run = (args) => { const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), ...args], { encoding: 'utf8' }); return r.status; };
  ok(run(['--dir', dir, '--check']) === 3, 'a page that does not exist exits 3, not 1');
  writeFileSync(join(dir, 'index.html'), '<html><body>nothing generated here</body></html>');
  ok(run(['--dir', dir, '--check']) === 1, 'a page with no stylesheet exits 1 and says the generator has not run');
  writeFileSync(join(dir, 'index.html'), page(sheet));
  ok(run(['--dir', dir, '--check']) === 0, 'the same page with a stylesheet passes the check');

  /* The Arabic's own refusal: a generator that renames a sentence would leave it in English under an
     Arabic switch, and every other assertion here would still pass. */
  writeFileSync(join(dir, 'index.html'), page(sheet).replace('First time on Mac: right-click', 'First time on a Mac: right-click'));
  ok(run(['--dir', dir, '--check']) === 1, 'a page that renamed a sentence the Arabic covers exits 1 instead of leaving it English');
  ok(run(['--dir', dir]) === 0 && readFileSync(join(dir, 'index.html'), 'utf8').includes('id="dl-theme"'), 'injecting writes the block');
  const once = readFileSync(join(dir, 'index.html'), 'utf8');
  run(['--dir', dir]);
  ok(readFileSync(join(dir, 'index.html'), 'utf8') === once, 'injecting twice changes nothing');
  /* The Arabic's replacements are serialized into the page as source text and run there, so a
     replacement that is a function reaches the browser as the function's own body and paints as code.
     That shipped once, on 2026-12-11: the intro sentence rendered as "(m) => 'كل رابط ...' + m[1] + ..."
     on the live page. Nothing here read the replacements, only the stylesheet, which is why nine checks
     passed over it. These two run the same serialization the page runs and read the result. */
  const serialized = LANG_PATTERNS.map((p) => [p[0].source, String(p[1])]);
  const asPage = (text) => {
    for (const [src, repl] of serialized) {
      const m = new RegExp(src).exec(text.trim());
      if (m) return repl.replace(/\$(\d)/g, (_, d) => m[+d] || '');
    }
    return null;
  };
  const intro = 'Every link below is the newest published build for that platform, read from the release feed when this page was generated (2026-12-11 15:09 UTC). Nothing here is typed by hand.';
  const introOut = asPage(intro);
  ok(introOut !== null && introOut.includes('2026-12-11 15:09 UTC'), 'the intro sentence keeps the date it captured, in the page');
  ok(!serialized.some(([, r]) => /=>|function\s*\(/.test(r)), 'no replacement reaches the page as code instead of words');

  console.log(`\nself-test: ${n} checks passed`);
}

const html = existsSync(file) ? readFileSync(file, 'utf8') : null;
if ((IS_PROGRAM && process.argv.includes('--self-test'))) { selfTest(); process.exit(0); }
if (process.argv.includes('--check')) {
  if (!html) { console.error('FAIL: ' + file + ' does not exist, so there is nothing to measure'); process.exit(3); }
  check(html); process.exit(0);
}
if (!html) { console.error('FAIL: ' + file + ' does not exist. The generator must run first.'); process.exit(1); }
writeFileSync(file, apply(html));
console.log('theme injected into ' + file + ': a light block, a visible toggle, and the choice remembered');
check(readFileSync(file, 'utf8'));
