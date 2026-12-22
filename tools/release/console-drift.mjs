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
 *   NOT MEASURED  - the token or the API was unavailable, so nothing was compared; exits 3, the
 *                   fleet's could-not-run code. It used to exit 1, which reads as a verdict about the
 *                   console when the truth is that nothing was read - the one thing this file says it
 *                   must never do.
 * A check that cannot read its input must never report a verdict about it.
 *
 * The self-test drives the same entry point the real read takes, from the answer bytes: scriptFromAnswer().
 * On 11 December --self-test was green on 5/5 while every real read died with "ReferenceError: text is not
 * defined", because the fixtures called scriptPart() directly and the caller that broke was never exercised.
 * A fixture for a function is not a fixture for the path production takes, and a green self-test over the
 * wrong entry point is worse than none - it says the read works. Any new case goes through scriptFromAnswer.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { describeDeployment } from './console-deployment.mjs';
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

const ACCOUNT = process.env.CF_ACCOUNT_ID || '958e5017e0e74e6858938ea978382ae9';
const SCRIPT = process.env.CF_SCRIPT_NAME || 'sentrix';
const TOKEN = process.env.CF_API_TOKEN || '';
const WRITE = process.argv.includes('--write');
const REPO_FILE = process.argv.slice(2).filter((a) => a !== '--write')[0] || 'sentrix-engine/deployed/worker.mjs';
const PROV_FILE = process.env.PROVENANCE_FILE || 'ident-console/provenance.json';

/* The part-naming rule, with the cases that matter. A fixture is a multipart body as the API returns it,
   so the cases run without a token and without a deployment. */
function selfTest() {
  const mk = (name, filename, body) =>
    `--BOUND\r\nContent-Disposition: form-data; name="${name}"${filename ? `; filename="${filename}"` : ''}\r\nContent-Type: application/javascript+module\r\n\r\n${body}\r\n`;
  const mapBody = 'x'.repeat(5000);
  const scriptBody = 'var a = 1;';
  const cases = [];
  /* Every case goes through scriptFromAnswer, the caller, not scriptPart: the caller is where the read
     actually happens and where the boundary is found, so a fixture that skips it cannot see a caller that
     is broken. Two of the caller's branches are refusals - an answer that is not multipart, and a multipart
     answer whose parts do not name exactly one script - and both are exercised below. */
  const check = (label, body, wantOk, wantWhy) => {
    const got = scriptFromAnswer(Buffer.from(body));
    const ok = got.ok === wantOk && (!wantWhy || String(got.why || '').includes(wantWhy));
    cases.push({ label, ok, got: got.ok ? `picked ${got.part.name}/${got.part.filename}` : got.why });
  };
  check('script beside a source map, map last', mk('worker.mjs', '', scriptBody) + mk('', 'worker.js.map', mapBody) + '--BOUND--', true);
  check('map first, script second', mk('', 'worker.js.map', mapBody) + mk('worker.mjs', '', scriptBody) + '--BOUND--', true);
  check('two parts that could be the script', mk('worker.mjs', '', scriptBody) + mk('index.mjs', '', scriptBody) + '--BOUND--', false, 'could be the script');
  check('only a source map', mk('', 'worker.js.map', mapBody) + '--BOUND--', false, 'none of them is named as the script');
  check('a part with no name at all', mk('', '', scriptBody) + '--BOUND--', false, 'none of them is named as the script');
  check('an answer that is not multipart at all', '{"result":[],"success":true}', false, 'not multipart');
  const whole = scriptFromAnswer(Buffer.from(mk('worker.mjs', '', scriptBody) + mk('', 'worker.js.map', mapBody) + '--BOUND--'));
  cases.push({
    label: 'the whole read path, from the answer bytes to the script',
    ok: whole.ok === true && whole.part && whole.part.body === scriptBody,
    got: whole.ok ? `picked ${whole.part.name} ${whole.part.bytes}B` : whole.why,
  });
  let bad = 0;
  for (const c of cases) {
    console.log((c.ok ? 'PASS ' : 'FAIL ') + c.label + ' -> ' + c.got);
    if (!c.ok) bad++;
  }
  console.log(`console-drift part naming: ${cases.length - bad}/${cases.length}`);
  return bad ? 1 : 0;
}

function notMeasured(why) {
  console.log('COULD-NOT-RUN: NOT MEASURED: ' + why);
  process.exit(3);
}

if ((IS_PROGRAM && process.argv.includes('--self-test'))) process.exit(selfTest());
if (!TOKEN) notMeasured('no CF_API_TOKEN in the environment, so the live script was not read');
// In --write mode the file is the destination, so it does not have to exist yet; every other mode is
// comparing against it and must refuse when it is missing.
if (!WRITE && !fs.existsSync(REPO_FILE)) notMeasured(REPO_FILE + ' does not exist in this checkout');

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

