#!/usr/bin/env node
/* A STAMP IS NOT A CHANGE, AND ITS MESSAGE MUST NOT SAY IT IS.
 *
 * Measured 2026-12-29: cortex 5.162.42's served build was cut from da2b8d090a, whose message reads
 * "cortex 5.162.42: the built payload of the keyboard fix". The commit touches seven files and every one of
 * them is a carrier or a stamp - PAYLOAD-STAMP.json, index.html, sw.js, version.json, manifest-files.json.
 * It contains no fix. The fix was fe21a3a, one commit earlier. Anyone following the version number to that
 * commit - which is exactly what we did - finds a stamp and concludes the change is missing.
 *
 * So the rule: if a commit's diff touches only carriers and stamps, its message must read as a stamp. A
 * message that names a change over a diff that changes nothing is refused here, at the point where a reader
 * would otherwise be misled. A commit that does carry a change is free to name it.
 *
 * Usage:
 *   node tools/release/stamp-message.mjs --for-commit <sha>     check one commit (default HEAD)
 *   node tools/release/stamp-message.mjs --emit <version> <id>  print the canonical stamp message
 *   node tools/release/stamp-message.mjs --self-test
 */
import { execFileSync } from 'node:child_process';

const CARRIER = [
  /(^|\/)sw\.js$/,
  /(^|\/)index\.html$/,
  /(^|\/)manifest-files\.json$/,
  /(^|\/)version\.json$/,
  /(^|\/)PAYLOAD-STAMP\.json$/,
];
const isCarrier = (f) => CARRIER.some((re) => re.test(f));

/* A message that reads as a change rather than a stamp. Deliberately broad: the failure we are closing is a
 * person writing a sentence about work in a commit that carries none, and the words people reach for are
 * these. A stamp's own words - restamp, stamp, carriers, build id - are not in the list. */
const CHANGE_WORDS = /\b(fix|fixes|fixed|add|adds|added|build|builds|built|implement|implements|ship|ships|feature|features|change|changes|update|updates|now|reads|uses|keyboard|payload of)\b/i;

export function verdict({ files, message, id, version }) {
  const carriersOnly = files.length > 0 && files.every(isCarrier);
  const stampShaped = /^restamp: v[0-9a-f]+ for \d+\.\d+\.\d+/.test(String(message || '').trim());
  if (!carriersOnly) return { code: 0, message: 'the commit carries files that are not carriers, so its message may name what it changed' };
  if (stampShaped) return { code: 0, message: 'carrier-only commit, and the message says so' };
  const names = CHANGE_WORDS.test(String(message || ''));
  return {
    code: 1,
    message: names
      ? `FAIL [stamp-message]: this commit touches only carriers and stamps (${files.join(', ')}), so it carries no change, but its message reads as one: ${JSON.stringify(String(message).split('\n')[0])}. A commit named after a change must carry the change. Rename it "restamp: ${id || 'v...'} for ${version || 'x.y.z'}", or put the change in a commit of its own.`
      : `FAIL [stamp-message]: this commit touches only carriers and stamps (${files.join(', ')}), so it is a stamp, and a stamp's message says so: "restamp: ${id || 'v...'} for ${version || 'x.y.z'}". Its message is ${JSON.stringify(String(message).split('\n')[0])}.`,
  };
}

const argv = process.argv.slice(2);
const opt = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
const git = (args) => execFileSync('git', args, { encoding: 'utf8' }).trim();

function selfTest() {
  const cases = [
    ['carriers only, message names a change, refused',
      { files: ['cortex/site-src/public/sw.js', 'cortex/site-src/public/version.json'], message: 'cortex 5.162.42: the built payload of the keyboard fix', id: 'v125da7e8b5c4', version: '5.162.42' }, 1, /carries no change/],
    ['carriers only, canonical stamp message, accepted',
      { files: ['cortex/site-src/public/sw.js', 'cortex/site-src/public/manifest-files.json'], message: 'restamp: v125da7e8b5c4 for 5.162.42', id: 'v125da7e8b5c4', version: '5.162.42' }, 0, /says so/],
    ['a real change may name itself',
      { files: ['cortex/site-src/src/desk.js', 'cortex/site-src/public/sw.js'], message: 'cortex: the launcher shortcuts read the key position', id: 'v1', version: '5.162.42' }, 0, /not carriers/],
    ['carriers only, a message that neither claims nor declares is still refused',
      { files: ['cortex/site-src/public/sw.js'], message: 'wip', id: 'v1', version: '5.162.42' }, 1, /a stamp's message says so/],
    ['an empty diff is not judged here',
      { files: [], message: 'anything', id: 'v1', version: '5.162.42' }, 0, /not carriers/],
  ];
  let bad = 0;
  for (const [label, input, want, re] of cases) {
    const got = verdict(input);
    if (got.code !== want || !re.test(got.message)) { console.log(`FAIL: ${label} -> ${got.code}: ${got.message}`); bad = 1; }
    else console.log(`PASS ${label}`);
  }
  console.log(`stamp-message self-test: ${cases.length} cases ran`);
  process.exit(bad);
}

if (argv.includes('--self-test')) selfTest();

if (argv.includes('--emit')) {
  const [version, id] = argv.slice(argv.indexOf('--emit') + 1);
  if (!version || !id) { console.error('usage: --emit <version> <id>'); process.exit(2); }
  console.log(`restamp: ${id} for ${version}`);
  process.exit(0);
}

const sha = opt('--for-commit') || 'HEAD';
const files = git(['show', '--name-only', '--pretty=format:', sha]).split('\n').filter(Boolean);
const message = git(['log', '-1', '--pretty=%B', sha]);
let id = '';
let version = '';
/* stderr is silenced on this read: a commit that is not a cortex one answers "fatal: path ... does not
 * exist in <sha>", and a fatal line in a gate log reads as a broken call rather than as "not applicable". */
try { const v = JSON.parse(execFileSync('git', ['show', `${sha}:cortex/site-src/public/version.json`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })); id = v.build || ''; version = v.version || ''; } catch (e) { /* not a cortex commit */ }
const got = verdict({ files, message, id, version });
if (got.code !== 0) { console.error(got.message); process.exit(1); }
console.log(`${sha.slice(0, 8)}: ${got.message}`);
