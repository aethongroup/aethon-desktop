/* THE HARNESS'S SERVER, with the one ability it was missing: serve a CHOSEN file with a CHOSEN body and a
   CHOSEN delay. Until 2026-12-23 the only way to make the course slow or empty was to throttle the whole
   connection, which made app.js slow too - measured: a throttled reload showed an empty document, zero
   blocks, nothing to measure. A state that can only be reached by making the instrument lie cannot be
   proved. This server delays or replaces exactly one path and leaves every other byte alone.
   env: HROOT, HPORT, HSTUB_PATH, HSTUB_BODY_FILE, HSTUB_DELAY_MS */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
const root = process.env.HROOT || '/tmp/verapp';
const port = Number(process.env.HPORT);
const stubPath = process.env.HSTUB_PATH || '';
const stubBody = process.env.HSTUB_BODY_FILE || '';
const stubDelay = Number(process.env.HSTUB_DELAY_MS || 0);
const T = { '.html':'text/html; charset=utf-8', '.js':'application/javascript; charset=utf-8', '.css':'text/css; charset=utf-8',
  '.json':'application/json; charset=utf-8', '.webmanifest':'application/manifest+json', '.svg':'image/svg+xml', '.png':'image/png',
  '.woff2':'font/woff2', '.woff':'font/woff', '.ttf':'font/ttf', '.apk':'application/vnd.android.package-archive' };
const server = createServer(async (req, res) => {
  let p = '/index.html';
  try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname) || '/index.html'; } catch {}
  if (p === '/') p = '/index.html';
  const send = (body) => { res.writeHead(200, { 'content-type': T[extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' }); res.end(body); };
  try {
    if (stubPath && p === stubPath) {
      const body = stubBody ? await readFile(stubBody) : await readFile(join(root, p));
      if (stubDelay) await new Promise((r) => setTimeout(r, stubDelay));
      return send(body);
    }
    send(await readFile(join(root, normalize(p).replace(/^(\.\.[/\\])+/, ''))));
  } catch { res.writeHead(404, { 'content-type': 'text/plain' }); res.end('not found'); }
});
server.listen(port, '127.0.0.1', () => console.log(`serve: ${root} on ${port}${stubPath ? ` | stub ${stubPath} ${stubBody || '(real body)'} delayed ${stubDelay}ms` : ''}`));