// The API returns multipart/form-data, and the part that carries the script is not always named the same
// thing - and a deploy that emits a source map puts a SECOND part in the answer that is larger than the
// script (wrangler 3 writes worker.js.map at 1.5 MB beside a 1.28 MB script). Picking "the longest part"
// would then hash the map and call it the script, and a reader that cannot name what it read must not
// report a verdict about it. So: parse every part's name, keep the script candidates, and refuse when
// there is not exactly one.
export function scriptPart(bodyText, boundary) {
  const parts = bodyText.split('--' + boundary).filter((p) => p.trim() && p.trim() !== '--');
  const named = parts.map((p) => {
    const head = p.slice(0, 600);
    const m = /name="([^"]*)"/.exec(head);
    const fn = /filename="([^"]*)"/.exec(head);
    const idx = p.indexOf('\r\n\r\n');
    const cut = idx === -1 ? p.indexOf('\n\n') : idx;
    const body = cut === -1 ? '' : p.slice(cut + (idx === -1 ? 2 : 4)).replace(/\r?\n-$/, '').replace(/(\r?\n)+$/, '');
    return { name: m ? m[1] : '', filename: fn ? fn[1] : '', bytes: Buffer.byteLength(body, 'utf8'), body };
  });
  const isMap = (x) => /\.map$/i.test(x.name) || /\.map$/i.test(x.filename);
  const looksScript = (x) => !isMap(x) && (/\.(mjs|js)$/i.test(x.filename) || /\.(mjs|js)$/i.test(x.name) || /worker/i.test(x.name) || /worker/i.test(x.filename));
  const scripts = named.filter(looksScript);
  const describe = named.map((x) => `${x.name || '(no name)'}${x.filename ? '/' + x.filename : ''} ${x.bytes}B`).join(', ');
  if (scripts.length === 1) return { ok: true, part: scripts[0], parts: named };
  return {
    ok: false,
    parts: named,
    why: scripts.length === 0
      ? `the answer carries ${named.length} part(s) and none of them is named as the script (${describe})`
      : `the answer carries ${scripts.length} parts that could be the script (${describe}); naming one of them is a guess, so nothing was compared`,
  };
}

/* The reader, from the API's answer bytes to the script, in one place. Factored out of the top-level flow so
   --self-test can drive the same path the run takes: on 11 December the top level called a variable named
   `text` that no longer existed, so every real read died with a ReferenceError while the self-test stayed
   green - it called scriptPart directly and never the caller. A self-test that skips the caller cannot see
   the caller's bug. */
export function scriptFromAnswer(answer) {
  const text = Buffer.isBuffer(answer) ? answer.toString('utf8') : String(answer);
  const boundaryMatch = text.match(/^--([-\w]+)\r?\n/);
  if (!boundaryMatch) return { ok: false, why: 'the API answer was not multipart, so the script part could not be found' };
  return { ...scriptPart(text, boundaryMatch[1]), boundary: boundaryMatch[1] };
}

const read = scriptFromAnswer(body);
if (!read.ok) notMeasured(read.why);
const live = read.part.body;
// Which parts the answer carried, and which one was taken. A 68-byte difference between two readers of the
// same endpoint is a question about the shape of the answer, and this is the line that answers it instead of
// leaving the next person to guess.
console.log('parts the answer carried: ' + read.parts.map((x) => `${x.name || '(no name)'}${x.filename ? '/' + x.filename : ''} ${x.bytes}B`).join(', '));
console.log('picked: ' + (read.part.name || '(no name)') + (read.part.filename ? '/' + read.part.filename : '') + ', ' + read.part.bytes + ' bytes');
if (!live) notMeasured('the script part of the multipart answer was empty');

/* --write makes the record match production instead of reporting that it does not: the live script is
   written to REPO_FILE and the run says which bytes it recorded. It is the only way the repo can say what
   production runs when the two have drifted apart - the alternative is a gate that is red every day and
   ignored, which is how a 138 KB gap survived. */
if (WRITE) {
  // The destination directory is made if it is missing: --write takes any path, and a caller that names a new
  // directory should get the file, not an ENOENT after the API read has already succeeded.
  fs.mkdirSync(path.dirname(REPO_FILE), { recursive: true });
  const tmp = REPO_FILE + '.tmp';
  fs.writeFileSync(tmp, live.endsWith('\n') ? live : live + '\n');
  fs.renameSync(tmp, REPO_FILE);
  const bytes = Buffer.byteLength(fs.readFileSync(REPO_FILE, 'utf8'), 'utf8');
  console.log(`RECORDED: wrote the live ${SCRIPT} script to ${REPO_FILE} (${bytes} bytes) - the repo now says what production runs`);
  process.exit(0);
}

/* Which deployment are these bytes? The record is written from the live script after a deploy run, and
   the sha it holds is of the file --write puts on disk, which always ends in exactly one newline. Hash
   the same shape here, or every comparison differs by a newline and names the wrong deployment forever. */
let prov = {};
try { prov = JSON.parse(fs.readFileSync(PROV_FILE, 'utf8')); } catch (e) { prov = {}; }
const liveForRecord = live + '\n';
const liveSha = crypto.createHash('sha256').update(liveForRecord, 'utf8').digest('hex');
const liveRecordBytes = Buffer.byteLength(liveForRecord, 'utf8');
const deployment = describeDeployment(prov, liveSha, liveRecordBytes, PROV_FILE);

const repo = fs.readFileSync(REPO_FILE, 'utf8').replace(/(\r?\n)+$/, '');
const liveBytes = Buffer.byteLength(live, 'utf8');
const repoBytes = Buffer.byteLength(repo, 'utf8');
if (live === repo) {
  console.log(`MATCH: the deployed ${SCRIPT} script is byte-for-byte ${REPO_FILE} (${repoBytes} bytes)`);
  console.log(deployment.line);
  // Two comparisons, printed separately, because they answer different questions and a reader who sees only
  // the first will take it for the second: MATCH above means the repo FILE equals production, never that the
  // tree's build equals production. The build side is measured by ident-console-deploy.yml, which runs the
  // same wrangler --dry-run the deploy runs; this check has no bundler and does not guess.
  const builtBy = String(((prov && prov.worker) || {}).built_by || '').split('.')[0] || '(not recorded)';
  console.log(`tree vs live: NOT COMPARED HERE - this check compares the record file to live. The tree's bundle is compared by ident-console-deploy.yml (wrangler --dry-run). Record built_by: ${builtBy}`);
  process.exit(0);
}

console.log(`DRIFT: the deployed ${SCRIPT} script is ${liveBytes} bytes and ${REPO_FILE} is ${repoBytes} bytes`);
console.log(deployment.line);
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
