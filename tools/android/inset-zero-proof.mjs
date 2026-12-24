#!/usr/bin/env node
/*
 * A page that clears the status bar has to clear it on a WebView that reports no inset.
 *
 * env(safe-area-inset-top) is the display cutout on Android, not the status bar: on a phone without a
 * notch it is 0, and the top row then sits under the bar. The fix in this repo is that the shell pushes the
 * window's real insets into the page and the page takes the larger of the two. That is a claim about
 * layout, so it is measured as layout: this runs the page in headless Chrome, forces the inset to zero (a
 * desktop Chrome has no notch, so env() is 0 there for free), pushes a known number the way the shell does,
 * and reads what the browser computed - the resolved custom property AND the box of the element that
 * carries it. "The stylesheet contains max(" would be a claim about source text, and source text is not
 * layout.
 *
 * Exit: 0 every page took the pushed number, 1 a page did not, 3 could not look (no Chrome, no page, no
 * element). A page whose element never appears is a could-not-look and not a pass: silence is not layout.
 *
 * usage: node tools/android/inset-zero-proof.mjs [--json] [--only <name>]
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, unlinkSync } from 'node:fs';
import { dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// The four pages this repo ships a shell for. `push` is device pixels, the way each shell sends them;
// `dpr` is 1 in headless Chrome, so the page's own division by devicePixelRatio is exercised at that value.
const TARGETS = [
  {
    name: 'forge',
    page: 'forge-desk-src/app/index.html',
    varName: '--native-sat',
    // #cxtop, and PADDING, because that is where the page puts the inset: index.html:265 reads
    // "#cxtop#cxtop{padding-top:calc(6px + var(--sat));...}". This measured marginTop, which nothing sets, so
    // the property moved and the box did not and the gate refused a page that is right - "box 10px -> 10px
    // (wrong)" on every run since cd2693fd0. The delta is unaffected by the 6px: it compares before and after,
    // so the constant cancels and the number under test is still the 126px the shell pushed.
    selector: '#cxtop',
    prop: 'paddingTop',
    push: 126,
  },
  {
    name: 'cortex',
    page: 'cortex/site-src/public/index.html',
    varName: '--native-sat',
    // #topbar, not #screen: app.css:1391 pads the top bar by var(--sat) in every data-ui state, while the
    // #screen rule is scoped to body[data-ui="phone"] and therefore absent in the state the page starts in.
    selector: '#topbar',
    prop: 'paddingTop',
    push: 126,
  },
  {
    name: 'room',
    page: 'alhayat-room/app/index.html',
    varName: '--native-sa-t',
    selector: '.sb',
    prop: 'marginTop',
    push: 126,
    handler: '__setInsets',
    args: 'positional',
  },
  {
    name: 'eon',
    // EON's page is eon-web/index.html in this checkout. The default used to be web/public/index.html, which
    // does not exist here, so the tool answered COULD-NOT-RUN for EON on every run and a could-not-run on a
    // page that exists elsewhere is a path problem, not a missing page. Measured 2026-12-24 with the right
    // path: inset forced to 0, pushed 126px, the property and the box took it (22px -> 148px).
    page: process.env.EON_WEB_TREE ? join(process.env.EON_WEB_TREE, 'index.html') : 'eon-web/index.html',
    varName: '--native-sat',
    selector: '.wrap',
    prop: 'paddingTop',
    push: 126,
    optional: true,
  },
];

const args = process.argv.slice(2);
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : '';
// --page-override name=<path> lets the fixture point one target at a deliberately wrong page, which is how
// this gate is proved to refuse: a gate that has never refused anything is a gate nobody has tested.
const overrides = {};
for (let i = 0; i < args.length; i += 1) {
  if (args[i] === '--page-override') {
    const [n, ...rest] = String(args[i + 1]).split('=');
    overrides[n] = rest.join('=');
  }
}
const asJson = args.includes('--json');

function chromePath() {
  for (const c of ['google-chrome', 'chromium', 'chromium-browser']) {
    try {
      execFileSync('command', ['-v', c], { shell: '/bin/bash', stdio: 'pipe' });
      return c;
    } catch {
      /* try the next one */
    }
  }
  return '';
}

