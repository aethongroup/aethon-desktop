#!/usr/bin/env node
/* The build line a person reads inside the app has one source: the CACHE constant in sw.js.
 *
 * index.html carries <meta name="lucid-build">, and the About panel's Version row prints it
 * (app.js verSync -> #verLine). That number is what tells him, and us, which build a window or an
 * installed app is running. It is also hand-written in the tree, so it drifts: the tree once carried
 * lucid-build v804 next to a build meta v774, and nothing held either to sw.js. A build line that
 * disagrees with the bytes it is printed on is worse than no line at all, so this check fails the
 * build when the two disagree, and --selftest proves the check can fail.
 *
 * Usage: node tools/release/lucid-build-line.mjs <dir>        (a web tree, e.g. lucid-web or a payload www)
 *        node tools/release/lucid-build-line.mjs --selftest   (plants a mismatch and expects a failure)
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const cacheOf = (sw) => (sw.match(/const C = "([^"]+)"/) || [])[1];
const lineOf = (html) => [...html.matchAll(/<meta name="lucid-build" content="([^"]*)">/g)].map((m) => m[1]);

function judge(dir) {
  const swPath = path.join(dir, 'sw.js');
  const pagePath = path.join(dir, 'index.html');
  if (!fs.existsSync(swPath)) return { ok: false, why: `no sw.js in ${dir}` };
  if (!fs.existsSync(pagePath)) return { ok: false, why: `no index.html in ${dir}` };
  const build = cacheOf(fs.readFileSync(swPath, 'utf8'));
  if (!build) return { ok: false, why: `no CACHE constant in ${swPath}` };
  const lines = lineOf(fs.readFileSync(pagePath, 'utf8'));
  if (lines.length !== 1) return { ok: false, why: `${pagePath} carries ${lines.length} lucid-build stamps, expected exactly 1` };
  if (lines[0] !== build) return { ok: false, why: `the app would print "${lines[0]}" while the build is "${build}"` };
  return { ok: true, build };
}

const arg = process.argv[2];
if (!arg) { console.error('usage: lucid-build-line.mjs <dir> | --selftest'); process.exit(2); }

if (arg === '--selftest') {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lucid-line-'));
  const write = (name, body) => fs.writeFileSync(path.join(tmp, name), body);
  const page = (v) => `<!DOCTYPE html><html><head><meta name="lucid-build" content="${v}"><title>t</title></head><body></body></html>`;
  const cases = [
    ['agreeing stamps pass', page('v804'), 'const C = "v804";', true],
    ['a stale line fails', page('v774'), 'const C = "v804";', false],
    ['a line ahead of the bytes fails', page('v805'), 'const C = "v804";', false],
    ['no stamp fails', '<!DOCTYPE html><html><head></head><body></body></html>', 'const C = "v804";', false],
    ['two stamps fail', page('v804').replace('<title>', '<meta name="lucid-build" content="v804"><title>'), 'const C = "v804";', false],
  ];
  let bad = 0;
  for (const [name, html, sw, want] of cases) {
    write('index.html', html); write('sw.js', sw);
    const got = judge(tmp).ok;
    if (got !== want) { console.error(`FAIL selftest: ${name} - expected ${want ? 'pass' : 'fail'}, got ${got ? 'pass' : 'fail'}`); bad++; }
    else console.log(`ok selftest: ${name}`);
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  if (bad) process.exit(1);
  console.log('selftest: the check fails when it should and passes when it should');
  process.exit(0);
}

const r = judge(arg);
if (!r.ok) { console.error(`FAIL: the app's build line would be wrong: ${r.why}`); process.exit(1); }
console.log(`ok: the app's build line is ${r.build}, the same as the build's own version`);
