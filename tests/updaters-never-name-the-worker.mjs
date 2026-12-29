#!/usr/bin/env node
/*
 * No shipped app may name the Worker host.
 *
 * Why this exists, in one paragraph with the evidence: aethon-dl.aethongroup.workers.dev is a routing
 * layer, and it has been rate-limited and allowance-limited twice this week - on 2026-12-12 and again on
 * 2026-12-13 it answered 429 "error code: 1027" to every path, including its own root, and every updater
 * in the family went dark at once. An address compiled into a shipped app is the worst thing to point at
 * something with that history, because the app cannot change it from the field: it keeps asking the old
 * address until it installs a build it fetched from the old address. On 2026-12-13 ORION's updater named
 * the Worker while the comment directly above the constant said the list was served from Pages - the
 * address had simply never moved - and every installed ORION was reading a host that refused it.
 *
 * datum-dl.pages.dev answers the same rows (/version/<product>/<os>, /sha256/<product>/<os>) as static
 * routes and costs no Worker requests. That is the address every updater asks.
 *
 * What counts as an updater source: anything under a top-level dir ending in "-src", under any dir named
 * "desk-src", or under lucid-island, eon-web or cortex - the trees whose contents ship inside a product.
 * A file that is itself Worker code (_worker.js and friends) is skipped: it runs ON the Worker, so naming
 * the Worker is what it is for.
 *
 *   node tests/updaters-never-name-the-worker.mjs            scan the tree
 *   node tests/updaters-never-name-the-worker.mjs --self-test prove the scanner can fail
 *
 * A rule without a control is a convention. --self-test feeds the scanner a fixture that names the host
 * and requires it to be caught, a fixture that does not and requires it to pass, and a Worker file that
 * names the host and requires it to be ignored.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, basename } from 'node:path';
import { pathToFileURL } from 'node:url';

/* AN ARGUMENT THIS SCRIPT DOES NOT KNOW IS REFUSED, NOT IGNORED. On 2026-12-29 a script that took
   --selftest quietly ran its live check for --self-test, the spelling used everywhere else in the tree: a
   misspelling produced a green that read like a passing selftest. Both spellings are accepted here, and any
   other argument that starts with -- stops the script by name. A positional argument is left alone. */
const MODE_ARGV = process.argv.slice(2);
const SELFTEST_FLAG = MODE_ARGV.some((a) => a === '--self-test' || a === '--selftest');
{
  const unknown = MODE_ARGV.find((a) => a.startsWith('--') && a !== '--self-test' && a !== '--selftest');
  if (unknown) {
    console.log(`REFUSED: this script does not take ${JSON.stringify(unknown)}. It accepts --self-test (or --selftest), and nothing else.`);
    process.exit(2);
  }
}

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

const HOST = 'aethon-dl.aethongroup.workers.dev';

/* Files that may not name the host yet, each with the reason it is still there and who owns it. Printed
   on every run, never silent: an exception nobody sees is the same as no rule.
   EMPTY since 2026-12-13 16:12, and the emptiness is printed rather than left as an absent list - an
   empty list says the rule covers every shipped updater, and a reader can see that it was a decision.
   The last entry was nur-android-src, whose lane moved its constant in its own patch; it was removed in
   the same commit that applied that patch, together with the self-test case that read KNOWN[0]. */
const KNOWN = [];

const ROOTS = (dir) => readdirSync(dir)
  .filter((n) => !n.startsWith('.') && n !== 'node_modules')
  .filter((n) => {
    if (!statSync(join(dir, n)).isDirectory()) return false;
    return /-src$/.test(n) || n === 'lucid-island' || n === 'eon-web' || n === 'cortex';
  });

const isWorkerFile = (p) => /(^|\/)_?worker(\.[a-z]+)?$|_worker\.(js|mjs|ts)$/i.test(p);

function walk(dir, out = []) {
  for (const n of readdirSync(dir)) {
    if (n === 'node_modules' || n.startsWith('.git')) continue;
    const p = join(dir, n);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (/\.(js|mjs|cjs|ts|tsx|java|kt|gradle|json|xml|swift|cs|py|html)$/.test(n)) out.push(p);
  }
  return out;
}