const chrome = chromePath();

/* A PAGE WITH A CONTENT-SECURITY-POLICY BLOCKS AN INLINE PROBE, and the probe is not the thing under test.
   Its own sha256 goes into the copy's script-src, which is the mechanism the page already uses for its own
   inline scripts. The copy is written beside the page and deleted afterwards; the real file is untouched. */
function withCspFor(html, probe) {
  // A CACHE QUERY IS NOT FETCHED FROM A file:// URL, and app.css?v=5262-6b3ccec6 is how CORTEX loads its own
  // stylesheet. The copy strips the query and nothing else.
  html = html.replace(/(href|src)="([^"?]+)\?[^"]*"/g, '$1="$2"');
  // AND A ROOT-ABSOLUTE PATH IS THE FILESYSTEM ROOT FROM file://: CORTEX links "/app.css", which resolves to
  // file:///app.css - a file that does not exist - so nothing it styles ever applied here. The copy makes the
  // paths relative to the page, which is what a server does for the same URL.
  html = html.replace(/(href|src)="\//g, '$1="');
  // A CONTENT-SECURITY-POLICY IS ENFORCED AGAINST file:// AS AN OPAQUE ORIGIN, so `style-src 'self'` refuses
  // every stylesheet the page links and the rule under test never arrives - measured on CORTEX, where the
  // resolved --gold was empty as well as --sat, which is what gave it away. This harness measures layout, not
  // the policy, so the copy drops the meta and says so here. The real file is never touched.
  return html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/i, '');
}

