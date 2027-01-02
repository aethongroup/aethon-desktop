/* Lift, measured in a browser: the shared harness the three per-product tests use.
 *
 * A stylesheet can be read and still not work. What Lift promises is behavioural - the button drops
 * three pixels under a held press and its shadow tightens - and that cannot be seen in a file. So each
 * test serves the product's own page, holds a real pointer down on the primary action, and reads the
 * computed style and the rendered pixels before and after.
 *
 * Every product test also has a planted failure: --plant-failure serves the same page with the Lift
 * rule removed and requires the measurements to fail. A test that passes against a page with no rule
 * in it is a test of nothing.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

export function chrome() {
  const bin = ['google-chrome', 'chromium', 'chromium-browser'].find((b) => {
    try { return spawn(b, ['--version'], { stdio: 'ignore' }).pid; } catch { return false; }
  });
  if (!bin) throw new Error('no chrome binary (google-chrome, chromium, chromium-browser)');
  const dir = fs.mkdtempSync('/tmp/lift-press-chrome-');
  const child = spawn(bin, ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
    '--hide-scrollbars', '--user-data-dir=' + dir, '--remote-debugging-port=0', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  return new Promise((resolve, reject) => {
    let buf = '';
    const timer = setTimeout(() => reject(new Error('chrome did not report a DevTools endpoint in 20s')), 20000);
    child.stderr.on('data', (d) => {
      buf += String(d);
      const m = /ws:\/\/[^\s]+/.exec(buf);
      if (m) { clearTimeout(timer); resolve({ child, wsUrl: m[0] }); }
    });
    child.on('exit', (c) => { clearTimeout(timer); reject(new Error('chrome exited before listening (code ' + c + ')')); });
  });
}

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.mp4': 'video/mp4', '.ico': 'image/x-icon' };

/* Serves a directory. `edit(relPath, text)` may rewrite a file on the way out - that is how the planted
 * failure removes the rule without touching the tree under test. */
export function serve(root, edit) {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const rel = url.pathname === '/' ? '/index.html' : url.pathname;
    const file = path.resolve(root, '.' + rel);
    if (!file.startsWith(path.resolve(root)) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404); return res.end('missing');
    }
    let body = fs.readFileSync(file);
    const type = TYPES[path.extname(file)] || 'application/octet-stream';
    if (edit && /\.(html|css)$/.test(file)) {
      const out = edit(rel, body.toString('utf8'));
      if (typeof out === 'string') body = Buffer.from(out, 'utf8');
    }
    res.writeHead(200, { 'content-type': type });
    res.end(body);
  });
  return new Promise((r) => server.listen(0, '127.0.0.1', () => r(server)));
}

export async function connect(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0;
  const hooks = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (hooks.has(m.id)) { hooks.get(m.id)(m); hooks.delete(m.id); } };
  const send = (method, params = {}, sessionId) => {
    const i = ++id;
    return new Promise((resolve, reject) => {
      hooks.set(i, (m) => (m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result)));
      ws.send(JSON.stringify({ id: i, method, params, sessionId }));
    });
  };
  return { ws, send };
}

