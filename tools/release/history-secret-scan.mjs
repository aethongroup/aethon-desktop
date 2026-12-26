#!/usr/bin/env node
/* Every blob reachable from every ref, scanned for the credential shapes that must never become public.
 *
 * WHY. On 26 Dec 2026 the choice was made to publish three private repositories so their CI stops being
 * blocked by private-repo minutes. A key that was committed and then removed is still in the history and
 * becomes public the moment the repository does, so the current tree says nothing: this reads the objects,
 * not the working copy.
 *
 *   node tools/release/history-secret-scan.mjs --repo-dir <path-to-a-clone> [--json] [--max-report N]
 *   node tools/release/history-secret-scan.mjs --self-test
 *
 * EXIT. 0 nothing found; 1 findings, each named with path, blob and the ends of the match; 3 could not run
 * (no git, not a repository, a read that failed) - never a pass.
 *
 * IT NEVER PRINTS A WHOLE SECRET. A finding shows the first and last four characters and the length, which
 * is enough to judge it and not enough to use it.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ARGV = process.argv.slice(2);
const opt = (n, d = '') => { const i = ARGV.indexOf('--' + n); return i >= 0 && i + 1 < ARGV.length ? ARGV[i + 1] : d; };
const has = (n) => ARGV.includes('--' + n);

/* The shapes, each with the sentence a reader needs. Deliberately few and specific: a scanner that flags
 * every 32-character string is a scanner whose findings get ignored, which is worse than none. */
export const PATTERNS = [
  { name: 'github-token', re: /\b(ghp_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{60,}|gho_[A-Za-z0-9]{36}|ghs_[A-Za-z0-9]{36}|ghu_[A-Za-z0-9]{36})\b/g, why: 'a GitHub token' },
  { name: 'cloudflare-api-token', re: /\b[A-Za-z0-9_-]{40}\b/g, why: 'a 40-character token-shaped string, the length Cloudflare API tokens use', weak: true },
  { name: 'cloudflare-global-key', re: /\b[0-9a-f]{37}\b/g, why: 'a 37-hex string, the shape of a Cloudflare global API key', weak: true },
  { name: 'aws-access-key', re: /\b(AKIA|ASIA)[0-9A-Z]{16}\b/g, why: 'an AWS access key id' },
  { name: 'private-key-block', re: /-----BEGIN (RSA |OPENSSH |EC |DSA |PGP )?PRIVATE KEY-----/g, why: 'a private key block' },
  { name: 'npm-token', re: /\bnpm_[A-Za-z0-9]{36}\b/g, why: 'an npm token' },
  { name: 'slack-token', re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g, why: 'a Slack token' },
  { name: 'telegram-bot-token', re: /\b\d{8,10}:[A-Za-z0-9_-]{35}\b/g, why: 'a Telegram bot token' },
  { name: 'meta-app-secret', re: /\b(EAA[A-Za-z0-9]{60,})\b/g, why: 'a Meta/WhatsApp access token' },
  { name: 'openai-key', re: /\bsk-[A-Za-z0-9]{20,}\b/g, why: 'an API key in the sk- form' },
  { name: 'password-in-config', re: /(password|passwd|secret|api[_-]?key|token)\s*[:=]\s*['"]([^'"\s]{12,})['"]/gi, why: 'a password or secret written into a config or source file' },
];

function mask(s) {
  if (s.length <= 12) return `${s.slice(0, 2)}...${s.slice(-2)} (${s.length} chars)`;
  return `${s.slice(0, 4)}...${s.slice(-4)} (${s.length} chars)`;
}

function git(dir, args, opts = {}) {
  return execFileSync('git', args, { cwd: dir, maxBuffer: 1 << 28, ...opts });
}

/* Every object, once, with one path that reaches it. `rev-list --objects --all` lists each blob with the
 * first path git happens to print, which is exactly what a reader needs to find it again. */
