import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { connect, serve } from './lift-press.mjs';

const dir = mkdtempSync(join(tmpdir(), 'lucid-chat-tools-'));
const shots = process.env.LUCID_CHAT_TOOL_SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const server = await serve(new URL('../../lucid-web/', import.meta.url).pathname);
const child = spawn(process.env.CHROME_BIN || 'google-chrome', ['--headless=new', '--no-sandbox', '--disable-dev-shm-usage',
  '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--user-data-dir=' + dir,
  '--remote-debugging-port=0', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
let socket, browserSend;
const deadline = setTimeout(() => { child.kill(); server.close(); throw Error('Browser probe reached its deadline'); }, 44000);
try {
  const url = await new Promise((resolve, reject) => {
    let text = '';
    child.stderr.on('data', (b) => { text += b; const hit = text.match(/DevTools listening on (ws:\/\/\S+)/); if (hit) resolve(hit[1]); });
    child.on('error', reject); child.on('exit', (c) => reject(Error('Chrome exited: ' + c)));
  });
  const { ws, send } = await connect(url); socket = ws; browserSend = send;
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const cdp = (m, p) => send(m, p, sessionId);
  const ev = async (expression) => {
    const r = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const wait = async (expr, ms = 8000) => {
    const end = Date.now() + ms; let out;
    do {
      if ((out = await ev(expr))) return out;
      await new Promise((r) => setTimeout(r, 100));
    } while (Date.now() < end);
    throw Error('Did not observe: ' + expr + '; last reply: ' + await ev('document.querySelector(".msg.ai:last-child .md")?.textContent || ""'));
  };
  const shot = async (name) => {
    if (shots) writeFileSync(join(shots, name + '.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  };
  const node = 'document.querySelector(".msg.ai:last-child .md")';
  const reply = (text, ms) => wait(`${node}?.textContent.includes(${JSON.stringify(text)})`, ms);
  const ask = async (text) => {
    await ev('document.querySelector("#input").focus()');
    await cdp('Input.insertText', { text });
    assert.equal(await ev('document.querySelector("#input").value'), text);
    await ev('document.querySelector("#sendBtn").click()');
  };
  const close = () => ev('document.querySelector(".un-modal .un-x").click()');
  await cdp('Page.enable');
  await cdp('Security.setIgnoreCertificateErrors', { ignore: true }); // local test runtime trust store only
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  await cdp('Page.navigate', { url: 'http://127.0.0.1:' + server.address().port + '/' });
  await wait('window.LUCID_UNION?.chatTool && document.querySelector("#input:not([disabled])") && true');
  await wait(`document.documentElement.getAttribute("data-lucid-ready") === "1" && ![...document.body.children].some(el => Number(el.style.zIndex) > 1000000)`);
  await new Promise((r) => setTimeout(r, 2400));
  assert.equal(await ev('Boolean(document.querySelector("#unToolsBtn"))'), false);
  assert.equal(await ev('window.LUCID_UNION.chatTool("Do not render a 3D cube", () => { throw Error("should not fire"); })'), false);
  await ask('Show me a 3D cube');
  await reply('Rendered the cube in 3D', 17000);
  assert.ok(await ev('document.querySelector(".un-modal canvas").width > 150'));
  assert.equal(await ev('document.querySelector(".un-modal .un-tabs .on").textContent'), 'Cube');
  await shot('lucid-chat-3d-390'); await close();
  console.log('PASS: composer rendered the requested Three.js cube and returned its sentence');
  await ask('Preview HTML:\n```html\n<h1>Local geometry</h1><p>Visible sandbox text</p>\n```');
  await reply('The HTML preview is loaded');
  assert.equal(await ev('document.querySelector(".un-modal iframe").getAttribute("sandbox")'), '');
  assert.match(await ev('document.querySelector(".un-modal iframe").srcdoc'), /<h1>Local geometry<\/h1>/);
  await shot('lucid-chat-sandbox-390'); await close();
  console.log('PASS: composer showed the message and rendered the isolated HTML preview');
  await ask('Save code Area:\n```js\nconst area = (a, b) => a * b;\n```');
  await reply('Saved Area in this browser');
  await ask('Show saved code Area');
  await reply('Found Area in your saved code');
  assert.equal(await ev(`${node}.querySelector('pre code').textContent`), 'const area = (a, b) => a * b;');
  await ask('Save code area:\n```js\nconst area = 0;\n```');
  await reply('Nothing was overwritten');
  await ask('List saved code');
  await reply('Saved code (1): Area.');
  await ev('document.querySelector(".msg.ai:last-child").scrollIntoView({block:"center",behavior:"instant"})');
  await new Promise((r) => setTimeout(r, 250));
  await shot('lucid-chat-library-390');
  console.log('PASS: composer saved and retrieved exact code, refused a duplicate and answered the library list');
} finally {
  clearTimeout(deadline);
  if (child.exitCode === null && child.signalCode === null) {
    const end = once(child, 'exit');
    if (browserSend) void browserSend('Browser.close').catch(() => {}); else child.kill();
    const kill = setTimeout(() => child.kill(), 2000);
    await end; clearTimeout(kill);
  }
  if (socket) socket.close();
  server.close();
  await rm(dir, { recursive: true, force: true, maxRetries: 8 }).catch((e) => console.warn('Chrome temp cleanup:', e.code));
}
