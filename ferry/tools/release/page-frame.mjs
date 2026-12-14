#!/usr/bin/env node
/* page-frame.mjs - photograph the app's page at the size and user agent of a real device.
 *
 * THE RULE, written here because this is where frames are made:
 *
 *   A frame is captured at the CSS size and the user agent of the device it claims to show, and if
 *   either cannot be set, the frame says so rather than being sent. A picture that flatters or
 *   slanders a screen costs more than no picture, because it gets judged as the thing.
 *
 * Two frames were sent on 2026-12-14 that broke it: the app's page photographed in a 720x1600 CSS
 * window and described as a phone, which invented two thirds of an empty screen that a phone does
 * not have (a phone is 360x800 CSS, about 728 of it usable, and the screen is 703 of 728); and the
 * company site photographed at 390 wide with a desktop user agent, which offered a Windows download
 * to a phone. Neither was a lie about the code. Both were a lie about the device.
 *
 * So this tool does three things a plain screenshot does not:
 *
 *   1. It sets the metrics, the user agent and the pointer from a named profile, never from
 *      whatever the browser happens to be.
 *   2. It reads back what the page itself sees (innerWidth, innerHeight, devicePixelRatio, the user
 *      agent) and REFUSES to write the frame if any of them disagrees with the profile. A frame that
 *      could not be taken at the device's size is not a frame of that device.
 *   3. It writes a sidecar .json next to the image with the profile, the device metrics override,
 *      the user agent, and what the page reported, so the frame carries its own provenance.
 *
 * usage:
 *   node ferry/tools/release/page-frame.mjs --profile phone --url http://127.0.0.1:8081/ \
 *        --out /tmp/frame.png [--wait 8000] [--debug-port 9222]
 *
 * profiles: phone (360x800 CSS, dpr 2, Pixel 7 UA, touch), tablet (800x1280, dpr 2, touch),
 *           desktop (1280x800 CSS, dpr 1, desktop Chrome UA, fine pointer)
 *
 * Requires a Chrome started with --remote-debugging-port (the caller owns that process).
 */
import { writeFileSync } from 'node:fs';

const PROFILES = {
  phone: {
    cssWidth: 360, cssHeight: 800, dpr: 2, touch: true,
    ua: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
    note: 'a phone in portrait, the size the app is judged at',
  },
  tablet: {
    cssWidth: 800, cssHeight: 1280, dpr: 2, touch: true,
    ua: 'Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    note: 'a tablet in portrait, the smallest window that has room for the region above the buttons',
  },
  desktop: {
    cssWidth: 1280, cssHeight: 800, dpr: 1, touch: false,
    ua: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    note: 'the desktop app window',
  },
};

function arg(name, dflt) {
  const i = process.argv.indexOf('--' + name);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : dflt;
}

const profileName = arg('profile', 'phone');
const profile = PROFILES[profileName];
if (!profile) {
  console.error('page-frame: no profile named ' + profileName + ' (have: ' + Object.keys(PROFILES).join(', ') + ')');
  process.exit(2);
}
const url = arg('url');
const out = arg('out');
if (!url || !out) {
  console.error('page-frame: --url and --out are required');
  process.exit(2);
}
const waitMs = Number(arg('wait', '8000'));
const port = arg('debug-port', '9222');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const target = list.find((t) => t.type === 'page');
if (!target) {
  console.error('page-frame: no page target on port ' + port + ' - start Chrome with --remote-debugging-port');
  process.exit(2);
}
const ws = new WebSocket(target.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
};
await new Promise((r) => (ws.onopen = r));
const send = (method, params = {}) =>
  new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  return r.result?.result?.value ?? null;
};

await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', {
  width: profile.cssWidth, height: profile.cssHeight,
  deviceScaleFactor: profile.dpr, mobile: profile.touch,
});
await send('Emulation.setUserAgentOverride', { userAgent: profile.ua });
if (profile.touch) {
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await send('Emulation.setEmulatedMedia', {
    features: [
      { name: 'hover', value: 'none' }, { name: 'pointer', value: 'coarse' },
      { name: 'any-hover', value: 'none' }, { name: 'any-pointer', value: 'coarse' },
    ],
  });
} else {
  await send('Emulation.setTouchEmulationEnabled', { enabled: false });
  await send('Emulation.setEmulatedMedia', {
    features: [
      { name: 'hover', value: 'hover' }, { name: 'pointer', value: 'fine' },
      { name: 'any-hover', value: 'hover' }, { name: 'any-pointer', value: 'fine' },
    ],
  });
}
await send('Page.navigate', { url });
await sleep(waitMs);

// What the page itself sees. If any of it disagrees with the profile, there is no frame.
const seen = JSON.parse(await evaluate(`JSON.stringify({
  vw: innerWidth, vh: innerHeight, dpr: devicePixelRatio, ua: navigator.userAgent,
  touch: (matchMedia('(pointer: coarse)').matches), docH: document.documentElement.scrollHeight
})`) || '{}');
const problems = [];
if (seen.vw !== profile.cssWidth) problems.push(`the page is ${seen.vw} CSS wide, the profile says ${profile.cssWidth}`);
if (seen.vh !== profile.cssHeight) problems.push(`the page is ${seen.vh} CSS tall, the profile says ${profile.cssHeight}`);
if (Math.round(seen.dpr) !== profile.dpr) problems.push(`devicePixelRatio is ${seen.dpr}, the profile says ${profile.dpr}`);
if (seen.ua !== profile.ua) problems.push('the user agent the page sees is not the profile\'s');
if (profile.touch && !seen.touch) problems.push('the page does not see a coarse pointer, and this profile is a touch device');
if (problems.length) {
  console.error('page-frame: NO FRAME. This cannot be photographed as a ' + profileName + ':');
  for (const p of problems) console.error('  - ' + p);
  console.error('  Say so in the message instead of sending the picture.');
  process.exit(1);
}

const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
writeFileSync(out, Buffer.from(shot.result.data, 'base64'));
const sidecar = out.replace(/\.png$/, '') + '.json';
writeFileSync(sidecar, JSON.stringify({
  profile: profileName, note: profile.note, url,
  requested: { cssWidth: profile.cssWidth, cssHeight: profile.cssHeight, dpr: profile.dpr, touch: profile.touch, ua: profile.ua },
  pageReported: seen,
  overflow: seen.docH > seen.vh,
  at: new Date().toISOString(),
}, null, 2) + '\n');
console.log(`frame: ${out} (${profileName}: ${profile.cssWidth}x${profile.cssHeight} CSS @${profile.dpr}, page reports ${seen.vw}x${seen.vh}, docH ${seen.docH}${seen.docH > seen.vh ? ' - THE PAGE OVERFLOWS THIS WINDOW' : ''})`);
console.log(`provenance: ${sidecar}`);
ws.close();