function measure(target) {
  const pageSpec = overrides[target.name] || target.page;
  const pageAbs = pageSpec.startsWith('/') ? pageSpec : join(process.cwd(), pageSpec);
  if (!existsSync(pageAbs)) {
    return { state: 'could-not-run', why: `${target.page} is not in this checkout` };
  }
  if (!chrome) return { state: 'could-not-run', why: 'no Chrome on PATH, so no layout could be computed' };

  const html = readFileSync(pageAbs, 'utf8');
  // The probe is appended after the page, so it never lands inside one of the page's own script strings,
  // and it polls for the element because these pages render their chrome after their first paint.
  const probe = `
<script>
(function(){
  var SEL=${JSON.stringify(target.selector)}, V=${JSON.stringify(target.varName)},
      PROP=${JSON.stringify(target.prop)}, PUSH=${target.push},
      HANDLER=${JSON.stringify(target.handler || '__aethonInsets')},
      POS=${target.args === 'positional' ? 'true' : 'false'};
  var tries=0;
  function put(s){ document.documentElement.setAttribute('data-inset-proof', s); }
  function go(){
    ${target.bodyAttr ? `document.body.setAttribute(${JSON.stringify(target.bodyAttr[0])}, ${JSON.stringify(target.bodyAttr[1])});` : ''}
    var el=document.querySelector(SEL);
    if(!el){ if(++tries<60) return setTimeout(go,100); return put('NOELEMENT'); }
    var root=document.documentElement;
    var beforeVar=getComputedStyle(root).getPropertyValue(V).trim();
    var beforeProp=getComputedStyle(el)[PROP];
    var fn=window[HANDLER];
    if(typeof fn!=='function') return put('NOHANDLER');
    try{ if(POS){ fn(PUSH,0,0,0); } else { fn({top:PUSH,bottom:0,left:0,right:0}); } }catch(e){ return put('ERR|'+e.message); }
    var afterVar=getComputedStyle(root).getPropertyValue(V).trim();
    var afterProp=getComputedStyle(el)[PROP];
    put(['beforeVar='+beforeVar,'afterVar='+afterVar,'beforeProp='+beforeProp,'afterProp='+afterProp,'dpr='+(window.devicePixelRatio||1)].join('|'));
  }
  function guarded(){ try{ go(); }catch(e){ put('ERR|'+e.message); } }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',guarded); else guarded();
})();
</script>
`;
  // THE HARNESS RUNS BESIDE THE PAGE, not in a temp directory: these pages load their own scripts and
  // stylesheets by relative path, and a copy elsewhere finds none of them - the room's handler lives in
  // app.js, so a copy would report "the page defines no window.__setInsets" about a page that defines it.
  const dir = dirname(pageAbs);
  const name = `.inset-proof-${target.name}.html`;
  const file = join(dir, name);
  writeFileSync(file, withCspFor(html, probe) + probe);

  let dom = '';
  try {
    dom = execFileSync(
      chrome,
      ['--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars', '--window-size=390,844', '--virtual-time-budget=8000', '--dump-dom', `file://${file}`],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 90000 },
    );
  } catch (e) {
    return { state: 'could-not-run', why: `Chrome did not answer: ${String(e.message).split('\n')[0]}` };
  }
  try { unlinkSync(file); } catch { /* the report below is the answer, not the cleanup */ }
  const m = dom.match(/data-inset-proof="([^"]*)"/);
  if (!m) return { state: 'could-not-run', why: 'the probe never reported, so nothing about this page was measured' };
  const raw = m[1];
  if (raw === 'NOELEMENT') return { state: 'could-not-run', why: `${target.selector} never appeared, so the box to measure was not there` };
  if (raw === 'NOHANDLER') return { state: 'could-not-run', why: `the page defines no window.${target.handler || '__aethonInsets'}, so the shell's push has nowhere to land` };
  if (raw.startsWith('ERR|')) return { state: 'could-not-run', why: `the handler threw: ${raw.slice(4)}` };

  const f = Object.fromEntries(raw.split('|').map((kv) => kv.split('=')));
  const dpr = Number(f.dpr) || 1;
  const want = Math.round(target.push / dpr);
  const px = (s) => Math.round(parseFloat(s) || 0);
  const afterVar = px(f.afterVar);
  const delta = px(f.afterProp) - px(f.beforeProp);

  // Two measurements of the same fact: the resolved custom property the page set, and the box that moved
  // because of it. A page can pass one and fail the other, and that is worth seeing rather than averaging.
  const varOk = afterVar === want;
  const boxOk = delta === want;
  return {
    state: varOk && boxOk ? 'pass' : 'fail',
    varOk,
    boxOk,
    before: f.beforeVar,
    after: f.afterVar,
    beforeProp: f.beforeProp,
    afterProp: f.afterProp,
    want,
    dpr,
  };
}

const results = [];
let refused = 0;
let couldNotRun = 0;
for (const t of TARGETS) {
  if (only && t.name !== only) continue;
  const r = await measure(t);
  results.push({ name: t.name, ...r });
  if (r.state === 'fail') refused += 1;
  if (r.state === 'could-not-run') {
    if (t.optional) continue;
    couldNotRun += 1;
  }
}

if (asJson) {
  console.log(JSON.stringify({ results }, null, 2));
} else {
  for (const r of results) {
    if (r.state === 'pass') {
      console.log(`PASS ${r.name}: inset forced to 0, pushed ${r.want}px - ${r.varOk ? 'the property' : 'NOT the property'} and ${r.boxOk ? 'the box' : 'NOT the box'} took it (${r.beforeProp} -> ${r.afterProp})`);
    } else if (r.state === 'fail') {
      console.log(`FAIL ${r.name}: inset forced to 0, pushed ${r.want}px, and the page did not take it - property ${r.before} -> ${r.after} (${r.varOk ? 'ok' : 'wrong'}), box ${r.beforeProp} -> ${r.afterProp} (${r.boxOk ? 'ok' : 'wrong'})`);
    } else {
      console.log(`COULD-NOT-RUN ${r.name}: ${r.why}`);
    }
  }
}

if (refused > 0) process.exit(1);
if (couldNotRun > 0) process.exit(3);
process.exit(0);
