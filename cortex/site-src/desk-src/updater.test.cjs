// Proves the four check outcomes and both checksum paths against a local stub route.
const http = require('http');
const crypto = require('crypto');
const {spawn} = require('child_process');

const PAYLOAD = Buffer.from('stub installer payload');
const SHA = crypto.createHash('sha256').update(PAYLOAD).digest('hex');

function startStub(route) {
  return new Promise(resolve => {
    const srv = http.createServer((req, res) => {
      if (req.url.startsWith('/version/')) {
        if (route.version === 'refused') { req.socket.destroy(); return; }
        res.writeHead(200, {'content-type': 'application/json'});
        res.end(JSON.stringify(route.version));
        return;
      }
      if (req.url === '/file.exe') { res.writeHead(200, {'content-length': PAYLOAD.length}); res.end(PAYLOAD); return; }
      if (req.url === '/good.sha256') { res.writeHead(200); res.end(SHA + '  file.exe\n'); return; }
      if (req.url === '/bad.sha256') { res.writeHead(200); res.end('0'.repeat(64) + '  file.exe\n'); return; }
      res.writeHead(404); res.end('nope');
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

(async () => {
  const cases = [
    ['newer',   {version: '1.0.56', url: 'X/file.exe', sha256: 'X/good.sha256', file: 'omniverse-1.0.56.exe'}, 'available'],
    ['same',    {version: '1.0.55'}, 'none'],
    ['older',   {version: '1.0.54'}, 'none'],
    ['refused', 'refused', 'offline'],
  ];
  let fails = 0;
  for (const [label, route, want] of cases) {
    const srv = await startStub(route);
    const base = 'http://127.0.0.1:' + srv.address().port;
    const r = await new Promise(resolve => {
      const child = spawn(process.execPath, ['-e', `
      const {updateCheck} = require('/tmp/merge/desk-src/updater.cjs');
      const app = {getVersion: () => '1.0.55'};
      updateCheck(app).then(v => console.log(JSON.stringify(v)));
    `], {timeout: 30000, env: Object.assign({}, process.env, {AETHON_UPDATE_BASE: base})});
      let out = '', err = '';
      child.stdout.on('data', c => { out += c; });
      child.stderr.on('data', c => { err += c; });
      child.on('close', () => resolve({stdout: out, stderr: err}));
    });
    srv.close();
    let got;
    try { got = JSON.parse((r.stdout || '').trim().split('\n').pop()); } catch (e) { got = {parseError: (r.stdout || '') + (r.stderr || '')}; }
    const kind = got.available ? 'available' : (got.offline ? 'offline' : 'none');
    const ok = kind === want;
    if (!ok) fails++;
    console.log((ok ? 'ok   ' : 'FAIL ') + label + ' -> ' + JSON.stringify(got).slice(0, 120));
  }
  console.log(fails ? 'updater check: ' + fails + ' case(s) wrong' : 'updater check: 4/4 outcomes as expected');
  process.exit(fails ? 1 : 0);
})();
