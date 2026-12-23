#!/usr/bin/env node
/* A number that moved without the tool that moves everything it reaches.
 *
 * tools/release/bump-version.mjs runs the product's rebuild list, stamps the web tree, regenerates every
 * generated copy and refuses if they still disagree. It is right, and on 2026-12-23 nothing routed through
 * it: 2.2.87 and 2.2.88 were written into sentrix-desk-src/package.json by hand, the tree whose build id is
 * derived from that number was never regenerated, and the trap was caught downstream as a stale ident-web -
 * a red on every lane's push, hours later, in a check that then needed a bypass.
 *
 * So this asks the narrow question at the commit that makes the mistake: a commit that changes a product's
 * version authority must carry, in the same commit, a change under the tree that number derives into. It
 * names bump-version.mjs in the refusal, because the tool is the fix and the message is where a lane learns
 * that.
 *
 * Usage: node tools/release/version-with-copies.mjs [--base <ref>] [--quiet]
 * Exit:  0 every version change travelled with its tree, 1 one did not, 3 could not look.
 */
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const quiet = argv.includes('--quiet');

const git = (args) => execFileSync('git', args, { encoding: 'utf8', stdio: 'pipe' });

/* --self-test proves both directions on a throwaway repository: a bump that left the tree behind is
   refused, and the same bump carrying the tree passes. A check that has never refused anything is a check
   nobody has tested. */
