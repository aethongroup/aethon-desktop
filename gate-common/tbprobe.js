// Probe: the custom AETHON title bar must be mounted in the installed app.
// usage: node tbprobe.js <cdp-port> <barId> <button1,button2,...>
// A button counts as present when it is found by id or by class: the AETHON bar has marked its dots
// both ways over time, and the check is that the dot is there, not which attribute carries it.
const http = require('http'), WebSocket = require('ws');
const get = u => new Promise((r, j) => http.get(u, s => { let d = ''; s.on('data', c => d += c); s.on('end', () => r(d)); }).on('error', j));
(async () => {
  const port = process.argv[2], bar = process.argv[3], btns = (process.argv[4] || '').split(',').filter(Boolean);
  let tgt = null;
  for (let i = 0; i < 30; i++) { try { const l = JSON.parse(await get('http://127.0.0.1:' + port + '/json')); tgt = l.find(x => x.type === 'page'); if (tgt) break; } catch (e) {} await new Promise(r => setTimeout(r, 1000)); }
  if (!tgt) { console.log('FAIL: no page target'); process.exit(1); }
  const ws = new WebSocket(tgt.webSocketDebuggerUrl, { maxPayload: 64 * 1024 * 1024 });
  await new Promise((r, j) => { ws.on('open', r); ws.on('error', j); });
  const expr = `(function(){var b=document.getElementById(${JSON.stringify(bar)});if(!b)return 'bar-missing';var cs=getComputedStyle(b);if(cs.position!=='fixed')return 'bar-not-fixed:'+cs.position;var miss=${JSON.stringify(btns)}.filter(function(i){return !document.getElementById(i)&&!document.querySelector('.'+i)});if(miss.length)return 'buttons-missing:'+miss.join(',');var r=b.getBoundingClientRect();if(r.height<20||r.width<200)return 'bar-size:'+r.width+'x'+r.height;return 'ok';})()`;
  const v = await new Promise((res) => {
    ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true } }));
    ws.on('message', m => { const o = JSON.parse(m); if (o.id === 1) res(o.result && o.result.result && o.result.result.value); });
  });
  console.log('titlebar probe:', v);
  process.exit(v === 'ok' ? 0 : 1);
})().catch(e => { console.log('FAIL:', String(e)); process.exit(1); });
