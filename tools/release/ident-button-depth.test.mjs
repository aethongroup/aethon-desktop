/* Every IDENT button carries depth: a raised surface, layered shadow and a pressed state that reads as
 * pressed - in light and dark, in the program's own colours.
 *
 * The measurement is behavioural, not a stylesheet read: the page the tree serves is opened in a browser,
 * the theme is set the way the product sets it, a real pointer is held down on the control, and the
 * computed shadow and the rendered position are read before and after.
 *
 * Usage:
 *   node tools/release/ident-button-depth.test.mjs
 *   node tools/release/ident-button-depth.test.mjs --plant-failure   serve the page with the depth block
 *                                                                   removed; every depth case must fail
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chrome, connect, serve, measure, report } from './lift-press.mjs';

const ROOT = path.resolve('ident-web');
const PLANT = process.argv.includes('--plant-failure');
const PAGE = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const BLOCK = /\/\* ---- DEPTH-BEGIN[\s\S]*?---- DEPTH-END ---- \*\//;

if (!BLOCK.test(PAGE)) {
  console.log('COULD-NOT-MEASURE: ident-web/index.html carries no DEPTH block, so there is nothing to measure');
  process.exit(3);
}

/* a computed box-shadow string -> its layers, each with its blur and whether it is inset */
const layers = (shadow) => {
  if (!shadow || shadow === 'none') return [];
  const out = [];
  let depth = 0, cur = '';
  for (const ch of shadow) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) { out.push(cur); cur = ''; continue; }
    cur += ch;
  }
  if (cur.trim()) out.push(cur);
  return out.map((s) => {
    const nums = (s.match(/-?\d*\.?\d+px/g) || []).map(parseFloat);
    return { inset: /inset/.test(s), blur: nums.length >= 3 ? nums[2] : 0 };
  });
};
const maxBlur = (ls) => (ls.length ? Math.max(...ls.map((l) => l.blur)) : 0);

/* The signed-out controls only render when the page can read an auth status, so the tree's own page is
   staged beside a stub answer for that one route. Nothing else about the page changes. */
const STAGE = fs.mkdtempSync(path.join(os.tmpdir(), 'ident-depth-'));
fs.cpSync(ROOT, STAGE, { recursive: true });
fs.mkdirSync(path.join(STAGE, 'api'), { recursive: true });
fs.writeFileSync(path.join(STAGE, 'api', 'auth-status'),
  JSON.stringify({ usersEnabled: true, apiKeyRequired: true, authed: false, signupEnabled: true }));

const b = await chrome();
const { ws, send } = await connect(b.wsUrl);
const server = await serve(STAGE, (rel, text) =>
  PLANT && rel === '/index.html' ? text.replace(BLOCK, '/* depth removed by --plant-failure */') : undefined);
const url = 'http://127.0.0.1:' + server.address().port + '/';

const cases = [];
const push = (name, ok, detail) => cases.push({ name, ok, detail });