if (argv.includes('--self-test')) {
  const os = fs.mkdtempSync('/tmp/vwc-');
  const run = (cwd, args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: 'pipe' });
  const write = (p, s) => { fs.mkdirSync(p.split('/').slice(0, -1).join('/') || '.', { recursive: true }); fs.writeFileSync(p, s); };
  let failed = 0;
  const caseIt = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} self-test: ${name}${ok ? '' : ' -> ' + detail}`); if (!ok) failed += 1; };

  const repo = os + '/r';
  fs.mkdirSync(repo, { recursive: true });
  run(repo, ['init', '-q']);
  run(repo, ['config', 'user.email', 't@t']); run(repo, ['config', 'user.name', 't']);
  write(repo + '/tools/release/products.json', JSON.stringify({ demo: { version_from: 'pkg/package.json', bump: { stamp: 'web', rebuild: [] } } }, null, 2));
  write(repo + '/pkg/package.json', JSON.stringify({ version: '1.0.0' }, null, 2));
  write(repo + '/web/version.json', JSON.stringify({ version: '1.0.0' }, null, 2));
  run(repo, ['add', '-A']); run(repo, ['commit', '-qm', 'base']);
  const base = run(repo, ['rev-parse', 'HEAD']).trim();

  write(repo + '/pkg/package.json', JSON.stringify({ version: '1.0.1' }, null, 2));
  run(repo, ['add', '-A']); run(repo, ['commit', '-qm', 'the number alone']);
  const alone = run(repo, ['rev-parse', 'HEAD']).trim();

  const call = (b) => {
    try { return { code: 0, out: execFileSync(process.execPath, [new URL(import.meta.url).pathname, '--base', b], { cwd: repo, encoding: 'utf8', stdio: 'pipe' }) }; }
    catch (e) { return { code: e.status == null ? -1 : e.status, out: String(e.stderr || '') + String(e.stdout || '') }; }
  };
  const bad = call(base);
  caseIt('a version change without its tree is refused', bad.code === 1, `exit ${bad.code}: ${bad.out.split('\n')[0]}`);
  caseIt('and the refusal names the tool', /bump-version\.mjs/.test(bad.out), bad.out.split('\n').slice(0, 3).join(' | '));
  caseIt('and the commit it names', /the number alone/.test(bad.out), bad.out.split('\n').slice(0, 3).join(' | '));

  write(repo + '/pkg/package.json', JSON.stringify({ version: '1.0.2' }, null, 2));
  write(repo + '/web/version.json', JSON.stringify({ version: '1.0.2' }, null, 2));
  run(repo, ['add', '-A']); run(repo, ['commit', '-qm', 'the number and its tree']);
  const good = call(alone);
  caseIt('a version change that carries its tree passes', good.code === 0, `exit ${good.code}: ${good.out.split('\n')[0]}`);

  /* AND A NUMBER THAT DOES NOT REACH ITS TREE IS NOT A MISSING COPY: a product whose stamp tree carries no
     version string has nothing to regenerate, so the rule must not demand a change there. */
  write(repo + '/pkg2/package.json', JSON.stringify({ version: '9.0.0' }, null, 2));
  write(repo + '/plain/index.html', '<p>no number here</p>');
  write(repo + '/tools/release/products.json', JSON.stringify({
    demo: { version_from: 'pkg/package.json', bump: { stamp: 'web', rebuild: [] } },
    plain: { version_from: 'pkg2/package.json', bump: { stamp: 'plain', rebuild: [] } },
  }, null, 2));
  run(repo, ['add', '-A']); run(repo, ['commit', '-qm', 'a second product whose tree carries no number']);
  const before2 = run(repo, ['rev-parse', 'HEAD']).trim();
  write(repo + '/pkg2/package.json', JSON.stringify({ version: '9.0.1' }, null, 2));
  run(repo, ['add', '-A']); run(repo, ['commit', '-qm', 'the number that reaches nothing']);
  const none = call(before2);
  caseIt('a number whose tree carries no version passes', none.code === 0, `exit ${none.code}: ${none.out.split('\n')[0]}`);
  fs.rmSync(os, { recursive: true, force: true });
  process.exit(failed ? 1 : 0);
}

const base = opt('base', 'origin/main');
let products;
try { products = JSON.parse(fs.readFileSync('tools/release/products.json', 'utf8')); } catch (e) {
  console.error(`COULD-NOT-RUN: tools/release/products.json is unreadable (${e.message})`); process.exit(3);
}
let commits;
try { commits = git(['log', '--format=%H%x09%s', '--reverse', `${base}..HEAD`]).split('\n').filter(Boolean); } catch (e) {
  console.error(`COULD-NOT-RUN: git could not list ${base}..HEAD (${String(e.message).split('\n')[0]})`); process.exit(3);
}

const versionAt = (rev, path) => {
  try { return JSON.parse(git(['show', `${rev}:${path}`])).version; } catch { return null; }
};

let bad = 0, looked = 0;
for (const line of commits) {
  const [sha, ...rest] = line.split('\t');
  const subject = rest.join('\t');
  let files;
  try { files = git(['show', '--name-only', '--format=', sha]).split('\n').filter(Boolean); } catch { continue; }
  for (const [name, p] of Object.entries(products)) {
    const from = p && p.version_from;
    const stamp = p && p.bump && p.bump.stamp;
    if (!from || !stamp) continue;
    const before = versionAt(`${sha}^`, from), after = versionAt(sha, from);
    if (!after || before === after) continue;
    /* A NUMBER DOES NOT REACH EVERY TREE. cortex's stamp tree carries no version string at all, so a commit
       that moves 5.162.23 -> 5.162.24 has nothing to regenerate there and requiring a change would be a red
       about a copy that does not exist. The question is asked of the bytes: does the tree carry the new
       number anywhere at this commit? If it does not, this product's number does not reach it. */
    let reaches = false;
    /* Asked of the bytes BEFORE the commit: a tree that carried the old number carries the number, so the
       bump had to regenerate it. A tree that carried no version at all (cortex's public tree is one) has
       nothing to regenerate, and demanding a change there would be a red about a copy that does not exist. */
    try { reaches = git(['grep', '-q', '-F', '--', String(before), `${sha}^`, '--', stamp]).length >= 0; } catch { reaches = false; }
    if (!reaches) { if (!quiet) console.log(`skip ${name}: ${sha.slice(0, 9)} moved ${before} -> ${after}, and ${stamp}/ never carried ${before}, so the number does not reach that tree`); continue; }
    looked += 1;
    const carried = files.some((f) => f === stamp || f.startsWith(stamp.replace(/\/$/, '') + '/'));
    if (!carried) {
      bad += 1;
      console.log(`FAIL ${name}: ${sha.slice(0, 9)} "${subject}" moved ${from} ${before} -> ${after} and changed nothing under ${stamp}/ in the same commit`);
      console.log(`     run: node tools/release/bump-version.mjs --product ${name} --to ${after}`);
    } else if (!quiet) {
      console.log(`ok   ${name}: ${sha.slice(0, 9)} moved ${before} -> ${after} and carried ${stamp}/`);
    }
  }
}
if (bad) { console.log(`FAIL: ${bad} version change(s) left the tree that derives from them behind - the number and its tree move in one command, not two commits`); process.exit(1); }
console.log(`version-with-copies: ${looked} version change(s) in ${base}..HEAD, every one carried its tree`);
process.exit(0);
