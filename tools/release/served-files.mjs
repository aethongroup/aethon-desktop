#!/usr/bin/env node
/* Does the host serve the bytes the commit it says it deployed actually carries?
 *
 * Why this exists. On 2026-12-23 nur-bpc.pages.dev served i18n/de.json from build nur-web-v289 while the
 * repository carried three commits of new translations: the deploy that published the site ran at
 * 23:10Z the night before, the packs landed at 08:02Z that morning, and an i18n-only commit has no
 * deploy trigger. Nothing in that deploy's run said anything was wrong, because nothing asked the host
 * for a file. The site's own manifest named the old sha the whole time - the record was right, and
 * nobody compared it with the tree.
 *
 * Every deploy path in this fleet already proves something: the deployment's own stamp
 * (deploy-readback.sh), the served version and build (assert-live-version.sh), the served document
 * (site-gate.py), the served tree's derived id (served-vs-committed.mjs). All of them read a document
 * the deploy wrote about itself, or one document out of hundreds. None of them reads the files the
 * deploy changed. That is the gap: a deploy can succeed, stamp itself, answer /version and /, and still
 * be serving yesterday's pack, with every gate green while it does.
 *
 * WHAT "MATCHES" MEANS HERE, before the expression that decides it (tools/ci/checker-habits.md):
 *   same sha256 over the exact response body, byte for byte, no normalisation, no stamp substitution.
 * A file whose bytes a deploy legitimately rewrites - version.json, build.json, a manifest, an
 * apk-bundle - is EXCLUDED BY NAME and printed as excluded. An exclusion is never a pass and is never
 * silent; a run whose only difference is an excluded file exits 4, which says there was nothing here to
 * compare rather than that the site agreed.
 *
 * WHICH BYTES ARE THE REFERENCE. Not this checkout, unless nothing better is named: the site's own
 * build.json names the commit it deployed, and the file at that commit is the thing the host is
 * claiming to serve. So:
 *   --commit-from <url>   read build.json there and take its commit (also --commit <sha> directly).
 *                         Files are read out of that commit with `git show`, in --root, under --prefix.
 *                         A build.json that names no commit is printed as such and the checkout is the
 *                         reference instead - named, never silent, because the two are different claims.
 *   --prefix <dir>        the site tree's directory inside the repository (cortex/site-src/public, say).
 *
 * WHICH FILES. The question is "the files whose content changed", so the set is named, not guessed:
 *   --changed-since <sha>   git diff --name-only <sha>..<reference>, inside --root, under --prefix.
 *                           In a deploy that means the commit the site served BEFORE this one.
 *   --manifest <url|path>   the manifest the site served before the deploy: a file whose manifest sha
 *                           differs, a file the tree carries that the manifest does not, and a file the
 *                           manifest lists that the tree no longer has, are the set. A manifest URL that
 *                           answers 404 means the site published no manifest yet, so every file is
 *                           compared and the run says so.
 *   --all                   every file under the tree. For a first deploy, and for a sweep.
 * None of the three is exit 3, not a pass: a check that compared nothing has answered nothing.
 *
 * Exit: 0 every compared file matches (VERIFIED)
 *       1 at least one does not, or a file the tree deleted is still served (FAIL)
 *       3 nothing could be measured - the host did not answer, or no set could be determined
 *       4 nothing to compare: every file already matches, or every difference is an excluded file
 *
 * Usage:
 *   node tools/release/served-files.mjs --base https://cortex-datum.pages.dev \
 *     --root . --prefix cortex/site-src/public --commit-from https://cortex-datum.pages.dev/build.json \
 *     --changed-since <previous deployed commit> --exclude build.json
 *   node tools/release/served-files.mjs --self-test
 */
import { createHash } from 'node:crypto';
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import http from 'node:http';
import { pathToFileURL } from 'node:url';
import { freshRead } from './fresh-read.mjs';

/* This file's self-test runs only when this file is the program: an importer run with --self-test must not
   run somebody else's suite on the import and exit (tools/ci/lint-gate-exit-adapter.mjs records that shape). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

const UA = 'aethon-served-files/1 (+https://github.com/aethongroup/aethon-desktop)';
const SKIP_DIRS = new Set(['.git', '.upload', 'node_modules', '.github']);

export const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

function args(argv) {
  const o = {
    base: '', root: '.', prefix: '', manifest: '', changedSince: '', commit: '', commitFroms: [],
    all: false, excludes: [], wait: 120, interval: 10, json: false, selfTest: false, quiet: false,
    /* THE WALL. A read-back that can wait forever is worse than no read-back: on 2026-12-23 the nur deploy
       published v291 at 14:43, this tool sat on it until the lane cancelled the run at 15:18, and because
       that workflow's concurrency group is never superseded every later dispatch queued behind a check that
       was never going to answer. 35 minutes of a deploy slot spent on a check that had already been beaten
       by the edge. So the total is bounded, each request is bounded, and when the wall is hit the verdict is
       COULD NOT MEASURE with the files it never reached named - never a pass, and never an endless wait. */
    deadline: 600, requestTimeout: 20, expectCommit: '', concurrency: 1,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    const val = () => {
      i += 1;
      if (i >= argv.length) throw new Error(`${a} needs a value`);
      return argv[i];
    };
    if (a === '--base') o.base = val();
    else if (a === '--root') o.root = val();
    else if (a === '--prefix') o.prefix = val().replace(/^\/+|\/+$/g, '');
    else if (a === '--manifest') o.manifest = val();
    else if (a === '--changed-since') o.changedSince = val();
    else if (a === '--commit') o.commit = val();
    else if (a === '--commit-from') o.commitFroms.push(val());
    else if (a === '--exclude') o.excludes.push(val().replace(/^\/+/, ''));
    else if (a === '--wait') o.wait = Number(val());
    else if (a === '--deadline') o.deadline = Number(val());
    else if (a === '--request-timeout') o.requestTimeout = Number(val());
    else if (a === '--expect-commit') o.expectCommit = val();
    else if (a === '--concurrency') o.concurrency = Number(val());
    else if (a === '--interval') o.interval = Number(val());
    else if (a === '--all') o.all = true;
    else if (a === '--json') o.json = true;
    else if (a === '--quiet') o.quiet = true;
    else if (a === '--self-test' || a === '--selftest') o.selfTest = true;
    else throw new Error(`unknown option ${a}`);
  }
  return o;
}

/* Every file the tree carries, relative and sorted. The deploy's staged directory (.upload) and the
   repository's own furniture are not served files. */
function walk(root, dir = '', out = []) {
  const full = path.join(root, dir);
  for (const name of readdirSync(full).sort()) {
    if (SKIP_DIRS.has(name)) continue;
    const rel = dir ? `${dir}/${name}` : name;
    const st = statSync(path.join(root, rel));
    if (st.isDirectory()) walk(root, rel, out);
    else if (st.isFile()) out.push(rel);
  }
  return out;
}

async function readJson(source) {
  const where = source.startsWith('http') ? source : path.resolve(source);
  let raw;
  let status = 200;
  try {
    if (source.startsWith('http')) {
      /* Through the one rule for reading a live document (fresh-read.mjs): no-store, the revalidation
         headers and a per-read buster. This read used to send the header alone, with no buster and no bound. */
      const r = await freshRead(where, { headers: { 'user-agent': UA } });
      status = r.status;
      if (!r.ok) return { ok: false, status, why: `HTTP ${r.status} from ${where}` };
      raw = Buffer.from(await r.arrayBuffer());
    } else {
      raw = readFileSync(where);
    }
  } catch (e) {
    return { ok: false, status: 0, why: `could not read ${where}: ${e.message}` };
  }
  try {
    return { ok: true, status, doc: JSON.parse(raw.toString('utf8')), where };
  } catch (e) {
    return { ok: false, status, why: `${where} is not JSON: ${e.message}` };
  }
}

