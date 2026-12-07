#!/usr/bin/env node
/* Is the console the repo says it is the console that is actually serving?
 *
 * sentrix-engine/deployed/worker.mjs at main and the live Worker script drifted apart once
 * already: the repo copy carried a port with a login screen and 100 language packs that had
 * never been deployed, so deploying that path would have shipped an unreviewed console as a
 * side effect of an unrelated change. This check makes that divergence loud instead of silent.
 *
 * It reads the live script from the Cloudflare API and compares it byte for byte with the repo
 * copy. Three outcomes, and they are not the same:
 *   MATCH         - the repo copy is what is deployed
 *   DRIFT         - they differ; prints the first differing lines and exits 1
 *   NOT MEASURED  - the token or the API was unavailable, so nothing was compared; exits 1
 * A check that cannot read its input must never report a verdict about it.
 */
import fs from 'node:fs';
import path from 'node:path';

const ACCOUNT = process.env.CF_ACCOUNT_ID || '958e5017e0e74e6858938ea978382ae9';
const SCRIPT = process.env.CF_SCRIPT_NAME || 'sentrix';
const TOKEN = process.env.CF_API_TOKEN || '';
const REPO_FILE = process.argv[2] || 'sentrix-engine/deployed/worker.mjs';

function notMeasured(why) {
  console.log('NOT MEASURED: ' + why);
  process.exit(1);
}

if (!TOKEN) notMeasured('no CF_API_TOKEN in the environment, so the live script was not read');
if (!fs.existsSync(REPO_FILE)) notMeasured(REPO_FILE + ' does not exist in this checkout');

let res, body;
try {
  res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/workers/scripts/${SCRIPT}`, {
    headers: { authorization: 'Bearer ' + TOKEN },
  });
  body = Buffer.from(await res.arrayBuffer());
} catch (e) {
  notMeasured('the Cloudflare API could not be reached: ' + e.message);
}
if (!res.ok) notMeasured(`the Cloudflare API answered ${res.status} for ${SCRIPT}`);

// The API returns multipart/form-data: the script is the part named after the worker file.
const text = body.toString('utf8');
const boundaryMatch = text.match(/^--([-\w]+)\r?\n/);
if (!boundaryMatch) notMeasured('the API answer was not multipart, so the script part could not be found');
const parts = text.split('--' + boundaryMatch[1]);
let live = null;
for (const p of parts) {
  if (/name="[^"]*worker[^"]*"/.test(p.slice(0, 300))) {
    const idx = p.indexOf('\r\n\r\n');
    const cut = idx === -1 ? p.indexOf('\n\n') : idx;
    if (cut === -1) continue;
    live = p.slice(cut + (idx === -1 ? 2 : 4)).replace(/\r?\n-$/, '').replace(/(\r?\n)+$/, '');
    break;
  }
}
if (live === null) notMeasured('the multipart answer carried no script part');

const repo = fs.readFileSync(REPO_FILE, 'utf8').replace(/(\r?\n)+$/, '');
const liveBytes = Buffer.byteLength(live, 'utf8');
const repoBytes = Buffer.byteLength(repo, 'utf8');
if (live === repo) {
  console.log(`MATCH: the deployed ${SCRIPT} script is byte-for-byte ${REPO_FILE} (${repoBytes} bytes)`);
  process.exit(0);
}

console.log(`DRIFT: the deployed ${SCRIPT} script is ${liveBytes} bytes and ${REPO_FILE} is ${repoBytes} bytes`);
const a = live.split('\n'), b = repo.split('\n');
let shown = 0;
for (let i = 0, j = 0; i < a.length || j < b.length; i++, j++) {
  if (a[i] === b[j]) continue;
  console.log(`  first difference at line ${i + 1}:`);
  for (let k = 0; k < 6 && (i + k < a.length || j + k < b.length); k++) {
    console.log('   live | ' + (a[i + k] === undefined ? '(end)' : a[i + k].slice(0, 160)));
    console.log('   repo | ' + (b[j + k] === undefined ? '(end)' : b[j + k].slice(0, 160)));
  }
  shown = 1;
  break;
}
if (!shown) console.log('  the bytes differ but no line differs: a trailing newline or an encoding difference');
console.log('DRIFT: whoever deploys this path must decide what ships. Nothing was deployed by this check.');
process.exit(1);
