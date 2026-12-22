#!/usr/bin/env node
/* Two static checks worth having before a deploy, taken from the v84 pack's QA suite and narrowed to the
 * parts that measure the app rather than a copy of the app.
 *
 * 1. Every inline script on the page compiles. A single broken script in a 500 KB page is invisible until a
 *    user's feature silently stops working, and this costs a second to rule out.
 * 2. The service worker's cache name is a real build number, and it is newer than the one in the last
 *    released payload. A cache name that does not move means a deploy does not invalidate the old cache for
 *    anyone who already has the app - the quiet version of shipping nothing.
 *
 * Deliberately NOT taken from that suite: its pattern assertions (`assert.match(html, /function activeMediaAt/)`)
 * and its habit of re-implementing the logic inside the test. Those check that a string exists, or that a
 * copy of the code behaves, not that the app behaves - the failure mode that let a probe read the wrong
 * subject all day today.
 *
 * Run: node tools/release/page-integrity.mjs [app dir] [previous payload tag]
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { idFromSw } from './read-build-id.mjs';
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

/* --self-test: the gate has to be seen refusing, or a PASS from it is worth nothing.
 *
 * This file had twelve refusals and no case that made any of them happen. On 2026-12-21 it printed
 * VERDICT PASS on a real PRISM deploy whose page label was about to move, and that PASS was the whole
 * evidence for the page being intact. Each case below is a plausible page with one thing wrong with it -
 * the right shape, the wrong content - and the case asserts the message, not just the exit code, so a
 * different rule firing first fails the case instead of quietly standing in for it.
 */
if ((IS_PROGRAM && process.argv.includes('--self-test'))) {
  const { execFileSync, spawnSync } = await import('node:child_process');
  const os = await import('node:os');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'page-integrity-self-'));
  const realSw = fs.readFileSync(path.join(process.cwd(), 'prism/desk-src/app/sw.js'), 'utf8');
  const realId = execFileSync('node', ['tools/release/read-build-id.mjs', '--sw', path.join(process.cwd(), 'prism/desk-src/app/sw.js')], { encoding: 'utf8' }).trim();
  const write = (name, html, sw = realSw) => {
    const dir = path.join(tmp, name);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'index.html'), html);
    fs.writeFileSync(path.join(dir, 'sw.js'), sw);
    return dir;
  };
  let bad = 0;
  const case_ = (what, args, want, wantExit) => {
    const r = spawnSync('node', [process.argv[1], ...args], { encoding: 'utf8' });
    const out = (r.stdout || '') + (r.stderr || '');
    if (r.status !== wantExit) { bad++; console.error(`SELF-TEST FAIL: ${what} exited ${r.status}, wanted ${wantExit}: ${out.trim().split('\n').pop()}`); return; }
    if (want && !out.includes(want)) { bad++; console.error(`SELF-TEST FAIL: ${what} was refused, but not by the rule this case names (${want}): ${out.trim().split('\n').filter(l => l.includes('FAIL')).join(' | ')}`); return; }
    console.log(`case ok      ${what}`);
  };
  const good = `<meta name="build" content="${realId}">`;
  case_('content before the doctype is refused',
    [write('prefix', '@font-face{font-family:x;src:url(y)}\n<!DOCTYPE html><html><head></head><body></body></html>')],
    'content before the doctype', 1);
  case_('an inline script that does not compile is refused',
    [write('broken', `<!DOCTYPE html><html><head>${good}<script>function ( {</script></head><body></body></html>`)],
    'FAIL inline script', 1);
  case_('a stamp that disagrees with the cache name is refused',
    [write('mismatch', `<!DOCTYPE html><html><head><meta name="build" content="v0000000"></head><body></body></html>`), '--require-stamp'],
    'build stamp says v0000000 but the service worker cache name is', 1);
  case_('a stamped page whose stamp matches its cache name passes',
    [write('good', `<!DOCTYPE html><html><head>${good}<script>var ok = 1;</script></head><body></body></html>`), '--require-stamp'],
    'VERDICT PASS [page-integrity]', 0);
  if (bad) { console.error(`page-integrity self-test: ${bad} of 4 cases wrong`); process.exit(1); }
  console.log('page-integrity self-test: 4 of 4 cases behave');
  process.exit(0);
}