/* The scanner itself, over a list of {path, text}. Returns hits as {path, line, text}. */
export function scan(files) {
  const hits = [];
  for (const f of files) {
    if (isWorkerFile(f.path)) continue;
    const lines = f.text.split('\n');
    lines.forEach((line, i) => {
      if (line.includes(HOST)) hits.push({ path: f.path, line: i + 1, text: line.trim() });
    });
  }
  return hits;
}

function selfTest() {
  let failed = 0;
  const say = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`); if (!ok) failed++; };

  const naming = scan([{ path: 'demo-src/Updater.java', text: `String V = "https://${HOST}/version/x/android";` }]);
  say(naming.length === 1 && naming[0].line === 1, 'a shipped source that names the host is caught, with its line');

  const clean = scan([{ path: 'demo-src/Updater.java', text: 'String V = "https://datum-dl.pages.dev/version/x/android";' }]);
  say(clean.length === 0, 'a shipped source on the Pages route passes');

  const worker = scan([{ path: 'mirror/_worker.js', text: `const WORKER = 'https://${HOST}';` }]);
  say(worker.length === 0, 'Worker code that names the Worker is ignored, because it runs there');

  // The exception list is empty, so this case proves the property that matters now: a hit on any path is
  // a hit, with nothing filtered out before the caller decides. The case that used to read KNOWN[0] went
  // with the entry, in the same commit - a fixture pinned to an exception that no longer exists is how a
  // self-test starts passing for the wrong reason.
  const nur = scan([{ path: 'nur-android-src/app/src/main/java/com/aethon/nur/Updater.java', text: `"https://${HOST}/version/nur/android"` }]);
  say(nur.length === 1 && nur[0].path.startsWith('nur-android-src/'), 'with the exception list empty, the path that used to be excepted is reported like any other');

  const mixed = scan([
    { path: 'a-src/x.js', text: 'ok\nfine\n"' + HOST + '"' },
    { path: 'b-src/y.java', text: 'clean' },
  ]);
  say(mixed.length === 1 && mixed[0].line === 3 && mixed[0].path === 'a-src/x.js', 'a hit is reported at the right file and line among several');

  console.log(failed ? `SELFTEST FAILED: ${failed} case(s)` : 'selftest passed: 5 cases, no network');
  process.exit(failed ? 1 : 0);
}

if ((IS_PROGRAM && SELFTEST_FLAG)) selfTest();

const cwd = process.cwd();
const files = [];
for (const root of ROOTS(cwd)) for (const p of walk(join(cwd, root))) files.push({ path: relative(cwd, p), text: readFileSync(p, 'utf8') });

const hits = scan(files);
const knownPaths = new Set(KNOWN.map((k) => k.path));
const unexpected = hits.filter((h) => !knownPaths.has(h.path));
const stillKnown = KNOWN.filter((k) => hits.some((h) => h.path === k.path));

console.log(`scanned ${files.length} file(s) in ${ROOTS(cwd).length} shipped source tree(s) for ${HOST}`);
console.log(KNOWN.length === 0
  ? '  known exceptions: none - the list is empty, so this rule covers every shipped updater with nothing hidden'
  : `  known exceptions: ${KNOWN.length}`);
for (const k of KNOWN) {
  console.log(`  known exception: ${k.path}${stillKnown.includes(k) ? '' : ' (no longer names the host - remove the exception)'} - ${k.why}`);
}
for (const h of hits) console.log(`  ${knownPaths.has(h.path) ? 'known' : 'FAIL'} ${h.path}:${h.line} ${h.text.slice(0, 120)}`);

if (unexpected.length) {
  console.error(`FAIL: ${unexpected.length} shipped source(s) name the Worker host. A compiled-in address a product cannot change must not point at a routing layer that has answered 429 to every path twice this week; use https://datum-dl.pages.dev, which serves the same rows as static routes. Installed builds keep the old address until they update, so leave the Worker route answering - this rule is about new builds.`);
  process.exit(1);
}
console.log(`PASS: no shipped source names the Worker host${stillKnown.length ? ` (${stillKnown.length} known exception(s) named above)` : ''}`);
