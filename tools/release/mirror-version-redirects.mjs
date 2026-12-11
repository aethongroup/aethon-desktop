#!/usr/bin/env node
/* Make datum-dl.pages.dev a mirror instead of a second opinion.
 *
 * Why this exists: the Pages project published its own /version/<product>/<os> and /sha256/... files
 * from the generated tree, so the static copy could disagree with the Worker - and on 2026-12-11 it
 * did: datum-dl answered eon 1.12.17 with a /gh proxy link while the app's own update host answered
 * 1.12.19 with the release asset. A person reading the site's copy was told an older version was
 * current, and the router's own deploy proof read the mirror and failed for it.
 *
 * The generator (tools/release/derive-downloads.mjs) still emits those files, and that file belongs
 * to another lane. This runs after generation and before the deploy: it puts two rules at the top of
 * the generated _redirects so the host answers those paths with a redirect to the Worker, which is
 * the only thing that knows what is current.
 *
 * A client that does not follow redirects now gets a 302 where it used to get JSON. Every /version
 * consumer we can read parses a body from a URL it was given, and the Android updaters hand their url
 * to DownloadManager, which follows redirects; the check for that is a real consumer read end to end,
 * not an assumption.
 *
 * Usage: node tools/release/mirror-version-redirects.mjs --dir downloads [--worker URL]
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const dir = arg('dir', 'downloads');
const worker = (arg('worker', 'https://aethon-dl.aethongroup.workers.dev')).replace(/\/+$/, '');
const file = path.join(dir, '_redirects');

if (!existsSync(file)) {
  console.error(`FAIL: ${file} does not exist, so there is nothing to put the mirror rules in front of. The generator must run first.`);
  process.exit(1);
}

/* Pages answers the first matching rule, so these go first. `/*` splat keeps the path, which is what
   a mirror does: /version/eon/windows answers the Worker's /version/eon/windows. 302 and not 301,
   because a permanent redirect in a client's cache would outlive the day the Worker moves. */
const RULES = [
  `/version/* ${worker}/version/:splat 302`,
  `/sha256/* ${worker}/sha256/:splat 302`,
];
const MARK = '# the mirror answers these from the Worker: it is the only thing that knows what is current';

const current = readFileSync(file, 'utf8');
const lines = current.split('\n');
const kept = lines.filter((l) => !/^\/(version|sha256)\//.test(l) && l !== MARK);
const body = [MARK, ...RULES, ...kept].join('\n');
writeFileSync(file, body.endsWith('\n') ? body : body + '\n');

console.log(`mirror rules written to ${file}:`);
for (const r of RULES) console.log('  ' + r);
const stale = lines.filter((l) => /^\/(version|sha256)\//.test(l));
if (stale.length) console.log(`  removed ${stale.length} rule(s) that answered those paths from the static tree`);