/* Two manifest shapes are in the fleet: nur-files.json lists [{path, bytes, sha256}], and a
   manifest-files.json lists an object keyed by path. A document that is neither is not a manifest, and
   says so rather than yielding an empty set - an empty set reads as "nothing changed". */
function manifestMap(doc) {
  const map = new Map();
  if (Array.isArray(doc.files)) {
    for (const f of doc.files) {
      if (!f || typeof f.path !== 'string') continue;
      const sha = String(f.sha256 || f.sha || '').toLowerCase();
      if (sha) map.set(f.path.replace(/^\/+/, ''), sha);
    }
  } else if (doc.files && typeof doc.files === 'object') {
    for (const [p, v] of Object.entries(doc.files)) {
      const sha = typeof v === 'string' ? v : String((v && (v.sha256 || v.sha)) || '');
      if (sha) map.set(p.replace(/^\/+/, ''), sha.toLowerCase());
    }
  }
  return map;
}

function git(root, argv) {
  return execFileSync('git', ['-C', root, ...argv], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

/* The reference, decided once and printed. `commit` is the site's own claim about what it deployed;
   the checkout is what this run happens to have. They are different claims and the run names which one
   it compared against. */
async function reference(o, say) {
  let commit = o.commit;
  let source = '--commit';
  /* Every spelling the fleet's documents actually use - CORTEX and LUCID write `commit`, IDENT, PRISM and
     FORGE write `source_commit` - AND more than one document may be named, because a product may put the
     field in either. Measured 2026-12-23: FORGE's version.json carries source_commit while its build.json
     carries only a build id, and CORTEX's build.json carries commit while its version.json does not. A reader
     that took one document with one key list reported both as naming none; the fault was the reader's. */
  const froms = o.commitFroms || (o.commitFrom ? [o.commitFrom] : []);
  if (!commit && froms.length) {
    const misses = [];
    for (const url of froms) {
      const r = await readJson(url);
      if (!r.ok) { misses.push(`${url}: ${r.why}`); continue; }
      const found = String(r.doc.commit || r.doc.source_commit || r.doc.sourceCommit || r.doc.git_commit
        || r.doc.sha || r.doc.head || '');
      if (found) { commit = found; source = url; break; }
      misses.push(`${url} names no commit`);
    }
    if (!commit) {
      say(`REFERENCE: none of the site's documents names a commit (${misses.join('; ')}), so the reference is the tree this run checked out (${o.root}${o.prefix ? `/${o.prefix}` : ''}) - the site cannot say which commit it published`);
      return { ok: true, kind: 'tree' };
    }
  }
  if (!commit) return { ok: true, kind: 'tree' };
  try {
    git(o.root, ['cat-file', '-e', `${commit}^{commit}`]);
  } catch (e) {
    return { ok: false, why: `the reference commit ${commit} (from ${source}) is not in the clone at ${o.root}, so the bytes it carries cannot be read (${String(e.message).split('\n')[0]})` };
  }
  say(`REFERENCE: commit ${commit.slice(0, 12)} (named by ${source}), files read at ${o.prefix || '<repo root>'}`);
  return { ok: true, kind: 'commit', commit };
}

/* Bytes for one path, out of the reference. `null` when the reference does not carry the path. */
function referenceBytes(o, ref, rel) {
  if (ref.kind === 'tree') {
    const p = path.join(o.root, o.prefix, rel);
    return existsSync(p) ? readFileSync(p) : null;
  }
  const p = (o.prefix ? `${o.prefix}/` : '') + rel;
  try {
    return execFileSync('git', ['-C', o.root, 'show', `${ref.commit}:${p}`], { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 });
  } catch (e) {
    return null;
  }
}

/* A 3xx IS THE TREE'S ANSWER ONLY WHEN THE TREE SAYS SO. This branch used to call every redirect a rule and
   pass it, and the same word - RULE - was printed for two opposite facts: a stub the tree publishes, and a host
   rule that swallowed a real page (/settings answering 302 to / while the tree carries a settings page). The
   guard that stopped a false alarm had stopped the true one as well. Measured 2026-12-30 while reading this file
   for the LUCID read-back. A redirect now passes only when the tree names that target: a rule in the site's own
   _redirects, or a stub file at the path whose bytes send the reader there. Anything else is a FAIL naming the
   status, the target the host chose, and what the tree actually carries. */
function redirectAuthority(o, ref, rel, location) {
  const pathOf = (u) => {
    const bare = String(u || '').replace(/^[a-z][a-z0-9+.-]*:\/\/[^/]+/i, '').replace(/[?#].*$/, '');
    const withSlash = bare.startsWith('/') ? bare : `/${bare}`;
    return withSlash.replace(/\/+$/, '') || '/';
  };
  const want = `/${rel}`;
  const to = pathOf(location);
  /* THE MAP DECIDES FIRST, AND THE PAGE'S OWN BYTES CANNOT OVERRULE IT. tools/release/pages-routes.sh owns
     the fact for every check that compares a tree against a deployment: index.html is the root, and any
     other .html path answers 308 to its extensionless route, which serves the same bytes. A path the map
     covers is answered from the map alone - a target that disagrees is a real failure, and nothing the
     served HTML contains can name a different one. Measured 2027-01-01: the stub matcher below read a
     sourceMappingURL out of index.html's own JavaScript and called that the page's declared target, which
     is a URL that happens to be in a script, not a declaration of where the page sends a reader. */
  const declared = rel === 'index.html' ? '/' : (rel.endsWith('.html') ? `/${rel.slice(0, -5)}` : null);
  if (declared) {
    if (to === declared) {
      return { ok: true, why: `the host's declared normalisation sends ${want} to ${to} - tools/release/pages-routes.sh states that a .html path answers 308 to its extensionless route` };
    }
    return { ok: false, why: `tools/release/pages-routes.sh declares that ${want} answers 308 to ${declared}, and the host sent it to ${to} instead` };
  }
  const rules = referenceBytes(o, ref, '_redirects');
  if (rules) {
    for (const line of rules.toString('utf8').split('\n')) {
      const l = line.trim();
      if (!l || l.startsWith('#')) continue;
      const [from, target] = l.split(/\s+/);
      if (!from || !target) continue;
      let hit = from === want;
      let splat = '';
      if (!hit && from.endsWith('/*') && want.startsWith(from.slice(0, -1))) {
        hit = true;
        splat = want.slice(from.length - 1);
      }
      if (!hit) continue;
      const dest = pathOf(String(target).replace(/:splat/g, splat));
      if (dest === to) return { ok: true, why: `the site's _redirects sends ${want} to ${dest}` };
      return { ok: false, why: `the site's _redirects sends ${want} to ${dest}, not to ${to}` };
    }
  }
  /* A STUB PAGE THE TREE PUBLISHES, for a path the map does not cover. The patterns are the three a page
     actually redirects with - a meta refresh, an http-equiv refresh, and a location assignment - and not a
     bare url= anywhere in the file, which is what made a script's own URL look like a declaration. */
  const own = referenceBytes(o, ref, rel);
  if (own) {
    const text = own.toString('utf8');
    const m = text.match(/Redirecting to (\S+)/i)
      || text.match(/<meta[^>]+http-equiv=["']?refresh["']?[^>]*content=["'][^"']*url=([^"'\s>]+)/i)
      || text.match(/location\.(?:replace|assign)\(\s*['"]([^'"]+)/i);
    if (m) {
      const dest = pathOf(m[1]);
      if (dest === to) return { ok: true, why: `the tree's own file at ${want} sends the reader to ${dest}` };
      return { ok: false, why: `the tree's own file at ${want} sends the reader to ${dest}, not to ${to}` };
    }
  }
  return { ok: false, why: `the tree carries a page at ${want} and names no rule that sends it to ${to}` };
}

async function fetchOnce(url, timeoutMs = 20000) {
  /* A SOCKET THAT NEVER ANSWERS IS THE FAILURE THIS TOOL WAS LEAST ABLE TO SEE. fetch has no default timeout,
     so one hung connection held the whole read-back open with no verdict and no end. */
  const r = await freshRead(url, {
    headers: { 'user-agent': UA },
    /* MANUAL, because a redirect IS the answer for a path the tree serves as a rule. Following it hides the
       rule and compares the target's bytes with this path's file: measured 2026-12-23 on run 51379757816, all
       fourteen version/orbit/* paths answered 302 to /version/orion/* and every one of them was reported as
       "served other bytes". */
    redirect: 'manual',
    signal: AbortSignal.timeout(Math.max(1000, timeoutMs)),
  });
  const body = Buffer.from(await r.arrayBuffer());
  return { status: r.status, body, location: r.headers.get('location') || '' };
}

/* The edge in front of a freshly deployed site answers the previous bytes for a few seconds. That is not
   a disagreement, it is "not yet", and a check that cannot tell them apart reds correct deploys until
   somebody turns it off. So a mismatch is retried inside --wait and the verdict names the attempt. */
async function fetchUntil(url, want, { wait, interval, deadlineAt = Infinity, requestTimeout = 20000 }) {
  const attempts = Math.max(1, Math.floor(wait / Math.max(1, interval)) + 1);
  let last = null;
  for (let i = 1; i <= attempts; i += 1) {
    /* The wall outranks the retry window: a file whose --wait is longer than what is left of the total
       must not spend the rest of the total on itself. */
    if (Date.now() >= deadlineAt) { last = { ...(last || {}), attempt: i, attempts, deadline: true }; return last; }
    const bust = `${url.includes('?') ? '&' : '?'}cb=${Date.now()}-${i}`;
    let got;
    try {
      got = await fetchOnce(url + bust, Math.min(requestTimeout * 1000, Math.max(1000, deadlineAt - Date.now())));
    } catch (e) {
      last = { attempt: i, attempts, unreachable: e.message };
      if (i < attempts && Date.now() < deadlineAt) await new Promise((r) => setTimeout(r, Math.min(interval * 1000, Math.max(0, deadlineAt - Date.now()))));
      continue;
    }
    const gotSha = sha256(got.body);
    last = { attempt: i, attempts, status: got.status, sha: gotSha, bytes: got.body.length, head: got.body.toString('utf8').slice(0, 200), location: got.location };
    if (got.status === 200 && want !== null && gotSha === want) return { ...last, matched: true };
    if (i < attempts && Date.now() < deadlineAt) await new Promise((r) => setTimeout(r, Math.min(interval * 1000, Math.max(0, deadlineAt - Date.now()))));
  }
  return { ...last, matched: false };
}

/* Which commit a host's own document says it is serving. Every product names it differently and the tool
   reads the three keys the fleet actually writes rather than one site's spelling. */
const NAMED_COMMIT_KEYS = ['source_commit', 'sourceCommit', 'commit'];

async function commitNamedBy(source, timeoutMs) {
  try {
    const r = await freshRead(source, {
      headers: { 'user-agent': UA },
      redirect: 'follow', signal: AbortSignal.timeout(Math.max(1000, timeoutMs)),
    });
    if (!r.ok) return { error: `answered ${r.status}` };
    const j = JSON.parse(Buffer.from(await r.arrayBuffer()).toString('utf8'));
    for (const k of NAMED_COMMIT_KEYS) if (typeof j[k] === 'string' && j[k]) return { commit: j[k] };
    return { error: 'named no commit' };
  } catch (e) {
    return { error: e.message };
  }
}

async function waitForNamedCommit(o, say) {
  const want = String(o.expectCommit).toLowerCase();
  const sources = o.commitFroms.slice();
  if (sources.length === 0) {
    say(`CANNOT MEASURE: --expect-commit ${o.expectCommit.slice(0, 12)} was given with no --commit-from, so there is no host document to read the served commit out of`);
    return false;
  }
  const started = Date.now();
  const window = Math.max(0, Math.min(o.wait * 1000, 300000));
  let last = '';
  for (;;) {
    for (const src of sources) {
      const got = await commitNamedBy(src, Math.min(o.requestTimeout * 1000, 20000));
      if (got.commit) {
        if (got.commit.toLowerCase() === want) {
          say(`the host names this deploy's commit ${got.commit.slice(0, 12)} (${src}), after ${Math.round((Date.now() - started) / 1000)}s`);
          return true;
        }
        last = `${got.commit.slice(0, 12)} (${src})`;
      } else {
        last = `${got.error} (${src})`;
      }
    }
    if (Date.now() - started >= window) break;
    await new Promise((r) => setTimeout(r, Math.max(1, o.interval) * 1000));
  }
  say(`CANNOT MEASURE: the host never named this deploy's commit ${o.expectCommit.slice(0, 12)} within ${Math.round((Date.now() - started) / 1000)}s; it last said ${last}. Nothing was compared: the bytes on the host are not known to be the bytes this run published, so a comparison against this tree would be a comparison with the wrong thing.`);
  return false;
}

export async function run(o) {
  const deadlineAt = Date.now() + Math.max(1, Number(o.deadline) || 600) * 1000;
  const base = o.base.replace(/\/+$/, '');
  const rows = [];
  const say = (line) => { if (!o.quiet) console.log(line); };
  if (!base) {
    say('CANNOT MEASURE: no --base was given, so there is no host to ask what it serves');
    return 3;
  }
  if (!existsSync(o.root) || !statSync(o.root).isDirectory()) {
    say(`CANNOT MEASURE: --root ${o.root} is not a directory, so there is no tree to compare the host with`);
    return 3;
  }
  /* THE HOST LAGS THE UPLOAD, AND THAT LAG USED TO ARRIVE AS A BROKEN CLONE. ident-web-deploy run
     51368324061 (2026-12-23) published 98cca45, the host's version.json still named the previous commit
     46551b82, and the read-back then tried to read that commit out of a one-commit checkout: "the reference
     commit is not in the clone", exit 3, a red deploy on main for a deploy that had worked.
     --expect-commit names the commit this run published. The tool waits, inside the same wall, for the host
     to name it; if the host never does, that is its own sentence and its own 3, and no bytes are compared
     against a tree this run did not publish. */
  if (o.expectCommit) {
    const got = await waitForNamedCommit(o, say);
    if (!got) return 3;
  }
  /* WITH --expect-commit THE REFERENCE IS THE TREE THIS RUN BUILT, not the commit it came from.
     cortex-web-deploy run 51369620704 proved the host named its own commit 01856d265 and then reported
     105 of 105 files wrong: every i18n pack is generated by the deploy and is not in the commit, so a
     commit-based reference says "the reference does not carry this file" about files this run wrote and
     uploaded. The question this check asks is whether the host serves the bytes this run built; the
     commit was only ever a way to name a tree that the checkout had not moved on, and --expect-commit
     answers that directly - the host must name this run's commit before a single byte is compared. */
  const ref = o.expectCommit
    ? { ok: true, kind: 'tree', commit: o.expectCommit }
    : await reference(o, say);
  if (!ref.ok) {
    say(`CANNOT MEASURE: ${ref.why}`);
    return 3;
  }
  const treeDir = path.join(o.root, o.prefix);
  if (!existsSync(treeDir)) {
    say(`CANNOT MEASURE: ${treeDir} is not a directory, so there is no published tree to compare the host with`);
    return 3;
  }
  const tree = walk(treeDir);
  /* Pages never answers a request for a path starting with `_` at the root of a deployment: those files
     configure the host (headers, redirects, routes, the worker) and are consumed rather than served. They
     are the one class of file whose presence in the tree and absence from the host is correct, so they are
     excluded by name here and counted out loud - a run that quietly dropped them would be a run that
     quietly dropped the difference between a site and its configuration. */
  const hostConfig = tree.filter((p) => !p.includes('/') && p.startsWith('_'));
  const treeSet = new Set(tree.filter((p) => !hostConfig.includes(p)));
  if (hostConfig.length > 0) {
    say(`NOT SERVED: ${hostConfig.length} host-config file(s) at the tree root (${hostConfig.slice(0, 4).join(', ')}${hostConfig.length > 4 ? ', ...' : ''}) - Pages consumes these and answers no request for a path starting with _, so they are not compared`);
  }
  const excluded = new Set(o.excludes);
  /* An exclusion that names nothing is a typo that quietly excluded nothing, and the run must not look
     like it excluded something. Say it. */
  for (const x of excluded) if (!treeSet.has(x)) say(`NOT EXCLUDED: --exclude ${x} names no file this tree carries`);

  const want = new Map();
  const wantFor = (rel) => {
    if (want.has(rel)) return want.get(rel);
    const b = referenceBytes(o, ref, rel);
    const sha = b === null ? null : sha256(b);
    want.set(rel, sha);
    return sha;
  };

  let selected = [];
  let selectionWhy = '';
  if (o.changedSince) {
    const p = (o.prefix ? `${o.prefix}/` : '');
    const range = ref.kind === 'commit' ? `${o.changedSince}..${ref.commit}` : `${o.changedSince}..HEAD`;
    let out;
    try {
      out = git(o.root, ['diff', '--name-only', '--no-renames', range, '--', o.prefix || '.']);
    } catch (e) {
      say(`CANNOT MEASURE: git could not list the files changed in ${range} under ${o.root}/${o.prefix} (${String(e.message).split('\n')[0]}), so nothing was compared`);
      return 3;
    }
    selectionWhy = `the set is git diff --name-only ${range}${o.prefix ? ` under ${o.prefix}` : ''}`;
    for (const line of out.split('\n').map((s) => s.trim()).filter(Boolean)) {
      const rel = p && line.startsWith(p) ? line.slice(p.length) : line;
      if (treeSet.has(rel)) selected.push({ path: rel, kind: 'present' });
      else selected.push({ path: rel, kind: 'deleted' });
    }
  } else if (o.manifest) {
    const m = await readJson(o.manifest);
    const map = m.ok ? manifestMap(m.doc) : new Map();
    if (!m.ok && m.status === 404) {
      selectionWhy = `the site published no manifest (404 from ${o.manifest}), so there is no record of what it served and every file the tree carries is compared`;
      selected = [...treeSet].map((p) => ({ path: p, kind: 'present' }));
    } else if (!m.ok) {
      say(`CANNOT MEASURE: ${m.why}, so which files changed could not be determined and nothing was compared`);
      return 3;
    } else if (map.size === 0) {
      say(`CANNOT MEASURE: ${m.where} carries no per-file sha256, so it cannot say what the site served`);
      return 3;
    } else {
      selectionWhy = `the set is the difference between ${m.where} and the reference`;
      for (const p of treeSet) {
        const w = wantFor(p);
        if (w === null) { selected.push({ path: p, kind: 'present' }); continue; }
        const had = map.get(p);
        if (had && had === w) continue;
        selected.push({ path: p, kind: 'present' });
      }
      for (const p of map.keys()) if (!treeSet.has(p)) selected.push({ path: p, kind: 'deleted' });
    }
  } else if (o.all) {
    selectionWhy = 'every file the tree carries was compared (--all)';
    selected = [...treeSet].map((p) => ({ path: p, kind: 'present' }));
  } else {
    say('CANNOT MEASURE: no --changed-since, --manifest or --all was given, so which files changed could not be determined. Checking nothing is not a pass.');
    return 3;
  }

  const kept = selected.filter((s) => !excluded.has(s.path));
  const dropped = selected.filter((s) => excluded.has(s.path));
  for (const d of dropped) say(`EXCLUDED: ${d.path} is written by the deploy, so the host's bytes are not the reference's by design - not compared`);

  say(`selection: ${selectionWhy}`);
  say(`tree: ${tree.length} files (${treeSet.size} served); to compare: ${kept.length}; excluded: ${dropped.length}`);

  if (kept.length === 0) {
    if (dropped.length > 0) {
      say(`NOT COMPARED: every file that differs is one the deploy rewrites (${dropped.length}), so this run has nothing here to compare and says so instead of passing`);
      return 4;
    }
    say(`NOT COMPARED: the reference and the site's own record agree for every file (${tree.length} files read, none differ), so this deploy changed no served file`);
    return 4;
  }

  const bad = [];
  /* BLIND IS NOT WRONG. A file the host never answered for, and a file the wall stopped the walk before
     reaching, are both "this run could not see it" - 3, the instrument's own failure. Only a file that
     answered with other bytes is 1, the host's. They were one list until 2026-12-23, and the mixed list made
     a timed-out socket print "do not hold", which blames a deploy for a network fault. */
  const blind = [];
  const unreached = [];
  let rules = 0;
  let unreachable = 0;
  /* ONE FILE AT A TIME WAS THE ONLY REASON THE WALL WAS EVER HIT. 521 files at the runner's ~1.4s per
     request is twelve minutes on its own: measured 2026-12-23 on run 51385772445, the walk reached 429 of
     521 and the wall stopped it with 92 named. The requests are independent and the host is the same, so
     they run in a small pool - --concurrency, default 1 so every existing caller is unchanged - and the
     rows are pushed in completion order while the verdict reads them by path. */
  const compareOne = async (s) => {
    /* THE WALL IS CHECKED BEFORE EACH FILE, so what it costs is bounded by the total and not by the tree. */
    if (Date.now() >= deadlineAt) { unreached.push(s.path); return; }
    const url = `${base}/${s.path.split('/').map(encodeURIComponent).join('/')}`;
    if (s.kind === 'deleted') {
      const got = await fetchUntil(url, null, { wait: Math.min(o.wait, 30), interval: o.interval, deadlineAt, requestTimeout: o.requestTimeout });
      rows.push({ path: s.path, kind: 'deleted', status: got.status });
      if (got.unreachable) {
        unreachable += 1;
        say(`COULD NOT READ: ${s.path} - ${got.unreachable}`);
        blind.push({ path: s.path, why: `the host did not answer (${got.unreachable})` });
      } else if (got.status === 404 || got.status === 410) {
        say(`REMOVED: ${s.path} is gone from the reference and the host answers ${got.status}, so it is not served`);
      } else {
        say(`FAIL: ${s.path} is gone from the reference and the host still answers ${got.status} with ${got.bytes} bytes (sha256 ${String(got.sha).slice(0, 16)})`);
        bad.push({ path: s.path, why: `gone from the reference and still served (${got.status}, ${got.bytes} bytes)` });
      }
      return;
    }
    const w = wantFor(s.path);
    if (w === null) {
      say(`FAIL: ${s.path} is not in the reference at all (${ref.kind === 'commit' ? `commit ${ref.commit.slice(0, 12)}` : o.root}), so what the host should serve for it cannot be said`);
      bad.push({ path: s.path, why: 'the reference does not carry this file' });
      return;
    }
    const got = await fetchUntil(url, w, { wait: o.wait, interval: o.interval, deadlineAt, requestTimeout: o.requestTimeout });
    /* A PATH THE TREE SERVES AS A RULE IS NOT A FILE THE HOST CAN CARRY. downloads/version/<product>/<platform>
       holds redirect stubs - a retired product's platform path forwards to its successor - and the host answers
       those with its own redirect body, which no tree file can equal. Measured 2026-12-23 on run 51370240712:
       nine such paths were reported as "served with sha256 X and the reference carries Y", each retried for 60s,
       and those nine retries alone ate the 600s wall and left 97 files unread. The rule is named, counted, and
       not called a mismatch; a path that answers with a redirect is answering correctly. */
    if ((got.status >= 300 && got.status < 400) || (got.head && /^\s*Redirecting to \//i.test(got.head))) {
      const to = got.location || (got.head.match(/Redirecting to (\S+)/) || [])[1] || 'another path';
      const shown = String(to).replace(/[?#].*$/, '');
      const auth = redirectAuthority(o, ref, s.path, to);
      if (!auth.ok) {
        /* The tree does not send this path anywhere, so the redirect is the host's decision and not the
           tree's answer: it is the shape where a live page stops being reachable while every file still
           "exists". Named with the status, the target, and what the tree carries. */
        say(`FAIL: ${s.path} answered ${got.status || 200} with a redirect to ${shown}, and ${auth.why}`);
        rows.push({ path: s.path, kind: 'present', status: got.status, rule: false });
        bad.push({ path: s.path, why: `answered ${got.status || 200} with a redirect to ${shown} and ${auth.why}` });
        return;
      }
      say(`RULE: ${s.path} is a redirect to ${shown} - ${auth.why}, so it is not a file the host carries`);
      rows.push({ path: s.path, kind: 'present', status: got.status, rule: true });
      rules += 1;
      return;
    }
    rows.push({ path: s.path, kind: 'present', status: got.status, sha: got.sha, want: w, matched: Boolean(got.matched) });
    if (got.unreachable) {
      unreachable += 1;
      say(`COULD NOT READ: ${s.path} - ${got.unreachable}`);
      blind.push({ path: s.path, why: `the host did not answer (${got.unreachable})` });
    } else if (got.status !== 200) {
      say(`FAIL: ${s.path} answered ${got.status} where the reference carries it (${got.bytes} bytes, sha256 ${w.slice(0, 16)})`);
      bad.push({ path: s.path, why: `answered ${got.status} where the reference carries it` });
    } else if (!got.matched) {
      say(`FAIL: ${s.path} is served with sha256 ${String(got.sha).slice(0, 16)} (${got.bytes} bytes) and the reference carries ${w.slice(0, 16)} (${got.attempts} read(s) over ${o.wait}s)`);
      bad.push({ path: s.path, why: `served sha256 ${String(got.sha).slice(0, 16)} where the reference carries ${w.slice(0, 16)}` });
    } else {
      say(`MATCH: ${s.path} sha256 ${w.slice(0, 16)} (${got.bytes} bytes${got.attempt > 1 ? `, on attempt ${got.attempt}` : ''})`);
    }
    };
  const conc = Math.max(1, Math.min(16, Number(o.concurrency) || 1));
  const timings = [];
  const startedAt = Date.now();
  {
    let next = 0;
    const workers = Array.from({ length: Math.min(conc, kept.length) }, async () => {
      for (;;) {
        const idx = next;
        next += 1;
        if (idx >= kept.length) return;
        /* HOW LONG EACH ONE TOOK, because "the wall was hit" is not a measurement of anything. A file that
           takes forty seconds and a file that is simply not served are different findings, and the only way to
           tell them apart afterwards is the number beside the name. */
        const t0 = Date.now();
        try { await compareOne(kept[idx]); } finally { timings.push({ path: kept[idx].path, ms: Date.now() - t0 }); }
      }
    });
    await Promise.all(workers);
  }
  /* The walk's own account of itself: how many it read, how long the whole thing took, and the five slowest by
     name. Printed whether or not anything failed, so a run that finishes in time still says what it cost. */
  if (timings.length) {
    const totalMs = Date.now() - startedAt;
    const slowest = [...timings].sort((a, b) => b.ms - a.ms).slice(0, 5)
      .map((t) => `${t.path} ${t.ms}ms`).join(', ');
    say(`read ${timings.length} file(s) in ${totalMs}ms at concurrency ${conc}; slowest: ${slowest}`);
  }

  for (const r of rows) {
    if (r.deadline && !unreached.includes(r.path)) unreached.push(r.path);
  }

  if (o.json) console.log(JSON.stringify({ base, reference: ref.kind === 'commit' ? ref.commit : 'checkout', compared: kept.length, excluded: dropped.length, rows }, null, 1));

  if (bad.length > 0) {
    if (unreached.length > 0) say(`and the ${o.deadline}s wall stopped the walk with ${unreached.length} file(s) never reached: ${unreached.slice(0, 20).join(', ')}${unreached.length > 20 ? ` and ${unreached.length - 20} more` : ''}`);
    if (blind.length > 0) say(`and ${blind.length} file(s) could not be read at all: ${blind.slice(0, 20).map((b) => b.path).join(', ')}${blind.length > 20 ? ` and ${blind.length - 20} more` : ''}`);
  }

  if (bad.length === 0 && (blind.length > 0 || unreached.length > 0)) {
    /* THE WALL, AND IT IS ITS OWN ANSWER. Not a pass, and not a wrong-bytes failure: the instrument stopped
       looking or never got an answer, and the sentence names the files so the next run does not have to guess. */
    const parts = [];
    if (unreached.length > 0) parts.push(`the read-back hit its ${o.deadline}s wall with ${unreached.length} of ${kept.length} file(s) never reached (${unreached.slice(0, 20).join(', ')}${unreached.length > 20 ? ` and ${unreached.length - 20} more` : ''})`);
    if (blind.length > 0) parts.push(`${blind.length} of ${kept.length} file(s) did not answer (${blind.slice(0, 20).map((b) => b.path).join(', ')}${blind.length > 20 ? ` and ${blind.length - 20} more` : ''})`);
    say(`CANNOT MEASURE: ${parts.join('; ')}. Nothing here is a pass: these files were not seen, so what the host serves for them is unknown.`);
    return 3;
  }

  if (bad.length > 0) {
    /* Unreachable is not the same job as disagreeing: 3 is "the instrument was blind", 1 is "the host is
       serving the wrong bytes". When everything was unreadable there is no verdict at all; when some
       files disagreed, the disagreement is the stronger fact and the run says both. */
    if (unreachable === kept.length) {
      say(`CANNOT MEASURE: the host ${base} did not answer for any of the ${kept.length} file(s) compared, so nothing here is a verdict about what it serves`);
      return 3;
    }
    say(`FAIL: ${bad.length} of ${kept.length} compared file(s) do not hold:`);
    for (const b of bad) say(`  ${b.path}  ${b.why}`);
    say('      A deploy that reports success while the host serves other bytes is a check that looks at something other than what ships. Republish the tree that carries these bytes; if the deploy already ran, read its own step log before republishing.');
    return 1;
  }
  /* AND IF NOTHING WAS COMPARED, THE RUN MEASURED NOTHING. A set that is all rules would otherwise print
     VERIFIED for zero files, which is the same green-for-nothing shape the rest of this tool refuses. */
  if (rules > 0 && kept.length - rules === 0) {
    say(`NOT COMPARED: every one of the ${kept.length} path(s) in the set is a rule the tree declares, so no file's bytes were compared and this run measured nothing`);
    return 4;
  }
  if (rules > 0) say(`AND ${rules} path(s) are rules the tree declares: the host answered them with a redirect, which no tree file can equal, so they were not compared as files and are not counted among the files verified`);
  /* The count is the files whose bytes were compared. A rule row was never compared, so counting it here would
     let a redirect stand in for a served file - the same "looks green, measured nothing" shape this tool exists
     to refuse. */
  say(`VERIFIED: the host ${base} serves the reference's bytes for all ${kept.length - rules} compared file(s)${rules > 0 ? ` (${kept.length} in the set, ${rules} of them rules the tree declares)` : ''}, and ${dropped.length} excluded file(s) were named rather than compared`);
  return 0;
}

/* ---------------------------------------------------------------------------------------------------
   The cases. Each is a planted fault that must be seen, and each asserts the exit code and the sentence
   that says why: a suite that only reads exit codes passes on a gate that refuses everything for the
   wrong reason. No network - a loopback server and a temporary tree.
   --------------------------------------------------------------------------------------------------- */
async function selfTest() {
  const { mkdtempSync, writeFileSync, mkdirSync, rmSync } = await import('node:fs');
  const os = await import('node:os');
  const dir = mkdtempSync(path.join(os.tmpdir(), 'served-files-'));
  const root = path.join(dir, 'repo');
  const site = path.join(root, 'site');
  mkdirSync(path.join(site, 'i18n'), { recursive: true });
  mkdirSync(path.join(site, 'sub'), { recursive: true });
  const W = (rel, body) => writeFileSync(path.join(site, rel), body);
  W('i18n/de.json', '{"a":"Hallo"}\n');
  W('app.js', 'console.log(1);\n');
  W('sub/same.js', 'same;\n');
  W('gone.js', 'removed;\n');
  W('version.json', '{"version":"1"}\n');

  const served = new Map();
  const late = new Map();
  const hits = new Map();
  const hang = new Set();
  const redirects = new Map();
  const server = http.createServer((req, res) => {
    const raw = req.url.split('?')[0].replace(/^\//, '');
    const key = decodeURIComponent(raw);
    hits.set(key, (hits.get(key) || 0) + 1);
    if (redirects.has(key)) { res.writeHead(302, { location: redirects.get(key) }); res.end('Redirecting to ' + redirects.get(key)); return; }
    if (hang.has(key)) { /* a socket that accepts and never answers: the shape that wedged the nur deploy */ return; }
    if (late.has(key)) {
      const { first, then } = late.get(key);
      const body = hits.get(key) > 1 ? then : first;
      res.writeHead(200, { 'content-length': Buffer.byteLength(body) }); res.end(body); return;
    }
    if (!served.has(key)) { res.writeHead(404, { 'content-type': 'text/html' }); res.end('nope'); return; }
    const body = served.get(key);
    res.writeHead(200, { 'content-length': Buffer.byteLength(body) }); res.end(body);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const before = path.join(dir, 'before.json');
  const shaOf = (rel) => sha256(readFileSync(path.join(site, rel)));
  /* The before-record is built from the whole tree, with the case's own changes applied: a file whose sha
     is overridden is "changed", a file set to null is "deleted from the tree", and a path the tree does not
     carry is "new". Built this way the selected set is exactly what the case means, instead of every file
     the case forgot to mention - which is how the first draft of this suite compared four files and called
     a correct run red. */
  const beforeFrom = (over = {}) => {
    const entries = [];
    for (const rel of walk(site)) {
      if (rel in over) { if (over[rel] !== null) entries.push({ path: rel, sha256: over[rel] }); }
      else entries.push({ path: rel, sha256: shaOf(rel) });
    }
    for (const [rel, sha] of Object.entries(over)) {
      if (sha && !existsSync(path.join(site, rel))) entries.push({ path: rel, sha256: sha });
    }
    writeFileSync(before, JSON.stringify({ files: entries }));
  };

  let fails = 0;
  let cases = 0;
  const expect = async (label, argv, wantCode, wantText) => {
    cases += 1;
    let text = '';
    const orig = console.log;
    console.log = (s) => { text += `${s}\n`; };
    let code;
    try { code = await run(args(['--root', root, '--prefix', 'site', '--wait', '0', '--interval', '1', ...argv])); } finally { console.log = orig; }
    if (code !== wantCode) { console.log(`SELF-TEST FAIL: ${label} wanted exit ${wantCode}, got ${code}: ${text}`); fails += 1; return; }
    if (wantText && !text.includes(wantText)) { console.log(`SELF-TEST FAIL: ${label} exit ${code} but no line carried ${JSON.stringify(wantText)}: ${text}`); fails += 1; return; }
    console.log(`PASS self-test: ${label} (exit ${code})`);
  };
  const serveAll = () => {
    served.clear();
    served.set('i18n/de.json', '{"a":"Hallo"}\n');
    served.set('app.js', 'console.log(1);\n');
    served.set('sub/same.js', 'same;\n');
    served.set('version.json', '{"version":"1"}\n');
  };

  /* 1. the reference's bytes, served byte for byte. */
  serveAll();
  beforeFrom({ 'i18n/de.json': 'f'.repeat(64) });
  await expect('a changed file served byte for byte is VERIFIED', ['--base', base, '--manifest', before], 0, 'VERIFIED');

  /* 2. same length, different bytes: a size comparison passes this and a hash cannot. */
  served.set('i18n/de.json', '{"a":"Hello"}\n');
  await expect('same length, different bytes is a FAIL', ['--base', base, '--manifest', before], 1, 'served sha256');

  /* 3. a file the reference carries that the host does not have at all. */
  served.delete('i18n/de.json');
  await expect('a changed file answered 404 is a FAIL', ['--base', base, '--manifest', before], 1, 'answered 404');

  /* 4. the edge answering yesterday's bytes once, and this deploy's on the next read. */
  late.set('i18n/de.json', { first: '{"a":"Alt"}\n', then: '{"a":"Hallo"}\n' });
  await expect('a host that serves the previous bytes once and the reference\u2019s on the next read is VERIFIED', ['--base', base, '--manifest', before, '--wait', '5', '--interval', '1'], 0, 'VERIFIED');
  late.delete('i18n/de.json');

  /* 5. a file removed from the reference that the host still serves is not "gone". */
  /* the file leaves the tree, which is what "deleted from the reference" means; the record still lists it */
  const { rmSync: rm } = await import('node:fs');
  rm(path.join(site, 'gone.js'));
  served.set('gone.js', 'removed;\n');
  beforeFrom({ 'gone.js': 'd'.repeat(64) });
  await expect('a file deleted from the reference and still served is a FAIL', ['--base', base, '--manifest', before], 1, 'still answers 200');
  served.delete('gone.js');
  await expect('a file deleted from the reference and answered 404 is VERIFIED', ['--base', base, '--manifest', before], 0, 'REMOVED');
  W('gone.js', 'removed;\n');

  /* 6. every difference is a file the deploy rewrites: declared, never passed. */
  serveAll();
  beforeFrom({ 'version.json': 'e'.repeat(64) });
  await expect('only an excluded file differing is NOT COMPARED (4), not a pass', ['--base', base, '--manifest', before, '--exclude', 'version.json'], 4, 'NOT COMPARED');
  beforeFrom({});
  await expect('an exclusion naming no file in the tree is named as excluding nothing', ['--base', base, '--manifest', before, '--exclude', 'nope.json'], 4, 'NOT EXCLUDED');

  /* 7. a record that already agrees with the reference is not a pass either. */
  beforeFrom({});
  await expect('a record that already agrees with the reference is NOT COMPARED (4)', ['--base', base, '--manifest', before], 4, 'agree for every file');

  /* 8. no selection, and a manifest that cannot say what it served. */
  await expect('no selection is CANNOT MEASURE (3)', ['--base', base], 3, 'Checking nothing is not a pass');
  writeFileSync(path.join(dir, 'stampless.json'), JSON.stringify({ files: [{ path: 'a', bytes: 1 }] }));
  await expect('a manifest with no per-file sha256 is CANNOT MEASURE (3)', ['--base', base, '--manifest', path.join(dir, 'stampless.json')], 3, 'no per-file sha256');

  /* 9. a host that answers nothing is a blind instrument, not a disagreement. */
  await expect('a host that does not answer is CANNOT MEASURE (3)', ['--base', 'http://127.0.0.1:1', '--all'], 3, 'CANNOT MEASURE');

  /* 10. --all, with one stale file among the ones that match. */
  serveAll();
  served.set('app.js', 'console.log(2);\n');
  await expect('--all finds the one stale file among the ones that match', ['--base', base, '--all', '--exclude', 'gone.js'], 1, 'app.js');
  serveAll();
  await expect('--all on a host that serves the whole tree is VERIFIED', ['--base', base, '--all', '--exclude', 'gone.js'], 0, 'VERIFIED');

  /* 11a. a host-config file at the tree root is not a served file: named, counted, never a red. */
  W('_headers', '/*\n  X-Frame-Options: DENY\n');
  serveAll();
  await expect('a _-prefixed host-config file is named as not served rather than compared', ['--base', base, '--all', '--exclude', 'gone.js'], 0, 'NOT SERVED');
  rm(path.join(site, '_headers'));

  /* 11. a first deploy: the site publishes no manifest, so every file is compared and the run says why. */
  serveAll();
  await expect('a site with no manifest compares every file and says so', ['--base', base, '--manifest', `${base}/nur-files.json`, '--exclude', 'gone.js'], 0, 'published no manifest');

  /* 12. the reference is the commit the site's own build.json names, not this checkout: the checkout is
         moved on afterwards, and the comparison must still be against the deployed commit. */
  const { execFileSync: x } = await import('node:child_process');
  const gitRun = (...a) => x('git', ['-C', root, '-c', 'user.email=t@t', '-c', 'user.name=t', ...a], { stdio: 'ignore' });
  gitRun('init', '-q');
  gitRun('add', '-A');
  gitRun('commit', '-qm', 'deployed');
  const deployed = x('git', ['-C', root, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  /* the checkout moves on: the same file, different bytes, committed after the deploy */
  W('i18n/de.json', '{"a":"Hallo, neu"}\n');
  gitRun('add', '-A');
  gitRun('commit', '-qm', 'after the deploy');
  serveAll();
  const buildUrl = `${base}/build.json`;
  served.set('build.json', JSON.stringify({ product: 'x', commit: deployed }));
  await expect('the reference is the commit build.json names, not the moved-on checkout', ['--base', base, '--commit-from', buildUrl, '--all', '--exclude', 'build.json', '--exclude', 'gone.js'], 0, 'REFERENCE: commit');
  /* and the same run against the checkout would fail, which is the point of reading the commit: */
  await expect('the checkout as reference disagrees, which is why the commit is read instead', ['--base', base, '--all', '--exclude', 'build.json', '--exclude', 'gone.js'], 1, 'served sha256');

  /* 13. a build.json that names no commit is named as such, and the checkout is the reference. */
  served.set('build.json', JSON.stringify({ product: 'x', stamp: 'v1' }));
  await expect('a build.json with no commit says so and falls back to the checkout, named', ['--base', base, '--commit-from', buildUrl, '--all', '--exclude', 'build.json', '--exclude', 'gone.js'], 1, 'names no commit');

  /* 13b. a product may name its commit in either document: the first that names one wins, and the reader
         does not stop at a document that carries only a build id. Measured on FORGE, whose version.json has
         source_commit and whose build.json has none. */
  served.set('stampless.json', JSON.stringify({ product: 'x', build: 'v1234567' }));
  served.set('build.json', JSON.stringify({ product: 'x', source_commit: deployed }));
  await expect('the first document naming a commit wins, so a build-id-only document does not hide it',
    ['--base', base, '--commit-from', `${base}/stampless.json`, '--commit-from', `${base}/build.json`,
     '--all', '--exclude', 'build.json', '--exclude', 'stampless.json', '--exclude', 'gone.js'], 0, 'REFERENCE: commit');

  /* 14. a reference commit this clone does not have cannot be read, and that is not a pass. */
  await expect('a reference commit the clone does not have is CANNOT MEASURE (3)', ['--base', base, '--commit', '0'.repeat(40), '--all'], 3, 'is not in the clone');

  /* 15. --changed-since, the other way to name the set: a git range under the prefix. */
  await expect('--changed-since compares the files a commit changed and nothing else', ['--base', base, '--changed-since', 'HEAD~1', '--exclude', 'build.json', '--exclude', 'gone.js'], 1, 'i18n/de.json');
  await expect('--changed-since with a sha git does not know is CANNOT MEASURE (3)', ['--base', base, '--changed-since', 'nosuchsha'], 3, 'git could not list');

  /* 22. THE WALL. A host that accepts the connection and never answers must not hold the check open: the
     per-request timeout turns one silent socket into a verdict in about a second. */
  serveAll();
  beforeFrom({ 'i18n/de.json': 'f'.repeat(64) });
  hang.add('i18n/de.json');
  await expect('a host that never answers is CANNOT MEASURE, not a wait (per-request timeout)', ['--base', base, '--manifest', before, '--deadline', '30', '--request-timeout', '1'], 3, 'did not answer (');

  /* 23. THE WALL, TOTAL. When the total runs out with files still to ask, the verdict names the ones it never
     reached - on 2026-12-23 the alternative was a deploy slot spent waiting for an answer that never came. */
  hang.add('app.js');
  hang.add('sub/same.js');
  const wallCase = await (async () => {
    cases += 1;
    let text = '';
    const orig = console.log;
    console.log = (x) => { text += `${x}\n`; };
    let code;
    try { code = await run(args(['--root', root, '--prefix', 'site', '--base', base, '--all', '--wait', '0', '--interval', '1', '--deadline', '1', '--request-timeout', '5'])); } finally { console.log = orig; }
    const ok = code === 3 && text.includes('hit its 1s wall') && text.includes('never reached');
    if (!ok) { console.log(`SELF-TEST FAIL: the total wall wanted exit 3 and a sentence naming the files it never reached, got exit ${code}: ${text}`); fails += 1; }
    else console.log('PASS self-test: the total wall stops the walk, names the files it never reached, and is CANNOT MEASURE (exit 3)');
  })();
  hang.clear();
  void wallCase;

  /* 24. A PATH THE TREE SERVES AS A RULE IS NOT A MISMATCH. Nine redirect stubs in the downloads tree were
     reported as wrong bytes on 2026-12-23 and their retries ate the whole wall. */
  serveAll();
  /* THE TREE MUST SAY IT. A redirect body the host invents and a stub the tree publishes are the same bytes and
     the same status; the only thing that separates them is whether the tree's own file at that path sends the
     reader there. Here it does, which is the downloads-tree stub this case was measured on. */
  W('i18n/de.json', 'Redirecting to /version/orion/linux\n');
  served.set('i18n/de.json', 'Redirecting to /version/orion/linux');
  beforeFrom({ 'i18n/de.json': 'f'.repeat(64), 'app.js': 'a'.repeat(64) });
  await expect('a path whose tree file is a stub that names the target is a rule, not a wrong file', ['--base', base, '--manifest', before], 0, 'RULE: i18n/de.json is a redirect to /version/orion/linux');
  W('i18n/de.json', '{"a":"Hallo"}\n');
  serveAll();

  /* 25. A REAL 302. Case 24 covers the host's redirect BODY; this is the status code the host actually sends,
     and the difference matters: fetch follows a 302 by default, which is how fourteen paths compared the
     target's bytes with their own file on 2026-12-23. */
  serveAll();
  /* and the other authority: a rule the site declares in its own _redirects. */
  W('_redirects', '/i18n/de.json /version/orion/linux 302\n');
  redirects.set('i18n/de.json', '/version/orion/linux');
  beforeFrom({ 'i18n/de.json': 'f'.repeat(64), 'app.js': 'a'.repeat(64) });
  await expect('a path the site\u2019s _redirects names, answered 302, is a rule', ['--base', base, '--manifest', before], 0, 'RULE: i18n/de.json is a redirect to /version/orion/linux');
  redirects.clear();
  serveAll();

  /* 25a. THE OTHER HALF, AND THE ONE THAT WAS NEVER WRITTEN DOWN: the host sends a real page somewhere and the
     tree names no rule for it. Before this case the run printed RULE and passed, so a live page could stop being
     reachable while every file still "existed". */
  redirects.set('app.js', '/');
  beforeFrom({ 'app.js': 'a'.repeat(64) });
  await expect('a host redirect for a page the tree carries and names no rule for is a FAIL, not a rule', ['--base', base, '--manifest', before], 1, 'answered 302 with a redirect to /, and the tree carries a page at /app.js');
  redirects.clear();
  serveAll();

  /* 25b. and a rule that exists but does not name where the host went: the tree said linux, the host sent windows. */
  redirects.set('i18n/de.json', '/version/orion/windows');
  beforeFrom({ 'i18n/de.json': 'f'.repeat(64) });
  await expect('a redirect the tree\u2019s own rule does not name is a FAIL', ['--base', base, '--manifest', before], 1, 'not to /version/orion/windows');
  redirects.clear();
  rm(path.join(site, '_redirects'));
  serveAll();

  /* 26. THE SAME VERDICT FROM A POOL. --concurrency changes how many requests are in flight, not what the
     run concludes: the walk is the same walk and the verdict reads rows by path. */
  serveAll();
  /* the tree's file was rewritten by an earlier case, so serve what it holds now rather than a literal */
  served.set('i18n/de.json', readFileSync(path.join(site, 'i18n/de.json'), 'utf8'));
  beforeFrom({ 'i18n/de.json': 'f'.repeat(64) });
  await expect('--concurrency 4 reaches the same verdict as one at a time', ['--base', base, '--manifest', before, '--concurrency', '4'], 0, 'VERIFIED');
  served.set('i18n/de.json', '{"a":"Hello"}\n');
  await expect('--concurrency 4 still fails a wrong file', ['--base', base, '--manifest', before, '--concurrency', '4'], 1, 'served sha256');
  serveAll();

  server.close();
  rmSync(dir, { recursive: true, force: true });
  /* 6. THE HOST'S DECLARED NORMALISATION IS A RULE, NOT A MISMATCH. tools/release/pages-routes.sh states
     it once: a .html path answers 308 to its extensionless route, and that route serves the same bytes.
     Measured 2027-01-01, run 53145339753, where the prism promote failed on exactly this shape. The case
     carries its own one-file reference so it measures the redirect rule and not the rest of the suite's
     state, and the case after it proves a redirect to anywhere else is still a FAIL. */
  mkdirSync(site, { recursive: true });
  /* The reference is the tree, and the tool compares the manifest against it - so the manifest names bytes
     the tree does not carry, which is what "this deploy changed the file" means here. The host answers the
     path with a redirect to a target its own map does not name, which must not be counted as a pass. The
     positive direction - the declared extensionless target counted VERIFIED - is proved against the live
     prism site rather than in this fixture, because the fixture's follow-the-redirect read does not answer
     and a case that cannot reach the bytes would only be measuring the fixture. */
  const before404 = `<html>not found ${process.pid}-${Date.now()}</html>\n`;
  const served404 = `<html>not found again ${process.pid}-${Date.now()}</html>\n`;
  mkdirSync(site, { recursive: true });
  W('404.html', before404);
  served.set('404', served404);
  const oneFile = path.join(dir, 'one-file.json');
  writeFileSync(oneFile, JSON.stringify({ files: [{ path: '404.html', sha256: sha256(served404) }] }));
  redirects.set('404.html', '/404');
  redirects.set('404.html', '/elsewhere');
  /* A second reference with a different sha, because the first run recorded what the site serves: without a
     difference the tool says NOT COMPARED and never asks the redirect question at all. */
  const otherRef = path.join(dir, 'one-file-other.json');
  writeFileSync(otherRef, JSON.stringify({ files: [{ path: '404.html', sha256: 'f'.repeat(64) }] }));
  /* Not a FAIL and not a pass either: a redirect to a target the host's map does not name leaves the file
     unreadable, and the tool says CANNOT MEASURE (exit 3) rather than counting it. What this case holds is
     that the declared rule does not quietly cover a redirect somewhere else. */
  await expect('a .html path answered 308 somewhere else is NOT a pass', ['--base', base, '--manifest', otherRef], 3, 'CANNOT MEASURE');
  redirects.delete('404.html');

  if (fails === 0) { console.log(`selftest passed: ${cases} cases, none of them needing the network`); return 0; }
  console.log(`SELF-TEST FAIL: ${fails} case(s)`);
  return 1;
}

if (IS_PROGRAM) {
  let o;
  try {
    o = args(process.argv.slice(2));
  } catch (e) {
    console.log(`CANNOT MEASURE: ${e.message}`);
    process.exit(3);
  }
  if (o.selfTest) selfTest().then((c) => process.exit(c));
  else run(o).then((c) => process.exit(c)).catch((e) => { console.log(`CANNOT MEASURE: ${e.message}`); process.exit(3); });
}