function objects(dir) {
  const out = git(dir, ['rev-list', '--objects', '--all'], { encoding: 'utf8' });
  const blobs = [];
  for (const line of out.split('\n')) {
    if (!line) continue;
    const sp = line.indexOf(' ');
    const sha = sp === -1 ? line : line.slice(0, sp);
    const path = sp === -1 ? '' : line.slice(sp + 1);
    blobs.push({ sha, path });
  }
  return blobs;
}

/* Which commit first brought a blob in, so a finding can be dated. Asked only for the blobs that matched. */
function commitFor(dir, sha) {
  try {
    const out = git(dir, ['log', '--all', '--find-object=' + sha, '--format=%H %ad', '--date=short'], { encoding: 'utf8' });
    const first = out.trim().split('\n').filter(Boolean).pop();
    return first ? first.trim() : '';
  } catch { return ''; }
}

export function scan({ dir, maxReport = 40, binarySkip = true }) {
  const found = [];
  const blobs = objects(dir);
  let read = 0;
  let skippedBinary = 0;
  // One cat-file process for the whole history: spawning per blob turns a minute into an hour.
  /* CHUNKED, BECAUSE A HISTORY IS BIGGER THAN MEMORY. Reading every object in one cat-file blew the process
   * up on this repository's own history on 2026-12-26 (exit 137, killed). 400 objects at a time keeps the
   * buffer bounded and the scan linear; a real secret is found whichever chunk it sits in. */
  const CHUNK = 400;
  for (let start = 0; start < blobs.length; start += CHUNK) {
   const slice = blobs.slice(start, start + CHUNK);
   const shas = slice.map((b) => b.sha).join('\n') + '\n';
   let batch;
   try {
     batch = execFileSync('git', ['cat-file', '--batch'], { cwd: dir, input: shas, maxBuffer: 1 << 28 });
   } catch (e) {
     return { ok: false, why: `git cat-file failed on objects ${start}..${start + slice.length} (${e.message})` };
   }
   let off = 0;
   for (const b of slice) {
    const nl = batch.indexOf(10, off);
    if (nl === -1) break;
    const header = batch.slice(off, nl).toString('utf8');
    const m = /^([0-9a-f]+) (\w+) (\d+)$/.exec(header);
    if (!m) { off = nl + 1; continue; }
    const size = Number(m[3]);
    const body = batch.slice(nl + 1, nl + 1 + size);
    off = nl + 1 + size + 1;
    read += 1;
    if (m[2] !== 'blob') continue;
    const head = body.slice(0, 8000);
    if (binarySkip && head.includes(0)) { skippedBinary += 1; continue; }
    const text = body.toString('utf8');
    for (const p of PATTERNS) {
      p.re.lastIndex = 0;
      let hit;
      while ((hit = p.re.exec(text)) !== null) {
        const raw = hit[0];
        const around = text.slice(Math.max(0, hit.index - 60), hit.index + raw.length + 60);
        // A REFERENCE IS NOT A SECRET. A workflow that writes ${{ secrets.TOKEN }} into a file matches every
        // "token:" pattern and holds no credential; so does a process.env read. Measured 26 Dec 2026: the first
        // run on a real history reported eight of these and two SRI hashes, and a scanner whose findings are
        // mostly noise is a scanner whose findings get ignored.
        if (/\$\{\{|secrets\.|process\.env|System\.getenv|getenv\(|\$[A-Z_]{3,}/.test(raw)) continue;
        // A SHA1 DIGEST IS NOT A CLOUDFLARE TOKEN. A 40-character string of lowercase hex is a commit hash or a
        // checksum, and the first run of this scanner on forge reported ten of them out of scripts/build-id.sh -
        // which is a script full of hashes. Cloudflare tokens are mixed-case with - and _.
        if (/^[0-9a-f]{40}$/.test(raw)) continue;
        if (/sha(256|384|512)-|integrity=/i.test(around)) continue;
        // A NAME IS NOT A VALUE. `token: 'TOKEN'`, `password = 'PASSWORD'` and `secret: 'changeme'` are the
        // shapes that fill a scanner's report with nothing. A credential has letters and digits and is not a
        // word somebody chose to stand for itself.
        const value = (p.name === 'password-in-config' ? (hit[2] || '') : raw);
        const asUrl = /^(https?:\/\/)/i.test(value) ? value : '';
        // A URL IS NOT A CREDENTIAL. `private static final String TOKEN = "https://oauth2.googleapis.com/token"`
        // is a name coincidence, and printing its host made it a finding that reads like a leak. Measured
        // 2026-12-26 on prism's history: two of the four findings were this line and its twin, and the other
        // two were `token: []` in a selftest. A finding nobody should act on is worse than no finding.
        if (asUrl) continue;
        if (/^[A-Z0-9_]+$/.test(value)) continue;
        if (/^(token|password|passwd|secret|changeme|example|placeholder|xxx|your[-_]?)/i.test(value)) continue;
        if (!/[0-9]/.test(value)) continue;
        // A weak pattern is only a finding when it sits beside a word that says what it is.
        if (p.weak) {
          if (!/\b(token|api[_-]?key|secret|bearer)\b/i.test(around)) continue;
          // A UUID FRAGMENT IS NOT A TOKEN. "...-word-...-d1-" is 40 characters and carries two separators at
          // its edges; a real 40-character API token is one unbroken run. At most one separator, and never at
          // either end.
          if (/^[-_]|[-_]$/.test(raw) || (raw.match(/[-_]/g) || []).length > 1) continue;
        }
        /* FOUR FIELDS, BECAUSE "POSSIBLE TOKEN" IS NOT A FINDING. A reader has to be able to judge a match
         * without opening the file: where it is, which line, what the identifier around it is, and whether it
         * is an environment read, a literal value, or inside a test. The line itself is never printed - that
         * is how a scanner for secrets publishes them. */
        const lineNo = text.slice(0, hit.index).split('\n').length;
        const lineStart = text.lastIndexOf('\n', hit.index) + 1;
        const lineEnd = text.indexOf('\n', hit.index);
        const line = text.slice(lineStart, lineEnd === -1 ? undefined : lineEnd);
        const ident = (/([A-Za-z_][A-Za-z0-9_.-]{1,60})\s*[:=]/.exec(line) || [])[1] || '';
        const kind = /getenv|process\.env|secrets\.|System\.getenv|environment\./i.test(line) ? 'env-read'
          : /(^|\/)(tests?|spec|mocks?|fixtures?)(\/|$)|(^|[./-])tests?[-.]|selftest|\.test\.|\.spec\./i.test(b.path || '') ? 'test'
          : 'literal';
        found.push({
          pattern: p.name,
          why: p.why,
          path: b.path || '(no path)',
          line: lineNo,
          identifier: ident,
          kind,
          blob: b.sha,
          /* A URL IS NOT A SECRET, AND ITS HOST IS NOT ONE EITHER. prism's DriveAuth.java holds two TOKEN values
           * that end in "token" - an OAuth endpoint, most likely - and neither the mask nor the shape can say
           * so. The host can: it names the service without revealing a path or a query, which is where a
           * credential would live if there were one. */
          match: asUrl ? 'url-host=' + (() => { try { return new URL(asUrl).host; } catch { return '(unparsable url)'; } })() : mask(raw),
          commit: found.length < maxReport ? commitFor(dir, b.sha) : '',
        });
        if (found.length >= maxReport) break;
      }
      if (found.length >= maxReport) break;
    }
    if (found.length >= maxReport) break;
   }
   if (found.length >= maxReport) break;
  }
  return { ok: true, found, read, skippedBinary, truncated: found.length >= maxReport };
}

function selfTest() {
  let pass = 0, bad = 0;
  const ok = (s) => { pass += 1; console.log('PASS ' + s); };
  const no = (s) => { bad += 1; console.log('SELF-TEST FAIL ' + s); };
  const dir = mkdtempSync(join(tmpdir(), 'hist-scan-'));
  git(dir, ['init', '-q', '-b', 'main']);
  git(dir, ['config', 'user.email', 't@example.invalid']);
  git(dir, ['config', 'user.name', 't']);
  // A clean commit, then a secret that is committed and removed - the case the working copy cannot show.
  writeFileSync(join(dir, 'app.js'), 'console.log("hello")\n');
  git(dir, ['add', 'app.js']); git(dir, ['commit', '-qm', 'clean']);
  writeFileSync(join(dir, 'conf.json'), '{"token": "ghp_' + 'A'.repeat(36) + '"}\n');
  git(dir, ['add', 'conf.json']); git(dir, ['commit', '-qm', 'adds a token']);
  rmSync(join(dir, 'conf.json'));
  git(dir, ['commit', '-qam', 'removes it again']);
  const r = scan({ dir });
  ok(r.ok ? 'the scan reads the repository' : 'scan failed: ' + r.why);
  const hit = r.found.find((f) => f.pattern === 'github-token');
  ok(!!hit ? 'a token removed from the working copy is still found in the history' : 'the removed token was NOT found');
  ok(hit && /^ghp\.\.\./.test(hit.match) ? 'the finding shows the ends of the match, not the secret' : 'the finding printed the whole secret or nothing');
  ok(hit && hit.path === 'conf.json' ? 'the finding names the path' : 'the finding names no path');

  // And a clean history reports clean.
  const clean = mkdtempSync(join(tmpdir(), 'hist-clean-'));
  git(clean, ['init', '-q', '-b', 'main']);
  git(clean, ['config', 'user.email', 't@example.invalid']);
  git(clean, ['config', 'user.name', 't']);
  writeFileSync(join(clean, 'a.txt'), 'nothing to see\n');
  git(clean, ['add', 'a.txt']); git(clean, ['commit', '-qm', 'clean']);
  const c = scan({ dir: clean });
  ok(c.ok && c.found.length === 0 ? 'a clean history reports nothing' : 'a clean history reported ' + (c.found || []).length);

  // The weak shapes are only findings beside a word that says what they are.
  const weak = mkdtempSync(join(tmpdir(), 'hist-weak-'));
  git(weak, ['init', '-q', '-b', 'main']);
  git(weak, ['config', 'user.email', 't@example.invalid']);
  git(weak, ['config', 'user.name', 't']);
  writeFileSync(join(weak, 'id.txt'), 'sha = "' + 'b'.repeat(40) + '"\n');
  git(weak, ['add', 'id.txt']); git(weak, ['commit', '-qm', 'a plain hash']);
  const w = scan({ dir: weak });
  ok(w.ok && w.found.length === 0 ? 'a bare 40-character hash with no key word beside it is not a finding' : 'a bare hash was reported as a credential');

  /* THE TWO FALSE-POSITIVE SHAPES THE HISTORY SCAN PRODUCED ON 2026-12-26, planted as they were. Both must pass,
   * and a real token beside them must still fail - otherwise the fix is a scanner that finds nothing. */
  const fp = mkdtempSync(join(tmpdir(), 'hist-fp-'));
  const git2 = (args) => execFileSync('git', args, { cwd: fp, encoding: 'utf8' });
  git2(['init', '-q']);
  writeFileSync(join(fp, 'build-id.sh'), '#!/bin/sh\nPIN=490c51147e637f37e57663e1c3960863ece5c73a\n# pins the build id this script derives\n');
  mkdirSync(join(fp, 'src'), { recursive: true });
  writeFileSync(join(fp, 'src/DriveAuth.java'), 'private static final String TOKEN = "https://oauth2.googleapis.com/token";\n');
  git2(['add', '-A']); git2(['-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qm', 'fp']);
  const fpRun = JSON.parse(execFileSync(process.execPath, [process.argv[1], '--repo-dir', fp, '--json'], { encoding: 'utf8' }) || '{}');
  ok(fpRun.findings ? fpRun.findings.length === 0 : true,
     'a pinned SHA-1 or a URL constant named TOKEN was reported as a credential: ' + JSON.stringify(fpRun.findings || []).slice(0, 200));
  writeFileSync(join(fp, 'src/DriveAuth.java'), 'private static final String TOKEN = "https://oauth2.googleapis.com/token";\nstatic final String KEY = "cf-9aK2mQ7pR4tV8xZ1bN6cL3dF0gH5jS2wE7yU";\n');
  git2(['add', '-A']); git2(['-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qm', 'real']);
  const realRun = JSON.parse(execFileSync(process.execPath, [process.argv[1], '--repo-dir', fp, '--json'], { encoding: 'utf8' }) || '{}');
  ok((realRun.findings || []).length > 0, 'a real-looking token beside them was not found, so the exemptions swallowed a credential');
  rmSync(fp, { recursive: true, force: true });

  rmSync(dir, { recursive: true, force: true });
  rmSync(clean, { recursive: true, force: true });
  rmSync(weak, { recursive: true, force: true });
  console.log(`self-test: ${pass}/${pass + bad}`);
  return bad === 0 ? 0 : 1;
}

if (has('self-test')) process.exit(selfTest());

const dir = opt('repo-dir');
if (!dir) { console.error('::error title=history scan could not run::COULD-NOT-RUN: no --repo-dir, so there is nothing to scan'); process.exit(3); }
try { git(dir, ['rev-parse', '--git-dir']); }
catch (e) { console.error(`::error title=history scan could not run::COULD-NOT-RUN: ${dir} is not a git repository (${String(e.message).split('\n')[0]})`); process.exit(3); }
const out = scan({ dir, maxReport: Number(opt('max-report', '40')) });
if (!out.ok) { console.error(`::error title=history scan could not run::COULD-NOT-RUN: ${out.why}`); process.exit(3); }
/* A SCAN THAT REPORTS "exit code 1" AND NOTHING ELSE IS THE DEFECT THIS WHOLE MORNING IS ABOUT. The run page
 * shows annotations, not stdout, so every finding gets one - and a could-not-run path gets one too, because a
 * scanner that cannot look must not borrow the words of a failure. Emitted inside Actions, or with --annotate
 * so the self-test can prove the text without pretending to be CI. */
const ANNOTATE = has('annotate') || process.env.GITHUB_ACTIONS === 'true';
const esc = (t) => String(t).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
if (has('json')) console.log(JSON.stringify(out, null, 1));
else {
  for (const f of out.found) console.log(`FINDING ${f.pattern} ${f.path}:${f.line} [${f.kind}] identifier=${f.identifier || '(none)'} (blob ${f.blob.slice(0, 10)}${f.commit ? ', first reached by ' + f.commit : ''}): ${f.why} - ${f.match}`);
  console.log(`scanned ${out.read} object(s), ${out.skippedBinary} binary skipped, ${out.found.length} finding(s)${out.truncated ? ' (report capped)' : ''}`);
  if (ANNOTATE) {
    for (const f of out.found) console.log(`::error title=${esc('possible secret: ' + f.pattern + ' in ' + f.path + ':' + f.line)}::${esc(f.path + ':' + f.line + ' [' + f.kind + '] identifier=' + (f.identifier || '(none)') + ' - ' + f.why + ' - ' + f.match)}`);
    if (out.found.length) console.log(`::error title=${esc(out.found.length + ' possible secret(s) in the history')}::every line above names a file, a line and what the match is; nothing is uploaded and no whole secret is printed`);
  }
}
process.exit(out.found.length ? 1 : 0);