/* a page-level read in the page's own context: every visible button, and one mounted disabled action */
const inPage = async (width, theme, code) => {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const s = (m, p) => send(m, p, sessionId);
  const js = async (c) => (await s('Runtime.evaluate', { expression: c, awaitPromise: true, returnByValue: true })).result.value;
  try {
    await s('Page.enable');
    await s('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1, mobile: width < 500 });
    await s('Page.navigate', { url });
    await new Promise((r) => setTimeout(r, 2800));
    await js(`(()=>{try{localStorage.setItem('sx-theme','${theme}')}catch(e){};document.documentElement.setAttribute('data-theme','${theme}');return 1})()`);
    await new Promise((r) => setTimeout(r, 400));
    return await js(code);
  } finally {
    await send('Target.closeTarget', { targetId }).catch(() => {});
  }
};

try {
  for (const [width, where] of [[390, 'phone'], [1150, 'computer']]) {
    for (const theme of ['dark', 'light']) {
      const tag = `${where} ${theme}`;

      const filled = await measure(send, { url, width, selector: 'button.sx-lift', theme, themeAttr: 'data-theme' });
      const fRest = layers(filled.rest.shadow), fPress = layers(filled.pressed.shadow);
      push(`${tag}: filled action is raised on three layers`,
        fRest.length >= 3 && fRest.some((l) => l.inset) && maxBlur(fRest) >= 10,
        `layers=${fRest.length} inset=${fRest.some((l) => l.inset)} maxBlur=${maxBlur(fRest)} shadow=${filled.rest.shadow}`);
      push(`${tag}: filled action presses`,
        filled.travel >= 2 && fPress.length >= 1 && fPress.every((l) => l.inset || l.blur <= 2) && maxBlur(fPress) < maxBlur(fRest),
        `travel=${filled.travel} pressedLayers=${fPress.length} pressedMaxBlur=${maxBlur(fPress)}`);

      const ghost = await measure(send, { url, width, selector: 'button.g', theme, themeAttr: 'data-theme' });
      const gRest = layers(ghost.rest.shadow), gPress = layers(ghost.pressed.shadow);
      push(`${tag}: ghost action is raised on three layers`,
        gRest.length >= 3 && gRest.some((l) => l.inset) && maxBlur(gRest) >= 10,
        `layers=${gRest.length} inset=${gRest.some((l) => l.inset)} maxBlur=${maxBlur(gRest)} shadow=${ghost.rest.shadow}`);
      push(`${tag}: ghost action presses`,
        ghost.travel >= 1 && gPress.length >= 1 && gPress.every((l) => l.inset) && maxBlur(gPress) < maxBlur(gRest),
        `travel=${ghost.travel} pressedLayers=${gPress.length} shadow=${ghost.pressed.shadow}`);

      const on = await measure(send, { url, width, selector: '.tabs button.on', theme, themeAttr: 'data-theme' });
      const onRest = layers(on.rest.shadow);
      push(`${tag}: selected tab is raised on three layers`,
        onRest.length >= 3 && onRest.some((l) => !l.inset && l.blur >= 10) && on.travel >= 1,
        `layers=${onRest.length} maxBlur=${maxBlur(onRest)} travel=${on.travel} shadow=${on.rest.shadow}`);

      const off = await measure(send, { url, width, selector: '.tabs button.off', theme, themeAttr: 'data-theme' });
      const offRest = layers(off.rest.shadow);
      push(`${tag}: unselected tab is raised and presses`,
        offRest.length >= 3 && offRest.some((l) => l.inset) && off.travel >= 1 && maxBlur(layers(off.pressed.shadow)) < maxBlur(offRest),
        `layers=${offRest.length} travel=${off.travel} shadow=${off.rest.shadow}`);

      /* every button on the page, not only the four sampled above */
      const all = await inPage(width, theme, `(()=>{const out=[];
        for(const e of document.querySelectorAll('button')){
          const r=e.getBoundingClientRect();
          if(r.width<4||r.height<4) continue;
          out.push({label:(e.id||e.textContent||e.className||'button').trim().slice(0,22),shadow:getComputedStyle(e).boxShadow});
        } return out})()`);
      const shallow = all.filter((x) => layers(x.shadow).length < 3);
      push(`${tag}: all ${all.length} visible buttons carry depth`,
        all.length > 0 && shallow.length === 0,
        `shallow: ${shallow.map((x) => x.label + ' -> ' + x.shadow).join(' | ')}`);
    }
  }

  /* a disabled action is flat on purpose: depth that invites a press would be a lie */
  const flat = await inPage(390, 'dark', `(()=>{const e=document.createElement('button');
    e.className='g';e.disabled=true;e.textContent='disabled';document.querySelector('header').appendChild(e);
    return getComputedStyle(e).boxShadow})()`).catch((e) => 'ERROR ' + String(e.message));
  push('disabled action stays flat', flat === 'none', `shadow=${flat}`);
} finally {
  ws.close();
  b.child.kill('SIGTERM');
  server.close();
  fs.rmSync(STAGE, { recursive: true, force: true });
}

const code = report(PLANT ? 'ident button depth (planted failure)' : 'ident button depth', cases);
/* Under --plant-failure the depth cases must fail. Any pass means the measurement does not depend on the rule. */
if (PLANT) {
  /* The disabled case is not a depth claim - with no depth rule a disabled action is trivially flat - so
     it is not part of what the planted page must break. */
  const passed = cases.filter((c) => c.ok && !c.name.startsWith('disabled'));
  console.log(passed.length
    ? `PLANTED FAILURE NOT DETECTED: ${passed.length} of ${cases.length} cases still pass with the depth block removed`
    : 'planted failure detected: every depth case fails with the depth block removed (the disabled case is not a depth claim and is excluded from this verdict)');
  process.exit(passed.length ? 1 : 0);
}
process.exit(code);
