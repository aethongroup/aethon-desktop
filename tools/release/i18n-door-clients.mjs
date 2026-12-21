#!/usr/bin/env node
/* Which scripts in this tree reach the translate door, and which of them cannot say who they are.

 * WHY. The door books a call with no product as one anonymous client. On 2026-12-21 that was 6,497 neurons on the
 * most expensive model, and nobody could say which script spent it - the same class of spend the door's own
 * accounting called out when four unlabelled clients took 79% of a day. A bill that cannot name a client cannot
 * be argued with, only paid.
 *
 * WHAT IT MEASURES. For every code file under --dir that mentions the door host or a translate path, whether it
 * sets a user agent and whether it names a product, either as an x-aethon-product header or as a product field in
 * the body it sends. Presence is not proof the call carries it - a file can set a header in a dead branch - so the
 * wrapper (tools/release/i18n-run.sh) is what actually makes a call named, and this measures which files still
 * need it rather than which files have been edited.
 *
 * Usage: node tools/release/i18n-door-clients.mjs [--dir tools] [--json]
 * Exit 0 every file that reaches the door can name itself; 1 at least one cannot; 3 nothing was read.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const argv = process.argv.slice(2);
const dirArg = argv.includes('--dir') ? argv[argv.indexOf('--dir') + 1] : 'tools';
const base = path.join(root, dirArg);
const CODE = /\.(mjs|js|cjs|py|sh|ts)$/;
const DOOR = /datum-tr|translate-worker|\/translate(-instruct)?\b/;

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(p, out);
    else if (CODE.test(entry.name)) out.push(p);
  }
  return out;
}

if (!fs.existsSync(base)) { console.error(`COULD-NOT-RUN: ${dirArg} is not here`); process.exit(3); }
const files = walk(base);
let read = 0;
const rows = [];
for (const f of files) {
  let src;
  try { src = fs.readFileSync(f, 'utf8'); } catch { continue; }
  read += 1;
  if (!DOOR.test(src)) continue;
  const calls = (src.match(/\bfetch\s*\(/g) || []).length
    + (src.match(/\bcurl\s/g) || []).length
    + (src.match(/requests\.(get|post)/g) || []).length
    + (src.match(/\burlopen\b/g) || []).length
    + (src.match(/\bhttp\.request\b/g) || []).length;
  if (calls === 0) continue;                                     /* names the host, calls nothing */
  const ua = /user-agent/i.test(src);
  const product = /x-aethon-product/i.test(src) || /\bproduct\s*:/.test(src);
  rows.push({ file: path.relative(root, f), calls, ua, product });
}
if (read === 0) { console.error(`COULD-NOT-RUN: read 0 code files under ${dirArg}, so nothing was measured`); process.exit(3); }

rows.sort((a, b) => (Number(a.ua) + Number(a.product)) - (Number(b.ua) + Number(b.product)) || a.file.localeCompare(b.file));
const unnamed = rows.filter((r) => !r.ua && !r.product);
const half = rows.filter((r) => (r.ua ? 1 : 0) + (r.product ? 1 : 0) === 1);
const named = rows.filter((r) => r.ua && r.product);

if (argv.includes('--json')) {
  console.log(JSON.stringify({ read, callers: rows.length, named: named.length, half: half.length, unnamed: unnamed.length, rows }, null, 1));
} else {
  console.log(`read ${read} code file(s) under ${dirArg}; ${rows.length} of them call the door`);
  for (const r of rows) {
    const state = r.ua && r.product ? 'named' : r.ua ? 'user-agent only' : r.product ? 'product only' : 'UNNAMED';
    console.log(`  ${state.padEnd(16)} ${String(r.calls).padStart(2)} call(s)  ${r.file}`);
  }
  console.log(`named ${named.length}, half ${half.length}, unnamed ${unnamed.length}`);
}
process.exit(unnamed.length || half.length ? 1 : 0);
