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
  const ok = res.ok && body.length > 20;
  if (!ok) bad++;
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + p + '  ' + res.status + '  ' + body.length + ' bytes');
}
const info = await (await fetch(BASE + '/api/info')).json();
console.log('version from inside the APK: ' + info.version + '  platform: ' + info.platform);
s.kill();
process.exit(bad ? 1 : 0);
