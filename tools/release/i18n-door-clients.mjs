#!/usr/bin/env node
/* Which scripts in this tree reach the translate door, and which of them cannot say who they are.

 * WHY. The door books a call with no product as one anonymous client. On 2026-12-21 that was 6,497 neurons on the
 * most expensive model, and nobody could say which script spent it - the same class of spend the door's own
 * accounting called out when four unlabelled clients took 79% of a day. A bill that cannot name a client cannot
 * be argued with, only paid.
 *
 * WHAT IT MEASURES. For every code file under --dir that can reach the door, whether it sets a user agent and
 * whether it names a product, either as an x-aethon-product header or as a product field in the body it sends.
 * Presence is not proof the call carries it - a file can set a header in a dead branch - so tools/release/
 * i18n-run.sh is what makes a call named at run time, and this measures which files would still be anonymous
 * without it.
 *
 * WHAT IT CANNOT SEE, stated because a checker that hides its blind spot is worse than none: a host read from a
 * config file, a URL assembled from pieces, or a call made through a child process. It matches the door's host
 * named outright or held in an environment variable or constant with a translate name, and nothing else.
 *
 * Usage: node tools/release/i18n-door-clients.mjs [--dir tools] [--json] [--selftest]
 * Exit 0 every file that reaches the door can name itself; 1 at least one cannot; 3 nothing was read.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const argv = process.argv.slice(2);
const dirArg = argv.includes('--dir') ? argv[argv.indexOf('--dir') + 1] : 'tools';
const CODE = /\.(mjs|js|cjs|py|sh|ts)$/;

/* THE DOOR IS A HOST, NOT THE WORD "translate". The first version of this file matched any file containing
 * "/translate", which counted a Google Translate call, two Cloudflare analytics readers and two in-process worker
 * tests as clients of the door - five files that would have been edited to send a header to a service that does
 * not read it. A file counts only when it can reach the door's host: named outright, or read from an environment
 * variable or constant that names a translate worker. */
const DOOR = /datum-tr\.aethongroup\.workers\.dev|(DATUM_TR|TW_URL|TR_BASE|[A-Z_]*TRANSLATE_URL|[A-Z_]*TRANSLATE_HOST)/;
/* The worker's own source is the door, not a client of it. Counting it asked a server to name itself to itself. */
const IS_DOOR_ITSELF = (rel) => /(^|\/)retired\//.test(rel) || /\.worker\.js$/.test(rel);

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(p, out);
    else if (CODE.test(entry.name)) out.push(p);
  }
  return out;
}

export function scan(base) {
  const files = walk(base);
  let read = 0;
  let doorItself = 0;
  const rows = [];
  for (const f of files) {
    let src;
    try { src = fs.readFileSync(f, 'utf8'); } catch { continue; }
    read += 1;
    if (!DOOR.test(src)) continue;
    if (IS_DOOR_ITSELF(f)) { doorItself += 1; continue; }
    const calls = (src.match(/\bfetch\s*\(/g) || []).length
      + (src.match(/\bcurl\s/g) || []).length
      + (src.match(/requests\.(get|post)/g) || []).length
      + (src.match(/\burlopen\b/g) || []).length
      + (src.match(/\bhttp\.request\b/g) || []).length;
    if (calls === 0) continue;                                     /* names the host, calls nothing */
    const ua = /user-agent/i.test(src);
    const product = /x-aethon-product/i.test(src) || /\bproduct\s*:/.test(src);
    rows.push({ file: path.relative(base, f), calls, ua, product });
  }
  return { read, doorItself, rows };
}

/* A checker nobody has watched fail is a checker that reports green. This plants two clients in a temp tree - one
 * that names itself and one that cannot - and refuses to pass unless the scan separates them. */
function selftest() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'doorclients-'));
  fs.mkdirSync(path.join(tmp, 'a'));
  fs.writeFileSync(path.join(tmp, 'a/unnamed.mjs'),
    "const r = await fetch('https://datum-tr.aethongroup.workers.dev/translate', { method: 'POST', body: '{}' });\n");
  fs.writeFileSync(path.join(tmp, 'a/named.mjs'),
    "const H = { 'user-agent': 'x', 'x-aethon-product': 'aethon-desktop/prism' };\n" +
    "const r = await fetch('https://datum-tr.aethongroup.workers.dev/translate', { method: 'POST', headers: H, body: '{}' });\n");
  fs.writeFileSync(path.join(tmp, 'a/worker.worker.js'),
    "// the door itself: it answers at https://datum-tr.aethongroup.workers.dev/translate and calls nothing\n");
  fs.writeFileSync(path.join(tmp, 'a/other.mjs'),
    "const r = await fetch('https://translate.googleapis.com/translate_a/single');\n");
  const r = scan(tmp);
  const unnamed = r.rows.filter((x) => !x.ua && !x.product).map((x) => x.file);
  const named = r.rows.filter((x) => x.ua && x.product).map((x) => x.file);
  const ok = unnamed.length === 1 && unnamed[0].endsWith('unnamed.mjs')
    && named.length === 1 && named[0].endsWith('named.mjs')
    && r.doorItself === 1
    && !r.rows.some((x) => x.file.endsWith('other.mjs'));
  console.log(`selftest: read ${r.read}, door clients ${r.rows.length}, named ${named.length}, unnamed ${unnamed.length}, `
    + `worker source skipped ${r.doorItself}, google-translate call ignored ${!r.rows.some((x) => x.file.endsWith('other.mjs'))}`);
  console.log(ok ? 'PASS: an unnamed client is caught, a named one is not, the worker is not counted as its own client, '
    + 'and a call to another service is not the door'
    : 'FAIL: the scan does not separate the four planted cases');
  return ok ? 0 : 1;
}

if (argv.includes('--selftest')) process.exit(selftest());

const base = path.join(root, dirArg);
if (!fs.existsSync(base)) { console.error(`COULD-NOT-RUN: ${dirArg} is not here`); process.exit(3); }
const { read, doorItself, rows } = scan(base);
if (read === 0) { console.error(`COULD-NOT-RUN: read 0 code files under ${dirArg}, so nothing was measured`); process.exit(3); }

rows.sort((a, b) => (Number(a.ua) + Number(a.product)) - (Number(b.ua) + Number(b.product)) || a.file.localeCompare(b.file));
const unnamed = rows.filter((r) => !r.ua && !r.product);
const half = rows.filter((r) => (r.ua ? 1 : 0) + (r.product ? 1 : 0) === 1);
const named = rows.filter((r) => r.ua && r.product);

if (argv.includes('--json')) {
  console.log(JSON.stringify({ read, doorItself, callers: rows.length, named: named.length, half: half.length, unnamed: unnamed.length, rows }, null, 1));
} else {
  console.log(`read ${read} code file(s) under ${dirArg}; ${rows.length} of them call the door` +
    (doorItself ? `; ${doorItself} is the worker's own source and is the door, not a client of it` : ''));
  for (const r of rows) {
    const state = r.ua && r.product ? 'named' : r.ua ? 'user-agent only' : r.product ? 'product only' : 'UNNAMED';
    console.log(`  ${state.padEnd(16)} ${String(r.calls).padStart(2)} call(s)  ${r.file}`);
  }
  console.log(`named ${named.length}, half ${half.length}, unnamed ${unnamed.length}`);
}
process.exit(unnamed.length || half.length ? 1 : 0);
