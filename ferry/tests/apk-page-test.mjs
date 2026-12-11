// Serves the page that is inside the built APK, with the same Java engine the APK ships, and
// checks the four things the WebView asks for first. This is as close to the app as a host
// without a device can get.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
const PORT = 8797, BASE = 'http://127.0.0.1:' + PORT;
const APK = process.argv[2];
const dir = '/tmp/apk3';
const s = spawn('java', ['-cp', '/tmp/jout2', 'app.ferry.EngineMain', '--port', String(PORT), '--data', '/tmp/apkdata', '--page', dir + '/assets/www'], { stdio: 'ignore' });
await new Promise(r => setTimeout(r, 1500));
const want = ['/', '/ferry.css', '/ferry.js', '/qr.js', '/i18n/index.json', '/api/info', '/privacy.html', '/terms.ar.html'];
let bad = 0;
for (const p of want) {
  const res = await fetch(BASE + p);
  const body = await res.text();
  // A page file served as an attachment is not a page: a WebView downloads it and never draws it,
  // which is exactly how the app sat on its splash. The body being correct was never enough.
  const attach = res.headers.get('content-disposition');
  const ok = res.ok && body.length > 20 && !attach;
  if (!ok) bad++;
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + p + '  ' + res.status + '  ' + body.length + ' bytes'
    + (attach ? '  SERVED AS ATTACHMENT: ' + attach : ''));
}
// and the other direction: a file taken off the device still has to arrive as a download
const init = await (await fetch(BASE + '/api/upload/init', { method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ name: 'gate-headers.txt', rel: '', size: 5, lastModified: 1 }) })).json();
await fetch(BASE + '/api/upload/' + init.id + '?offset=0', { method: 'PUT', body: 'hello' });
await fetch(BASE + '/api/upload/' + init.id + '/done', { method: 'POST' });
const dl = await fetch(BASE + '/api/inbox/gate-headers.txt');
const dlAttach = dl.headers.get('content-disposition') || '';
const dlOk = dl.ok && /^attachment/.test(dlAttach);
if (!dlOk) bad++;
console.log((dlOk ? 'PASS' : 'FAIL') + '  /api/share/gate-headers.txt is a download  ' + dl.status + '  ' + dlAttach);
const info = await (await fetch(BASE + '/api/info')).json();
console.log('version from inside the APK: ' + info.version + '  platform: ' + info.platform);
s.kill();
process.exit(bad ? 1 : 0);
