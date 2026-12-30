#!/usr/bin/env node
/* THE PAGE SERVER EVERY SHARED-SHELL PRODUCT CAN USE, INSTEAD OF ONE CLONE EACH.
 *
 * The shell already knows how to run a product's engine: main.js requires the entry, waits for the server object
 * it exports to report a port, and loads the page from that origin (tools/desktop/shell/main.js:1031-1060). FERRY
 * is the one product that uses it today, with ferry/engine/node/ferry-server.js, which serves the page AND moves
 * files. A product that only needs its page served over a loopback origin had no shared file to pass, so the next
 * five would each have grown their own copy of the first forty lines of FERRY's.
 *
 * THIS FILE IS ONLY THE PAGE. Parameterised by the directory it serves, so the same file is every caller's:
 *
 *   PAGE_DIR=/path/to/resources/page  node tools/desktop/page-server.js      (standalone, for a test)
 *   engine: { dir: 'engine', entry: 'page-server.js' }                        (from the shell, which requires it)
 *
 * WHAT IT REFUSES, because a server that starts and serves nothing is the empty-download shape:
 *   - a page directory that is missing, or has no index.html: it throws at load, so the shell's startEngine logs
 *     "threw on load" and the window is never pointed at an origin that answers a blank page;
 *   - a path that escapes the page directory: 403, never a file from elsewhere on the machine.
 *
 * Zero dependencies, standard library only: the package ships this file, not a node_modules tree.
 */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webp': 'image/webp', '.avif': 'image/avif',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf',
  '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.wav': 'audio/wav', '.ogg': 'audio/ogg',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm', '.pdf': 'application/pdf', '.map': 'application/json; charset=utf-8'
};

/* THE DIRECTORY IS DECIDED HERE, ONCE. From the shell the file sits in resources/engine beside resources/page; run
   standalone it takes PAGE_DIR. A caller that names a directory that is not a page fails here rather than in a
   window nobody can read. */
function resolvePage(explicit) {
  const dir = path.resolve(explicit || process.env.PAGE_DIR || path.join(__dirname, '..', 'page'));
  let st = null;
  try { st = fs.statSync(dir); } catch (e) { st = null; }
  if (!st || !st.isDirectory()) {
    throw new Error('the page directory ' + dir + ' is not there, so there is no page to serve and this server refuses to start');
  }
  const index = path.join(dir, 'index.html');
  if (!fs.existsSync(index) || fs.statSync(index).size === 0) {
    throw new Error('the page directory ' + dir + ' carries no index.html, so this server would answer a blank shell and it refuses to start');
  }
  return dir;
}

function createServer(pageDir) {
  const root = resolvePage(pageDir);
  return http.createServer((req, res) => {
    let rel = '/';
    try { rel = decodeURIComponent(String(req.url || '/').split('?')[0].split('#')[0]); } catch (e) { rel = '/'; }
    if (rel.endsWith('/')) rel += 'index.html';
    const target = path.resolve(root, '.' + rel);
    /* A PATH THAT ESCAPES THE PAGE IS NOT A PAGE. Compared with the separator so a sibling directory whose name
       starts with the same letters ("page-old" against "page") is not mistaken for an escape. */
    if (target !== root && !target.startsWith(root + path.sep)) {
      res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('forbidden\n');
      return;
    }
    fs.stat(target, (err, st) => {
      if (err || !st.isFile()) {
        res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
        res.end('not found\n');
        return;
      }
      const type = TYPES[path.extname(target).toLowerCase()] || 'application/octet-stream';
      res.writeHead(200, { 'content-type': type, 'content-length': st.size, 'cache-control': 'no-store' });
      fs.createReadStream(target).pipe(res);
    });
  });
}

function listen(pageDir, port) {
  const server = createServer(pageDir);
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(Number(port == null ? (process.env.PORT || 0) : port), '127.0.0.1', () => resolve(server));
  });
}

/* THE PORT IS THE ORIGIN, AND THE ORIGIN IS WHERE A PERSON'S SIGN-IN LIVES.
 *
 * localStorage is keyed by origin, so a server that binds a fresh ephemeral port on every launch hands the page a new
 * empty store every time: the student signs in, closes the app, opens it again and is back at the door. That is not a
 * hypothetical - it is the complaint this product spent 2026-12-30 fixing on Android, and an ephemeral port here would
 * put it back on the desktop and look like a new bug.
 *
 * So a named port (process.env.PORT, which the shell sets from the product's own config) is listened on exactly, and
 * when it cannot be had the server says so and does not serve. A different port is not a fallback; it is a new empty
 * account. The only retry is for the same number, because the previous instance of the app may still be closing.
 *
 * With no port named at all the server still runs, on an ephemeral port, and says what that costs - a standalone run
 * (a test, a one-off) has no store to lose.
 */
const PORT_RETRIES = 10;
const PORT_RETRY_MS = 500;

function bindNamed(root, port, attemptsLeft) {
  const srv = createServer(root);
  srv.once('error', (e) => {
    if (e && e.code === 'EADDRINUSE' && attemptsLeft > 0) {
      setTimeout(() => bindNamed(root, port, attemptsLeft - 1), PORT_RETRY_MS);
      return;
    }
    if (e && e.code === 'EADDRINUSE') {
      console.error('page-server: port ' + port + ' is taken on this machine, and this server will not move to another one: ' +
        'the page\'s storage belongs to the origin, so a different port is not a fallback, it is a new empty account. ' +
        'Something else is holding ' + port + ' - close it and start this app again.');
    } else {
      console.error('page-server: could not listen on 127.0.0.1:' + port + ' - ' + (e && e.message));
    }
    if (require.main === module) process.exit(1);
  });
  srv.listen(port, '127.0.0.1', () => {
    const a = srv.address();
    console.log('page-server: serving ' + root + ' on http://127.0.0.1:' + a.port);
  });
  return srv;
}

/* LOADING THIS FILE STARTS IT, because that is the contract the shell's startEngine reads: require the entry, then
   poll the exported server's address(). PAGE_SERVER_AUTOSTART=0 lets a test require the module without listening. */
let server = null;
if (process.env.PAGE_SERVER_AUTOSTART !== '0') {
  try {
    const root = resolvePage();
    const named = process.env.PORT ? Number(process.env.PORT) : 0;
    if (!named) {
      console.log('page-server: no port was named, so this origin is new on every launch and anything the page stored ' +
        'under the last one is not reachable - a product that wants its storage to survive names a port');
    }
    server = bindNamed(root, named, named ? PORT_RETRIES : 0);
  } catch (e) {
    console.error('page-server: ' + e.message);
    if (require.main === module) process.exit(1);
    throw e;
  }
}

module.exports = { server, createServer, listen, resolvePage };
