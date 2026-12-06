// Seed a saved preference into a packaged app's storage, then quit it, so the next launch is a
// cold open with that preference already saved.
//   node flash-seed.mjs <exe> <key> <jsExpressionUsingCur>
// Example: node flash-seed.mjs LUCID.exe lucid.v1 "JSON.stringify(Object.assign(JSON.parse(cur||'{}'),{theme:'light'}))"
import { spawn } from 'node:child_process';

const [, , exe, key, expr] = process.argv;
const PORT = 9225;
const sleep = ms => new Promise(r => setTimeout(r, ms));

const proc = spawn(exe, [`--remote-debugging-port=${PORT}`, '--no-sandbox'], { stdio: 'ignore' });

let target = null;
for (let i = 0; i < 200; i++) {
  try {
    const j = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
    target = j.find(t => t.type === 'page' && t.webSocketDebuggerUrl);
    if (target) break;
  } catch (e) { /* not up yet */ }
  await sleep(150);
}
if (!target) { console.log('FAIL: the app never offered a DevTools target to seed through'); proc.kill(); process.exit(1) }

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', () => rej(new Error('websocket failed'))) });
let id = 0;
const pending = new Map();
ws.addEventListener('message', ev => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result) }
});
const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })) });
const evalJs = async expression => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error('page script threw: ' + JSON.stringify((r.exceptionDetails.exception || {}).description || r.exceptionDetails));
  return r.result.value;
};

await send('Runtime.enable');
await sleep(3000);
const before = await evalJs(`localStorage.getItem(${JSON.stringify(key)})`);
const script = `(function(){var cur=localStorage.getItem(${JSON.stringify(key)});
 var next=(${expr});
 localStorage.setItem(${JSON.stringify(key)},next);
 return localStorage.getItem(${JSON.stringify(key)})})()`;
const after = await evalJs(script);
console.log('SEED key=' + key + ' before=' + JSON.stringify(before) + ' after=' + JSON.stringify(after));
console.log('SEEDED ' + (after !== null && after !== undefined ? 'yes' : 'no'));
ws.close();
await new Promise(res => { proc.on('exit', res); try { proc.kill() } catch (e) {} setTimeout(res, 8000) });
await sleep(2500);
process.exit(after !== null && after !== undefined ? 0 : 1);