/* The measurement itself: rest, then a held press, on one selector. */
export async function measure(send, { url, width = 390, height = 844, selector, theme = null, themeAttr = null, mount = null }) {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const s = (m, p) => send(m, p, sessionId);
  const js = async (code) => (await s('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true })).result.value;
  try {
    await s('Page.enable');
    await s('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    if (theme) await s('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: theme }] });
    await s('Page.addScriptToEvaluateOnNewDocument', { source: `try{localStorage.setItem('lift-test','1');${themeAttr ? `document.documentElement.setAttribute('${themeAttr}','${theme}');` : ''}}catch(e){}` });
    await s('Page.navigate', { url });
    await new Promise((r) => setTimeout(r, 2600));
    /* A control that only exists inside a live session can still be measured for what the stylesheet does
       to its classes: mount a real element with those classes in the page's own container and measure it.
       This is a contract measurement, and tests that use it say so. */
    if (mount) {
      await js(`(()=>{const host=document.querySelector(${JSON.stringify(mount.host)})||document.body;const e=document.createElement('button');e.id='lift-probe';e.className=${JSON.stringify(mount.className)};e.textContent='lift';e.style.cssText='position:relative;display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;visibility:visible;opacity:1';host.appendChild(e);return 1})()`);
    }
    /* THE CONTROL IS BROUGHT INTO THE VIEWPORT BEFORE IT IS MEASURED, AND THE POINT COMES FROM THE RECT AFTER
     * THE SCROLL. Measured 2027-01-02 (ident-button-depth.test.mjs, red since 77e7af90): the harness read the
     * rect, pressed its centre, and a control below the fold at 390x844 made document.elementFromPoint answer
     * null - which this file then reported as "the press point is covered by null". Nothing was covering it;
     * the point was outside the viewport, and a page cannot be measured at a coordinate it does not have.
     * scrollIntoView is instant by default, so the rect read below is the settled one. */
    /* TWO READS, ONE SCROLL. The first brings the control into the viewport, because a point outside it is a
     * point document.elementFromPoint answers null for. The second does NOT scroll: re-centring between the rest
     * and pressed reads moves the rect back by however far the first scroll went, and on a horizontally
     * scrollable strip (the tabs) that reads as travel=0 - a press that did move the control, measured as one
     * that did not. */
    const probeOf = (scroll) => `(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)return {missing:true};${scroll ? "e.scrollIntoView({block:'center',inline:'center'});" : ''}const r=e.getBoundingClientRect(),c=getComputedStyle(e);return {x:r.x,y:r.y,w:r.width,h:r.height,shadow:c.boxShadow,bg:c.backgroundImage,color:c.color,transform:c.transform,filter:c.filter}})()`;
    const probe = probeOf(true), probeSettled = probeOf(false);
    const rest = await js(probe);
    if (!rest || rest.missing || rest.w < 4) throw new Error('the control ' + selector + ' is not on the page, so nothing was measured');
    const x = rest.x + rest.w / 2, y = rest.y + rest.h / 2;
    /* Some products open behind a launch film. Wait for it to clear rather than removing it: a press
       through an overlay is a press the product never received. */
    const hitAt = () => js(`(()=>{const e=document.querySelector(${JSON.stringify(selector)}),t=document.elementFromPoint(${x},${y});return {isTarget:!!t&&(t===e||e.contains(t)),got:t?(t.id||t.className||t.tagName):null}})()`);
    let hit = await hitAt();
    for (let i = 0; i < 40 && !(hit && hit.isTarget); i++) {
      await new Promise((r) => setTimeout(r, 200));
      hit = await hitAt();
    }
    /* TWO DIFFERENT FACTS, SAID AS TWO. "covered by null" was this file reporting an empty viewport as an
     * overlay, which sends a reader looking for a dialog that is not there. */
    if (!hit || !hit.isTarget) {
      if (hit && hit.got) throw new Error('the press point is covered by ' + hit.got + ', so a press there would not reach the control');
      throw new Error('nothing is at the press point (' + Math.round(x) + ',' + Math.round(y) + ') inside the ' + width + 'x' + height + ' viewport even after ' + selector + ' was scrolled to the middle of it, so a press there would land on the page and not on the control');
    }
    await s('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await new Promise((r) => setTimeout(r, 120));
    await s('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await new Promise((r) => setTimeout(r, 170));
    const pressed = await js(probeSettled);
    const contrast = await js(`(()=>{const c=document.createElement('canvas').getContext('2d');c.canvas.width=c.canvas.height=1;
      const e=document.querySelector(${JSON.stringify(selector)}),o=getComputedStyle(e);
      const stops=(o.backgroundImage.match(/rgb\\([^()]+\\)/g)||[]).map(v=>v);
      if(stops.length<2)return null;
      const L=v=>{c.clearRect(0,0,1,1);c.fillStyle=v;c.fillRect(0,0,1,1);return [...c.getImageData(0,0,1,1).data].slice(0,3).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((n,x,i)=>n+x*[.2126,.7152,.0722][i],0)};
      const ink=L(o.color);
      return Math.min(...Array.from({length:17},(_,i)=>{const p=i===0?stops[0]:i===16?stops[1]:'color-mix(in oklab,'+stops[0]+' '+(100-i*6.25)+'%,'+stops[1]+')',bg=L(p);return (Math.max(ink,bg)+.05)/(Math.min(ink,bg)+.05)}))})()`);
    return { rest, pressed, travel: Math.round((pressed.y - rest.y) * 100) / 100, contrast: contrast && Math.round(contrast * 100) / 100 };
  } finally {
    await send('Target.closeTarget', { targetId }).catch(() => {});
  }
}

export function report(name, cases) {
  let bad = 0;
  for (const c of cases) {
    console.log((c.ok ? 'PASS ' : 'FAIL ') + c.name + (c.ok ? '' : '  -> ' + c.detail));
    if (!c.ok) bad++;
  }
  if (bad) { console.log(`${name}: ${bad} of ${cases.length} cases failed`); return 1; }
  console.log(`${name}: ${cases.length} cases pass`);
  return 0;
}
