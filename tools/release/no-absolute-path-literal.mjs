#!/usr/bin/env node
/* A harness may not carry an absolute path from the machine it was written on.
 *
 * This folder has been fixed for the same mistake three times: a script read '/tmp/m15' because that was
 * somebody's working directory the day it was written; i18n_label_matrix.mjs read '/tmp/d2.json' before it
 * did anything; and the pool-refusal test spawned its child with cwd '/tmp/wt2', which died with ENOENT on
 * every other host before the stub was ever asked. Each fix left a comment, and the fourth one arrived
 * anyway - so the rule lives here, once, and runs.
 *
 * A harness may take a path as an argument, may use os.tmpdir(), or may use the repository. Nothing else.
 * The message says that, because a lint that only says "no" teaches nobody.
 *
 * Usage: node tools/release/no-absolute-path-literal.mjs [--dir tools/release] [--selftest]
 * Exit: 0 clean, 1 hits, 3 when it read nothing.
 */
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const flag = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
const has = (n) => argv.includes(n);

/* Machine-local roots only. A URL path ('/translate'), a route ('/api'), or a single segment is not a
 * machine path and must not be flagged - a lint that cries wolf on every route is one a lane turns off. */
const LOCAL = /^(?:\/tmp\/|\/var\/|\/home\/|\/Users\/|\/private\/|[A-Za-z]:[\\/])/;
const LITERAL = /(['"`])((?:\\.|(?!\1).)*)\1/g;

function hitsIn(text) {
  const out = [];
  const lines = text.split('\n');
  lines.forEach((line, i) => {
    if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;          // a comment may name the path it warns about
    LITERAL.lastIndex = 0;
    let m;
    while ((m = LITERAL.exec(line))) {
      const v = m[2];
      if (LOCAL.test(v)) out.push({ line: i + 1, value: v.slice(0, 80) });
    }
  });
  return out;
}

if (has('--selftest')) {
  const cases = [
    { code: "const p = '/tmp/wt2';", want: true },
    { code: "fs.mkdtempSync('/tmp/brand-')", want: true },
    { code: "const u = '/translate';", want: false },
    { code: "const u = '/api/rows';", want: false },
    { code: "// '/tmp/m15' was somebody's working directory", want: false },
    { code: "const p = path.join(os.tmpdir(), 'x');", want: false },
  ];
  let ok = true;
  for (const c of cases) {
    const got = hitsIn(c.code).length > 0;
    if (got !== c.want) ok = false;
    console.log((got === c.want ? 'ok  ' : 'FAIL') + '  ' + JSON.stringify(c.code) + ' -> ' + got);
  }
  console.log('SELFTEST ' + (ok ? 'PASS' : 'FAIL') + ' [no absolute path literal]: a machine path is refused, a route and a comment are not');
  process.exit(ok ? 0 : 1);
}

/* Scope: harnesses, not build scripts. A build script that unpacks to /tmp/payload.tar.gz on a CI runner is
 * not the mistake this rule is about, and a lint that reports 311 hits on its first run is a lint a lane
 * turns off. Default scope is the test harnesses; --all widens it to every script and reports them as a
 * backlog without failing, so the number stays visible without becoming a wall. */
const dir = flag('--dir') || 'tools/release';
const ALL = has('--all');
if (!fs.existsSync(dir)) { console.error(`FAIL: ${dir} does not exist, so nothing was read`); process.exit(3); }
const pick = (f) => (ALL ? /\.(mjs|js|sh|py)$/.test(f) : /\.test\.(mjs|js)$/.test(f));
const files = fs.readdirSync(dir).filter(pick).map((f) => path.join(dir, f));
let read = 0;
const hits = [];
for (const f of files) {
  let text;
  try { text = fs.readFileSync(f, 'utf8'); } catch { continue; }
  read += 1;
  if (f.endsWith('.sh')) {
    text.split('\n').forEach((line, i) => {
      if (/^\s*#/.test(line)) return;
      const m = line.match(/(['"]?)(\/tmp\/[^\s'"]+)/);
      if (m) hits.push({ file: f, line: i + 1, value: m[2] });
    });
    continue;
  }
  for (const h of hitsIn(text)) hits.push({ file: f, ...h });
}
if (!read) { console.error(`FAIL: read 0 file(s) under ${dir} - an empty read is not a clean result`); process.exit(3); }

console.log(`absolute path literals: ${hits.length} hit(s) in ${read} file(s) read under ${dir}`);
for (const h of hits.slice(0, 30)) console.log(`  ${h.file}:${h.line}  ${h.value}`);
if (hits.length) {
  console.error('FAIL: a harness may not carry a path from the machine it was written on. Use one of three things instead:');
  console.error('  - an argument, with a message that says what the path is for;');
  console.error('  - os.tmpdir() (or mktemp in a shell), so the platform decides where scratch lives;');
  console.error('  - the repository, resolved from the working directory, for anything that ships.');
}
console.log(`VERDICT ${hits.length && !ALL ? 'FAIL' : 'PASS'} [${ALL ? 'all scripts, reported only' : 'harnesses, enforced'}]  [no absolute path literal] (${read} file(s) read, ${hits.length} machine-local path(s))`);
process.exit(hits.length && !ALL ? 1 : 0);
