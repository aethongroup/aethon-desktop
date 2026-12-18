#!/usr/bin/env node
// Every page that offers an update must have a shell that answers it.
//
// The shipped Al-Hayat-2.6.21 desktop package drew no update row at all, because its page asks
// window.AlHayatNative.checkUpdate and the preload exposed nothing of the sort. PRISM's desk page had the
// same hole in a different place: it draws "Check for updates" only when PrismNative.checkUpdate exists, and
// the bridge carried driveConnect alone while the updater sat on another object. Both were invisible from the
// app: an affordance that never renders looks exactly like a feature nobody asked for.
//
// This walks every page in the repo that calls <Something>Native.checkUpdate or .installUpdate and requires a
// preload that exposes that global with that member. It is a static check on purpose: it has to hold for
// products whose pages cannot be opened here.
//
// Run: node tools/desktop/shell/test/update-affordance.test.mjs   (ROOT=<tree> to check another tree)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = process.env.ROOT || path.resolve(here, '../../../..');
const SKIP = /(^|\/)(node_modules|\.git|android-src|dist|build)(\/|$)|\/tools\/desktop\/shell\/test\//;

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (SKIP.test(p)) continue;
    if (e.isDirectory()) walk(p, out);
    else if (/\.(js|mjs|html)$/.test(e.name)) out.push(p);
  }
  return out;
}

const files = walk(root);
const pages = files.filter((f) => !/preload/i.test(f));
const preloads = files.filter((f) => /preload.*\.js$/i.test(f));

// Which globals each preload exposes, and whether the block that exposes them carries each member.
const exposed = new Map(); // global -> { file, text }
for (const f of preloads) {
  const src = fs.readFileSync(f, 'utf8');
  for (const m of src.matchAll(/(?:exposeInMainWorld\(\s*['"]([A-Za-z_$][\w$]*)['"]|window\.([A-Za-z_$][\w$]*)\s*=\s*\{)/g)) {
    const name = m[1] || m[2];
    // the object literal that follows, up to the matching close: enough to see its members
    const from = m.index;
    const slice = src.slice(from, from + 4000);
    const prev = exposed.get(name);
    exposed.set(name, { file: prev ? prev.file + ', ' + f : f, text: (prev ? prev.text + '\n' : '') + slice });
  }
}

let failures = 0;
const ok = (n, c, d) => { if (c) console.log('ok   ' + n); else { failures++; console.log('FAIL ' + n + (d ? '\n     ' + d : '')); } };

const uses = new Map(); // global -> [files]
const note = (key, f) => {
  if (!uses.has(key)) uses.set(key, []);
  const rel = path.relative(root, f);
  if (!uses.get(key).includes(rel)) uses.get(key).push(rel);
};
for (const f of pages) {
  const src = fs.readFileSync(f, 'utf8');
  // the direct call, and the shape a page uses when it resolves the global first (nativeUpd() then nat.checkUpdate)
  for (const m of src.matchAll(/\b([A-Za-z_$][\w$]*Native)\s*\.\s*(checkUpdate|installUpdate)\b/g)) note(m[1] + '.' + m[2], f);
  for (const m of src.matchAll(/window\.([A-Za-z_$][\w$]*Native)\b/g)) {
    for (const member of ['checkUpdate', 'installUpdate']) if (src.includes('.' + member)) note(m[1] + '.' + member, f);
  }
}

ok('at least one page offers an update through a native bridge', uses.size > 0, 'nothing was found to check, so this test proved nothing');
for (const [key, where] of uses) {
  const [global, member] = key.split('.');
  const hit = exposed.get(global);
  ok(global + ' exposes ' + member + ' (' + where.join(', ') + ')',
    !!(hit && new RegExp('\\b' + member + '\\s*:').test(hit.text)),
    hit ? 'the bridge is exposed by ' + hit.file + ' but carries no ' + member + ' member' : 'no preload exposes ' + global + ' at all');
}

console.log(failures ? '\n' + failures + ' FAILED' : '\nall green: ' + uses.size + ' update affordance(s) have a bridge');
process.exit(failures ? 1 : 0);