const app = process.argv[2] || 'prism/desk-src/app';
const prevTag = process.argv[3] || '';
const html = fs.readFileSync(path.join(app, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(app, 'sw.js'), 'utf8');

let failed = 0;

/* 0. The document starts with its doctype, and nothing else comes before it.
 *
 * Why this is a check and not a style note: on 10 Dec the live PRISM page opened with 512 bytes of raw
 * CSS. Two @font-face rules had been prepended above <!DOCTYPE html>, and text before a doctype is not a
 * doctype - the doctype was ignored, the page ran in quirks mode, and those 512 bytes rendered as the
 * first thing on the screen, above the app's own toolbar. Every other check here read the page's content
 * and none of them read the page's first byte, so the gate called a broken document PASS.
 *
 * The rule is about position, not about the doctype's spelling: browsers accept a doctype with any case,
 * and the thing that broke was a prefix, not a variant. So the assertion is that the first thing in the
 * file that is not whitespace is a doctype, and that it is at byte 0 once a leading BOM is allowed for.
 * Anything before it - a comment, a newline-free rule, an XML prolog - fails, because anything before it
 * is either rendered as text or is a parse error, and both are how this page looked wrong for an hour.
 */
{
  const lead = html.replace(/^\uFEFF/, '');
  const firstText = lead.search(/\S/);
  if (firstText === -1) {
    console.error('FAIL: index.html is empty or whitespace only');
    failed++;
  } else {
    const head = lead.slice(firstText, firstText + 15);
    if (!/^<!doctype html>/i.test(head)) {
      const line = lead.slice(0, firstText + 80).split('\n')[0];
      console.error(`FAIL: the page does not start with <!DOCTYPE html>; the first thing in it is ${JSON.stringify(line.slice(0, 80))}`);
      console.error('FAIL: content before the doctype is not a doctype - the page runs in quirks mode and that content renders as body text');
      failed++;
    } else {
      if (firstText !== 0) {
        console.error(`FAIL: ${firstText} byte(s) of whitespace precede <!DOCTYPE html>`);
        failed++;
      }
      console.log('doctype: first bytes of the document, nothing before it');
    }
  }
}

const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
  .filter((m) => !/\bsrc=/.test(m[1]) && !/type="text\/plain"/.test(m[1]))
  .map((m) => m[2])
  .filter((s) => s.trim());
let bad = 0;
for (const [i, source] of scripts.entries()) {
  try { new vm.Script(source, { filename: `inline-${i}.js` }); }
  catch (e) { bad++; console.error(`FAIL inline script ${i}: ${e.message}`); }
}
if (bad) failed++;
console.log(`inline scripts: ${scripts.length} compiled, ${bad} broken`);

/* The id's shape lives in tools/release/read-build-id.mjs, not in a pattern here: this file read the cache
   name as vNNN and reported a v92be51a build as disagreeing with a cache name that in fact matched. */
/* The product's own field, from products.json: this runs on PRISM's tree today (prism-mirror-deploy.sh,
   prism-page-integrity.yml, pre-push-consistency.sh all pass prism/desk-src/app), but the reader no longer
   assumes PRISM, so pointing it at another product reads that product's field instead of reporting that a
   healthy tree carries no build id. */
const swId = idFromSw(sw, 'prism');
if (!swId) { console.error('FAIL: the service worker carries no line matching products.json prism web.build.regex'); failed++; }
else console.log(`service worker cache: v${swId.replace(/^v/, '')}`);
/* The build stamp: the source tree must carry the placeholder, so nobody can hardcode a number that drifts
   the first time the cache name moves; a directory about to be deployed must carry the build it is. */
{
  const page = fs.readFileSync(path.join(app, 'index.html'), 'utf8');
  const stamp = /<meta name="build" content="([^"]*)">/.exec(page);
  const requireStamp = process.argv.includes('--require-stamp');
  if (!stamp) {
    console.error('FAIL: index.html carries no <meta name="build"> with a build id in it - a browser cannot say which build it holds');
    failed++;
  } else if (requireStamp && swId && stamp[1] !== swId) {
    console.error(`FAIL: build stamp says ${stamp[1]} but the service worker cache name is ${swId}`);
    failed++;
  } else if (!requireStamp && stamp[1] !== 'unstamped') {
    console.error(`FAIL: the source tree carries build ${stamp[1]}; it must carry the placeholder "unstamped" and be stamped at build time`);
    failed++;
  } else console.log(`build stamp: ${stamp[1]}${requireStamp ? ' (required to match the cache name)' : ' (placeholder, stamped at build time)'}`);
}

if (prevTag && swId) {
  const man = `/tmp/prev-payload-manifest.json`;
  if (fs.existsSync(man)) {
    const prev = JSON.parse(fs.readFileSync(man, 'utf8'));
    const prevBuild = String(prev.web_build || '').replace(/^v/, '');
    const now = swId.replace(/^v/, '');
    /* A content id is a hash, so "newer" cannot be asked of it. What a deploy must not do is keep the
       cache name it had last time, because then the old cache is never invalidated for anyone who
       already has the app - the quiet version of shipping nothing. The numeric comparison stays for the
       payloads released before the id became a hash, where a number is what there is. */
    const numeric = /^\d+$/.test(prevBuild) && /^\d+$/.test(now);
    if (prevBuild && numeric && Number(now) <= Number(prevBuild)) {
      console.error(`FAIL: cache name v${now} is not newer than the last released payload's v${prevBuild} - a deploy would not invalidate the old cache`);
      failed++;
    } else if (prevBuild && !numeric && now === prevBuild) {
      console.error(`FAIL: cache name v${now} is the last released payload's own id - a deploy that keeps the cache name does not invalidate the old cache`);
      failed++;
    } else if (prevBuild) {
      console.log(`cache name moved from v${prevBuild} to v${now}${numeric ? '' : ' (content ids: what matters is that it moved)'}`);
    }
  } else console.log(`note: ${man} not present, skipped the comparison against ${prevTag}`);
}

console.log(failed ? 'VERDICT FAIL [page-integrity]' : 'VERDICT PASS [page-integrity]');
process.exit(failed ? 1 : 0);
