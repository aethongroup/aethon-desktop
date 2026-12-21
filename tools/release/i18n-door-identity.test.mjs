#!/usr/bin/env node
/* The wrapper names what it runs. This proves it against a local server instead of against the real door.

 * WHY. The claim "every script run through i18n-run.sh sends both headers" is worth nothing if nobody has watched
 * it happen: the door is on the far side of a network, a header can be dropped by a preload that never installed,
 * and the failure looks exactly like a client that stayed anonymous. So a local server records the headers it
 * receives, and the assertions are the two that matter - both headers on every door call, and a run with no
 * product refusing before it sends anything.

 * It also checks the half that is easy to break while fixing the other half: a script that already names itself
 * keeps its own product, because the wrapper fills a gap and does not overrule a decision.

 * Run: node tools/release/i18n-door-identity.test.mjs
 * Exit 0 every case held; 1 a case broke; 3 the harness could not run.
 */
import http from 'node:http';
import { spawn } from 'node:child_process';

const seen = [];
const srv = http.createServer((req, res) => {
  seen.push({ ua: req.headers['user-agent'] || null, product: req.headers['x-aethon-product'] || null, url: req.url });
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end('{"results":[]}');
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const port = srv.address().port;

const run = (cmd) => new Promise((r) => {
  const p = spawn('bash', ['-lc', cmd], { cwd: process.cwd() });
  let out = '';
  p.stdout.on('data', (d) => { out += d; });
  p.stderr.on('data', (d) => { out += d; });
  p.on('exit', (c) => r({ code: c, out }));
});

const nodeCall = (product, extra = '') => run(
  `tools/release/i18n-run.sh --product ${product} node -e "fetch('http://127.0.0.1:${port}/translate', ` +
  `{method:'POST', headers:{'content-type':'application/json'${extra}}, body:'{}'}).then(()=>process.exit(0))"`);

const cases = [];
const check = (name, ok, detail) => { cases.push({ name, ok, detail }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' - ' + detail}`); };

let r = await nodeCall('prism');
check('node: a run with a product sends both headers', r.code === 0 && seen.length === 1 && !!seen[0].ua && seen[0].product === 'aethon-desktop/prism', JSON.stringify(seen[0] || r.out));

seen.length = 0;
r = await nodeCall('lucid', ", 'x-aethon-product':'aethon-desktop/lucid-custom'");
check('node: a header the script already set is left alone', seen.length === 1 && seen[0].product === 'aethon-desktop/lucid-custom', JSON.stringify(seen[0] || r.out));

seen.length = 0;
r = await run(`tools/release/i18n-run.sh --product lucid python3 -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:${port}/translate', data=b'{}')"`);
check('python: a run with a product sends both headers', r.code === 0 && seen.length === 1 && !!seen[0].ua && seen[0].product === 'aethon-desktop/lucid', JSON.stringify(seen[0] || r.out));

seen.length = 0;
r = await run('tools/release/i18n-run.sh node -e "1"');
check('a run with no product refuses with 3 before sending anything', r.code === 3 && seen.length === 0 && /COULD-NOT-RUN: no --product/.test(r.out), `exit ${r.code}, ${seen.length} request(s)`);

seen.length = 0;
r = await run(`node -e "fetch('http://127.0.0.1:${port}/translate', {method:'POST', body:'{}'}).then(()=>process.exit(0))"`);
/* Outside the wrapper a Node fetch sends Node's own default user agent, "node", and no product. That is what the
 * door saw as an unnamed client: not an empty request, a request that says only which runtime it is. */
check('a script run outside the wrapper carries no product, which is what the wrapper exists to prevent',
  seen.length === 1 && !seen[0].product, JSON.stringify(seen[0] || r.out));

srv.close();
const broke = cases.filter((c) => !c.ok);
console.log(broke.length
  ? `FAIL: ${broke.length} of ${cases.length} case(s) broke`
  : `PASS: ${cases.length} case(s) - both headers on every door call through the wrapper, a script's own product kept, no product refused with 3, and a run outside the wrapper shown unnamed`);
process.exit(broke.length ? 1 : 0);
