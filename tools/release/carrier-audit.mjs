#!/usr/bin/env node
/* Every served file, raw bytes: does any of them still carry a build id that is not the tree's current one?
 *
 * Why this is a second check and not the derivation again. A content-addressed id is derived from a tree's
 * bytes with the id literals normalised out - that is what makes writing the id not move the id. The moment
 * that normalisation exists, no comparison built on the derivation can see a stale carrier: on 2026-12-14
 * lucid-web/index.html carried <meta name="lucid-build" content="v7188a5f"> beside <meta name="build"
 * content="vf27fe9f">, every id comparison agreed, restamp-stale-trees printed "already agrees", and the
 * stale string was found by main grepping the file. A check that cannot fail at the thing it exists to
 * catch is not a check.
 *
 * So this reads the raw bytes of every file the tree serves and fails on any id-looking token that is not
 * the current id. No normalising, no derivation, no manifest: if a file says an id, it says this one.
 *
 * Scope is the tree's SERVED files, by the same exclusion products.json declares for the derivation
 * (version.json, manifest-files.json, _*, and a product's own i18n/*.js). Tooling and self-tests inside a
 * product directory are deliberately out of scope: their fixtures carry ids on purpose, and a check that
 * flagged its own fixtures would be switched off within a week.
 *
 * Usage:
 *   node tools/release/carrier-audit.mjs                  every product with a tree in this checkout
 *   node tools/release/carrier-audit.mjs --product lucid   one product
 *   node tools/release/carrier-audit.mjs --json
 *   node tools/release/carrier-audit.mjs --selftest        the cases, then the suite proves it can fail
 *
 * Exit: 0 clean, 1 a stale carrier was found, 3 nothing could be measured.
 */
import { readFileSync, readdirSync, statSync, existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { join, dirname, isAbsolute } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const CODE_FINDINGS = 1;
/* The token shape follows the product's own id. Every product this repo stamps in-tree uses v + 7 or 8 hex,
 * except EON, whose id is a bare e0c941ba - so a pattern fixed on "v" would look at EON's files and find
 * nothing, which is a silent pass dressed as a clean tree. The width is the current id's own width, so a
 * different-length hash in the same file is not a candidate at all. */
const tokenRe = (currentId) => {
  const hex = currentId.replace(/^v/, '');
  return new RegExp('\\b' + (currentId.startsWith('v') ? 'v' : '') + '[0-9a-f]{' + hex.length + '}\\b', 'g');
};

/* A bare-hex id cannot be told apart from a per-asset hash by shape alone, and EON is the case: its id is
 * e0c941ba and its tree carries twelve other 8-hex tokens - cache busters and precache hashes - that are not
 * ids at all. Measured in CI on 2026-12-14 (run 49226752106): the raw scan called all twelve stale, which is
 * a report nobody can act on. So for a product whose id has no distinguishing prefix, only a token in a
 * carrier POSITION counts: after a build meta's content=, a version.json field, a `v=` query, or the
 * service worker's own const. Those are the places a build id is written, and a hash in a precache list is
 * not one of them. */
const carrierTokenRe = (currentId) => {
  const hex = currentId.replace(/^v/, '');
  /* The closing quote is part of the match. Without it, a 16-hex fingerprint in <meta name="packs"
   * content="4da598a6728536c1"> matched its first eight characters and EON's tree was reported stale on a
   * healthy carrier (CI run 49227303087, index.html:8, 4da598a6). A build id is the whole attribute. */
  return new RegExp('(?:content=["\']|["\']build["\']\\s*:\\s*["\']|const\\s+C\\s*=\\s*["\'])(' + '[0-9a-f]{' + hex.length + '})(?=["\'])', 'g');
};

/* The files a tree serves, by the exclusion products.json declares for its derivation. A pattern with a
 * slash (i18n/*.js) is matched against the path inside the tree; a bare name or _* against the basename. */
function servedFiles(dir, excluded = []) {
  const pats = excluded.map((p) => p.trim()).filter(Boolean);
  const hit = (rel) => {
    const base = rel.split('/').pop();
    return pats.some((p) => {
      if (p === '_*') return base.startsWith('_');
      if (p.includes('*')) {
        const re = new RegExp('^' + p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$');
        return re.test(rel) || re.test(base);
      }
      return rel === p || base === p;
    });
  };
  const walk = (d, base = '') => readdirSync(d).flatMap((name) => {
    const full = join(d, name);
    const rel = base ? base + '/' + name : name;
    return statSync(full).isDirectory() ? walk(full, rel) : [rel];
  });
  return walk(dir).filter((f) => !hit(f)).sort();
}

/* COMMENTS ARE NOT CARRIERS. A comment that names an old build id to explain what changed is documentation, and a
 * gate that forbids it teaches people to write worse comments: the next person deletes the sentence that explains
 * the bug rather than the check that flagged it. Measured 2026-12-16: LUCID's fix for the page-deletes-its-own-cache
 * bug added "The worker names its cache exactly the build id (v4365761); this line used to build lucid-v4365761",
 * and this audit reported two stale carriers, both of them that quoted id at app.js:3592 - the fix was red for
 * explaining itself. So comments are blanked before the scan, and only comments.
 *
 * Every character position is kept (comment bodies become spaces, newlines stay), so a reported line still points
 * at the line it came from. The JS stripper is string-aware on purpose: a // inside "https://..." is not the start
 * of a comment, and stripping from there would hide a real carrier later on the same line - a false clean is worse
 * than the false red this exists to remove. */
export function stripComments(text, rel) {
  const ext = (rel.split('.').pop() || '').toLowerCase();
  const blank = (str, i, j) => str.slice(0, i) + str.slice(i, j).replace(/[^\n]/g, ' ') + str.slice(j);
  if (ext === 'html' || ext === 'htm') {
    let out = text;
    for (;;) {
      const i = out.indexOf('<!--');
      if (i === -1) return out;
      const j = out.indexOf('-->', i + 4);
      out = blank(out, i, j === -1 ? out.length : j + 3);
    }
  }
  if (ext === 'css') {
    let out = text;
    for (;;) {
      const i = out.indexOf('/*');
      if (i === -1) return out;
      const j = out.indexOf('*/', i + 2);
      out = blank(out, i, j === -1 ? out.length : j + 2);
    }
  }
  if (!['js', 'mjs', 'cjs', 'jsx', 'ts'].includes(ext)) return text;
  const chars = text.split('');
  /* The three states a scanner needs to tell a comment from a string from a regex, because this file is full of
     all three: the first version tracked quotes only, and a regex literal containing an apostrophe (/'/ in a
     sanitizer) left the scanner "inside a string" for the next thousand lines, so every comment after it went
     unstripped and the audit still redded. A slash starts a regex unless the previous significant character can
     end an expression - the standard rule, and the reason `prev` is carried. */
  const regexAllowed = (prev) => !prev || '(,=:[!&|?{};+-*%~^<>'.includes(prev) || /(return|typeof|case|in|of|delete|void|new)$/.test(prev);
  let i = 0, quote = '', inRegex = false, regexClass = false, prev = '';
  while (i < chars.length) {
    const c = chars[i], n = chars[i + 1];
    if (quote) {
      if (c === '\\') { i += 2; continue; }
      if (c === quote) quote = '';
      i++; continue;
    }
    if (inRegex) {
      if (c === '\\') { i += 2; continue; }
      if (c === '[') regexClass = true;
      else if (c === ']') regexClass = false;
      else if (c === '/' && !regexClass) { inRegex = false; prev = '/'; i++; continue; }
      i++; continue;
    }
    if (c === '"' || c === "'" || c === '`') { quote = c; prev = c; i++; continue; }
    if (c === '/' && n === '/') {
      let j = i;
      while (j < chars.length && chars[j] !== '\n') { chars[j] = ' '; j++; }
      i = j; continue;
    }
    if (c === '/' && n === '*') {
      let j = i;
      while (j < chars.length && !(chars[j] === '*' && chars[j + 1] === '/')) { if (chars[j] !== '\n') chars[j] = ' '; j++; }
      if (j < chars.length) { chars[j] = ' '; chars[j + 1] = ' '; }
      i = j + 2; continue;
    }
    if (c === '/' && regexAllowed(prev)) { inRegex = true; regexClass = false; prev = ''; i++; continue; }
    if (!/\s/.test(c)) prev = c;
    i++;
  }
  return chars.join('');
}

/* The audit itself, pure: a directory, the id it must carry, and the exclusions. Every id-looking token in
 * a served file that is not the current id is a finding. Binary files are skipped and counted, because a
 * token inside a PNG is not a carrier and reporting one would be noise that gets the check switched off. */
/* declaredMeta is the meta name products.json says carries the id for this product. Two rules come with it,
 * and both were missing until 17 December: a DECLARED carrier that is not in the page is a failure, because a
 * page that stopped carrying its id is not a clean page; and a build-ish meta NOBODY declared is named out
 * loud, because LUCID's page carried <meta name="lucid-build"> and <meta name="build"> side by side, the
 * declaration named one of them, and only the other was being read. */
export function audit(dir, currentId, excluded = [], declaredMeta = '', recordedWidth = 0) {
  const files = servedFiles(dir, excluded);
  const findings = [];
  const bare = !currentId.startsWith('v');
  const ID_TOKEN = bare ? carrierTokenRe(currentId) : tokenRe(currentId);
  /* A CARRIER AT ANOTHER WIDTH IS INVISIBLE TO A SAME-WIDTH SCAN, and this audit only ever built its token
   * shape from the derived id's own width. Measured 2026-12-29: lucid's index.html carried v97d65841114a
   * while the record said seven, the derivation gave v6292516, the seven-hex shape matched nothing in that
   * twelve-hex token, and the audit printed "OK lucid: every id is v6292516" over a page naming another id.
   * The record is the width the carriers must be, so a v-prefixed id at any other width is a finding whatever
   * its value. Bounded to id-length tokens: a 64-hex integrity hash in a manifest is not a carrier and
   * flagging it would be the noise that gets a check switched off. A bare-hex product is not scanned this
   * way - its tree is full of 8-hex cache busters and per-asset hashes, which the caller already counts. */
  const foreign = (!bare && recordedWidth) ? /(?<![\w.-])(v[0-9a-f]{7,16})(?![\w.-])/g : null;
  let binary = 0;
  let unclassified = 0;
  for (const rel of files) {
    const buf = readFileSync(join(dir, rel));
    if (buf.includes(0)) { binary++; continue; }
    const text = buf.toString('utf8');
    /* An optimisation that only holds for a v-prefixed id: a bare-id tree's file need not contain the letter
     * v at all, and skipping those files is how the first version of this line made EON's carriers invisible. */
    if (!bare && !text.includes('v')) continue;
    const lines = stripComments(text, rel).split('\n');
    lines.forEach((line, i) => {
      for (const m of line.matchAll(ID_TOKEN)) {
        const token = m[1] !== undefined ? m[1] : m[0];
        if (token !== currentId) findings.push({ file: rel, line: i + 1, token });
      }
      if (foreign) {
        for (const m of line.matchAll(foreign)) {
          const hex = m[1].replace(/^v/, '');
          if (hex.length !== recordedWidth) findings.push({ file: rel, line: i + 1, token: m[1], foreignWidth: recordedWidth });
        }
      }
      if (bare) {
        /* Counted, not judged: a bare 8-hex token outside a carrier position may be a hash or an id, and this
         * reader cannot tell. Said out loud so a reader knows what was not looked at. */
        const all = new RegExp('\\b[0-9a-f]{' + currentId.replace(/^v/, '').length + '}\\b', 'g');
        unclassified += (line.match(all) || []).length;
      }
    });
  }
  /* The page's own carriers, by name rather than by id shape: what the declaration promises, and what the
   * page carries that nobody promised. Read from index.html, the one file products.json requires of every
   * web tree and the one a person opens. */
  const undeclared = [];
  let declaredSeen = false;
  /* MORE THAN ONE DECLARED CARRIER IS NORMAL, AND THE AUDIT COULD ONLY HOLD ONE. LUCID's page carries
     <meta name="lucid-build"> and <meta name="build"> side by side: the first is declared by products.json's
     build.meta and the second was reported as UNDECLARED for as long as only one name could be declared -
     a carrier that agrees today and that a rename can leave behind. meta_also declares the others, and every
     declared name must be present: a page that stopped carrying one of its ids is not a clean page. */
  const declared = (Array.isArray(declaredMeta) ? declaredMeta : [declaredMeta]).filter(Boolean);
  if (declared.length) {
    const page = 'index.html';
    const seen = new Set();
    if (files.includes(page)) {
      const t = stripComments(readFileSync(join(dir, page), 'utf8'), page);
      const metaRe = /<meta\s+name=["']([^"']+)["']\s+content=["']([^"']+)["']/gi;
      for (const m of t.matchAll(metaRe)) {
        const name = m[1];
        if (declared.includes(name)) { seen.add(name); continue; }
        if (/build/i.test(name)) undeclared.push({ name, token: m[2] });
      }
    }
    declaredSeen = declared.every((n) => seen.has(n));
    for (const n of declared) {
      if (!seen.has(n)) findings.push({ file: page, line: 0, token: null, missing: n });
    }
  }
  return { files: files.length, binary, findings, unclassified, undeclared, declaredSeen };
}

/* The width content-id.json records for this product, or 0 when the record does not name it. Read here rather
 * than inferred from the derived id: the whole finding is that the tree and the record disagree, and asking the
 * derivation for the width makes the two the same number by construction. */
function recordedWidth(product) {
  try {
    const j = JSON.parse(readFileSync(join(ROOT, 'tools/release/content-id.json'), 'utf8'));
    const w = (j.products || {})[product];
    return Number.isInteger(w) ? w : Number(j.hex) || 0;
  } catch (e) {
    return 0;
  }
}

function derive(product, dir) {
  const r = spawnSync('python3', [join(ROOT, 'tools/release/build-id.py'), product, '--from-tree', dir], { encoding: 'utf8' });
  const out = (r.stdout || '').trim();
  if (r.status !== 0 || !/^v?[0-9a-z]{6,}$/.test(out)) {
    return { err: `its id could not be derived (${String((r.stderr || r.stdout || r.error || '')).trim().split('\n')[0] || 'no output'})` };
  }
  return { id: out };
}

function selfTest() {
  const tmp = mkdtempSync(join(tmpdir(), 'carrier-audit-'));
  let pass = 0, fail = 0;
  const ok = (cond, name, detail = '') => { if (cond) { pass++; console.log('  ok ' + name); } else { fail++; console.log('FAIL: ' + name + (detail ? ' - ' + detail : '')); } };
  const tree = (name, files) => {
    const d = join(tmp, name);
    mkdirSync(d, { recursive: true });
    for (const [rel, body] of Object.entries(files)) {
      mkdirSync(dirname(join(d, rel)), { recursive: true });
      writeFileSync(join(d, rel), body);
    }
    return d;
  };
  const CUR = 'v1a2b3c4';
  const STALE = 'v7188a5f';   // the exact id that sat in lucid-web's lucid-build meta on 2026-12-14

  const clean = tree('clean', {
    'index.html': `<meta name="lucid-build" content="${CUR}">\n<meta name="build" content="${CUR}">\n`,
    'sw.js': `const C = "${CUR}";\n`,
    'version.json': `{"build":"${STALE}"}\n`,          // excluded: the stamp's own field is rewritten by the deploy
    'i18n/pack.js': `var b="${STALE}";\n`,             // excluded: a product's pack bundle
    'icon.png': Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x76, 0x37, 0x31, 0x38, 0x38, 0x61, 0x35, 0x66]),
  });
  const staleMeta = tree('stale-meta', {
    'index.html': `<meta name="lucid-build" content="${STALE}">\n<meta name="build" content="${CUR}">\n`,
    'sw.js': `const C = "${CUR}";\n`,
  });
  const staleScript = tree('stale-script', {
    'index.html': `<meta name="build" content="${CUR}">\n`,
    'app.js': `// built ${STALE}\nvar build="${CUR}";\n`,
  });

  /* The two rules that came from LUCID's page carrying two build metas: the declared carrier must be there,
   * and a build-ish meta nobody declared is named rather than silently trusted. */
  const noDeclared = tree('no-declared', {
    'index.html': `<meta name="build" content="${CUR}">\n`,
    'sw.js': `const C = "${CUR}";\n`,
  });
  const undeclaredAgrees = tree('undeclared-agrees', {
    'index.html': `<meta name="lucid-build" content="${CUR}">\n<meta name="build" content="${CUR}">\n`,
    'sw.js': `const C = "${CUR}";\n`,
  });

  /* The width case, planted: the tree's carriers hold a twelve-hex id, the record says seven, and the derived
     id is seven. A same-width scan sees nothing in the twelve-hex token, which is exactly how this audit passed
     lucid on 2026-12-29 while its index.html named a different id. */
  const widened = tree('widened', {
    'index.html': `<meta name="lucid-build" content="v97d65841114a">\n<meta name="build" content="v97d65841114a">\n`,
    'sw.js': `const C = "v97d65841114a";\n`,
  });

  const ex = ['version.json', 'manifest-files.json', 'i18n/*.js', '_*'];
  const a = audit(clean, CUR, ex, 'lucid-build');
  const w = audit(widened, CUR, ex, 'lucid-build', 7);
  ok(w.findings.length > 0, 'a carrier at another width is a finding, not an invisible token', JSON.stringify(w.findings.slice(0, 2)));
  ok(w.findings.every((f) => f.foreignWidth === 7), 'the finding names the recorded width it disagrees with', JSON.stringify(w.findings.slice(0, 1)));
  const sameWidth = audit(clean, CUR, ex, 'lucid-build', 7);
  ok(sameWidth.findings.length === 0, 'a clean tree at the recorded width stays clean', JSON.stringify(sameWidth.findings));
  ok(a.declaredSeen === true, 'the declared carrier is found in the page', `declaredSeen=${a.declaredSeen}`);
  ok(a.undeclared.length === 1 && a.undeclared[0].name === 'build', 'a build-ish meta nobody declared is named, and it is not counted as a failure', JSON.stringify(a.undeclared));
  const nd = audit(noDeclared, CUR, ex, 'lucid-build');
  ok(nd.findings.length === 1 && nd.findings[0].missing === 'lucid-build', 'a page that lost its declared carrier is a finding even when every id it does carry is current', JSON.stringify(nd.findings));
  /* TWO DECLARED CARRIERS, BOTH PRESENT, IS CLEAN - and one of them missing is still a finding. Driven both
     ways because the change that allows a second name is exactly the change that could stop the first name
     being required. */
  const bothDeclared = audit(undeclaredAgrees, CUR, ex, ['lucid-build', 'build']);
  ok(bothDeclared.undeclared.length === 0 && bothDeclared.findings.length === 0, 'a second declared carrier is read as declared, and nothing is named UNDECLARED', JSON.stringify({ u: bothDeclared.undeclared, f: bothDeclared.findings }));
  const oneMissing = audit(noDeclared, CUR, ex, ['lucid-build', 'build']);
  ok(oneMissing.findings.some((f) => f.missing === 'lucid-build'), 'with two names declared, a page missing one of them is still a finding', JSON.stringify(oneMissing.findings));
  const ua = audit(undeclaredAgrees, CUR, ex, 'lucid-build');
  ok(ua.findings.length === 0 && ua.undeclared.length === 1, 'an undeclared carrier that agrees is named and does not red the tree', JSON.stringify({ findings: ua.findings, undeclared: ua.undeclared }));
  ok(a.findings.length === 0, 'a tree whose carriers are current is clean', JSON.stringify(a.findings));
  ok(a.binary === 1, 'a binary file is skipped and counted, not read for ids', `binary=${a.binary}`);

  /* EON's shape: a bare id in the carrier position, and per-asset hashes everywhere else that are not ids. */
  const bareTree = tree('bare', {
    'sw.js': 'const C = "e0c941ba";\nconst PRECACHE = ["index.html?83d49240","a.js?d1fe4772","b.js?3f1e247d"];\n',
    'index.html': '<meta name="build" content="e0c941ba">\n<meta name="fingerprint" content="e0c941ba">\n<meta name="packs" content="4da598a6728536c1">\n<link href="x.css?v=5d49fc55">\n',
  });
  const eonLike = audit(bareTree, 'e0c941ba', ex);
  ok(eonLike.findings.length === 0, 'a bare-hex id in its carrier position is clean while per-asset hashes and a 16-hex packs fingerprint are not ids', JSON.stringify(eonLike.findings));
  ok(eonLike.unclassified > 0, 'the bare-hex tokens it cannot classify are counted and said out loud', String(eonLike.unclassified));
  const bareStale = tree('bare-stale', { 'index.html': '<meta name="build" content="deadbeef">\n' });
  const eonStale = audit(bareStale, 'e0c941ba', ex);
  ok(eonStale.findings.length === 1 && eonStale.findings[0].token === 'deadbeef', 'a bare id in the carrier position that is not the current one is a finding', JSON.stringify(eonStale.findings));

  const b = audit(staleMeta, CUR, ex);
  ok(b.findings.length === 1 && b.findings[0].token === STALE && b.findings[0].file === 'index.html',
    'the v7188a5f meta beside a current build meta is a finding', JSON.stringify(b.findings));

  const c = audit(staleScript, CUR, ex);
  ok(c.findings.length === 0,
    'a stale id in a comment is documentation, not a carrier, and does not red', JSON.stringify(c.findings));

  /* The same id in a real carrier inside a script still reds - the rule this change must not lose. */
  const staleInScriptCarrier = tree('stale-script-carrier', {
    'index.html': `<meta name="build" content="${CUR}">\n`,
    'app.js': `// built ${STALE}\nvar build="${STALE}";\n`,
  });
  const d = audit(staleInScriptCarrier, CUR, ex);
  ok(d.findings.length === 1 && d.findings[0].file === 'app.js' && d.findings[0].token === STALE,
    'the same stale id in a script carrier, beside the comment, is a finding', JSON.stringify(d.findings));

  /* The hazard that made the first version of the stripper wrong: a regex literal holding an apostrophe left the
     scanner "inside a string" for the rest of the file, so every comment after it went unstripped and the audit
     redded on a comment again. Pinned here because it is invisible in a small fixture unless someone writes it. */
  const regexThenComment = tree('regex-then-comment', {
    'index.html': `<meta name="build" content="${CUR}">\n`,
    'app.js': `var apostrophe=/'/;\n// built ${STALE}\nvar build="${CUR}";\n`,
  });
  const f = audit(regexThenComment, CUR, ex);
  ok(f.findings.length === 0,
    'a comment after a regex literal holding a quote is still recognised as a comment', JSON.stringify(f.findings));

  /* The printing chain, which the pure cases above cannot see. On 17 December a second `if` opened a new
   * chain in the reporter, so every clean product with nothing undeclared fell through to the else and printed
   * STALE with 0 carriers - four products reported red on a clean audit (run 50134742364). The pure audit was
   * right the whole time, which is why no case caught it: the defect was in what the run SAID. This case runs
   * the tool and reads its words. */
  {
    const d = tree('cli-clean', {
      'index.html': '<meta name="lucid-build" content="v0000000">\n<meta name="build" content="v0000000">\n',
      'sw.js': 'const C = "v0000000";\n',
      'version.json': '{"version":"1.0.0"}\n',   // a definition-4 id needs a version beside the tree
    });
    const gitIt = () => { for (const args of [['init', '-q'], ['add', '-A'], ['-c', 'user.email=a@b', '-c', 'user.name=a', 'commit', '-q', '-m', 'x']]) spawnSync('git', ['-C', d, ...args], { encoding: 'utf8' }); };
    gitIt();
    /* The id has to be the tree's own, so it is derived and written in rather than guessed - the derivation
     * blanks these fields, so writing it back leaves the id where it was. */
    const got = (spawnSync('python3', [join(ROOT, 'tools/release/build-id.py'), 'lucid', '--from-tree', d], { encoding: 'utf8' }).stdout || '').trim();
    writeFileSync(join(d, 'index.html'), `<meta name="lucid-build" content="${got}">\n<meta name="build" content="${got}">\n`);
    writeFileSync(join(d, 'sw.js'), `const C = "${got}";\n`);
    gitIt();
    const out = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--product', 'lucid', '--tree', `lucid=${d}`], { encoding: 'utf8' });
    const said = (out.stdout || '') + (out.stderr || '');
    ok(!/STALE/.test(said), 'a clean tree is not reported STALE by the tool that prints it', said.slice(0, 300));
    ok(out.status === 0, 'a clean tree exits 0', `status=${out.status} ${said.slice(0, 200)}`);
  }

  /* And the stripper must not eat a carrier that follows a URL on the same line: stripping from the // in
     "https://" would hide it, which would be a false clean. */
  const urlThenCarrier = tree('url-then-carrier', {
    'index.html': `<meta name="build" content="${CUR}">\n`,
    'app.js': `var u="https://example.test/x"; var build="${STALE}";\n`,
  });
  const e = audit(urlThenCarrier, CUR, ex);
  ok(e.findings.length === 1 && e.findings[0].token === STALE,
    'a carrier after a URL on the same line is still read, because a // inside a string is not a comment',
    JSON.stringify(e.findings));

  // The suite proves it tests the refusal: with the findings exit turned into 0, the stale cases must pass.
  const neutered = join(tmp, 'neutered.mjs');
  const src = readFileSync(fileURLToPath(import.meta.url), 'utf8');
  writeFileSync(neutered, src.replace('const CODE_FINDINGS = 1;', 'const CODE_FINDINGS = 0;'));
  const run = spawnSync(process.execPath, [neutered, '--audit-only', staleMeta, CUR], { encoding: 'utf8' });
  ok(run.status === 0, 'with the findings exit removed the stale tree passes, so the case tests the refusal',
    `exit ${run.status}: ${(run.stdout || '').trim().split('\n').pop()}`);

  /* THE DECLARATION IS THE RULE, AND THIS IS THE CASE THAT MAKES IT ONE. A product whose products.json entry says
   * stamped_in_tree: false must not be audited for a stale carrier even when its tree carries a real id - that is
   * the shape that redded PRISM on 2026-12-26 after someone satisfied this audit by committing the served id.
   * Without the skip in the loop, the first case below reports STALE and this suite fails. */
  {
    const git = (d) => { for (const args of [['init', '-q'], ['add', '-A'], ['-c', 'user.email=a@b', '-c', 'user.name=a', 'commit', '-q', '-m', 'x']]) spawnSync('git', ['-C', d, ...args], { encoding: 'utf8' }); };
    const realId = tree('stamped-at-build-real-id', { 'index.html': '<meta name="build" content="vdeadbee">\n', 'sw.js': 'const C = "vdeadbee";\n' });
    git(realId);
    const o1 = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--product', 'prism', '--tree', `prism=${realId}`], { encoding: 'utf8' });
    const said1 = (o1.stdout || '') + (o1.stderr || '');
    ok(!/STALE/.test(said1) && o1.status === 0,
      'a product stamped at build time is not audited for a stale carrier, even when its tree carries a real id', said1.slice(0, 300));
    ok(/STAMPED AT BUILD/.test(said1), 'and the tool names the declaration as the reason it was skipped', said1.slice(0, 300));
    const placeholder = tree('stamped-at-build-placeholder', { 'index.html': '<meta name="build" content="unstamped">\n', 'sw.js': 'const C = "vunstamped";\n' });
    git(placeholder);
    const o2 = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--product', 'prism', '--tree', `prism=${placeholder}`], { encoding: 'utf8' });
    const said2 = (o2.stdout || '') + (o2.stderr || '');
    ok(!/STALE/.test(said2) && o2.status === 0, 'a placeholder is not reported stale', said2.slice(0, 300));
  }

  rmSync(tmp, { recursive: true, force: true });
  console.log('');
  if (fail) { console.log(`FAIL self-test: ${fail} case(s) wrong`); process.exit(1); }
  console.log(`carrier-audit self-test: ${pass} cases, and the suite fails when the refusal it proves is taken out`);
  process.exit(0);
}

const argv = process.argv.slice(2);
/* A hook the self-test uses to run the audit alone, against a tree and an id, without products.json. */
if (argv[0] === '--audit-only') {
  const r = audit(argv[1], argv[2], ['version.json', 'manifest-files.json', 'i18n/*.js', '_*'], '', Number(argv[3]) || 0);
  for (const f of r.findings) console.log(`STALE ${f.file}:${f.line} ${f.token}`);
  console.log(`${r.findings.length} finding(s) in ${r.files} served file(s)`);
  process.exit(r.findings.length ? CODE_FINDINGS : 0);
}
if (argv.includes('--selftest')) selfTest();

const spec = JSON.parse(readFileSync(join(ROOT, 'tools/release/products.json'), 'utf8'));
/* Declared exclusions, in data beside products.json rather than as a branch in this file. A product named
 * here is content-addressed and cannot be audited because nothing can say what its id is; it is printed as
 * EXCLUDED with the reason, not counted as a pass and not held as a permanent COULD-NOT-RUN. An entry for a
 * product that has since gained a derivable id is refused as stale, so the file cannot rot into a hiding
 * place. */
const EXCL_PATH = join(ROOT, 'tools/release/carrier-audit-exclusions.json');
/* Absent means nothing is excluded, which is stricter - and still owes the sentence naming the file. */
let EXCL = [];
if (!existsSync(EXCL_PATH)) {
  console.log(`note: no exclusions at ${EXCL_PATH}, so nothing is excluded`);
} else {
  EXCL = JSON.parse(readFileSync(EXCL_PATH, 'utf8')).excluded || [];
}
const only = argv.includes('--product') ? argv[argv.indexOf('--product') + 1] : '';
/* --tree product=dir hands this audit a tree the caller checked out, the same way tree-carries-its-id takes
 * one: a product whose tree lives in another repository is only covered if something fetches it. */
const treeArgs = {};
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--tree' && argv[i + 1] && argv[i + 1].includes('=')) {
    const [prod, dir] = argv[i + 1].split('=');
    treeArgs[prod] = dir;
  }
}
const asJson = argv.includes('--json');

const results = [];
for (const [product, entry] of Object.entries(spec)) {
  if (!entry || typeof entry !== 'object') continue;
  if (only && product !== only) continue;
  const web = entry.web || {};
  const build = web.build || {};
  if (!build.content_addressed) continue;
  /* A PRODUCT STAMPED AT BUILD TIME CARRIES A PLACEHOLDER, NOT AN ID, IN ITS SOURCE TREE - SO ITS SOURCE TREE HAS
   * NOTHING THAT CAN BE STALE. products.json declares stamped_in_tree: false for PRISM and page-integrity.mjs
   * enforces exactly that (the tree must say "unstamped", the build writes the id). This audit read only
   * content_addressed, so it demanded a real id in a tree that must not hold one: on 2026-12-25 someone satisfied
   * it by committing the served id, and this audit then redded that id as stale the moment prism's bytes moved
   * again. One declaration, two instruments, and only one of them was reading it. Skipping cannot hide a stale
   * carrier: a tree that carries no id has none to be stale, and the tree that is SERVED is checked where it is
   * stamped, by the build's own gate. */
  if (build.stamped_in_tree === false) {
    results.push({ product, state: 'stamped-at-build', why: 'products.json declares web.build.stamped_in_tree false, so this tree carries the placeholder and the build stamps the id - there is no carrier here to be stale' });
    continue;
  }
  const given = treeArgs[product] ? (isAbsolute(treeArgs[product]) ? treeArgs[product] : join(ROOT, treeArgs[product])) : '';
  /* The served directory can be a BUILD OUTPUT rather than a committed tree: alhayat-room's web.dir is
   * deploy/public, which build.sh writes from app/ and git ignores, so that path either is absent in a fresh
   * checkout or holds no tracked files in a tree where the build has run - and build-id reads a tree through
   * git, so it derives no id from either. products.json already names the committed tree that carries the id
   * in web.build.served, so the candidates are tried in order and the first one that yields an id is audited.
   * Measured 2026-12-16: the room was reported as a tree in another repository and this audit exited 3 on
   * every commit - a gate that cannot go green for a product we ship. An explicit --tree is the only
   * candidate when it is given, so a caller that names a tree still hears about a tree it cannot derive. */
  const candidates = given
    ? [given]
    : [web.dir ? join(ROOT, web.dir) : ''].concat((Array.isArray(build.served) ? build.served : []).map((s) => join(ROOT, s)));
  let dir = '';
  let derived = null;
  let refusal = '';
  /* The exclusion is read BEFORE the tree is looked for: a product excluded for having no derivable id has no
   * tree here either, and testing the tree first is how the first version of this branch reported almahdy as
   * "not covered" and never reached its own declaration. */
  const declared = EXCL.find((e) => e.product === product);
  if (declared) {
    // Refused as stale if the reason has gone away: a descriptor with a served tree means this product can be
    // derived now, and an exclusion that outlives its reason is a green nobody can see through.
    if (build.served && Array.isArray(build.served) && build.served.length) {
      results.push({ product, state: 'stale-exclusion', why: `carrier-audit-exclusions.json excludes it, but products.json now declares web.build.served (${build.served.join(', ')}), so it can be audited - remove the exclusion` });
      continue;
    }
    results.push({ product, state: 'excluded', why: declared.why });
    continue;
  }
  for (const c of candidates) {
    if (!c || !existsSync(c)) continue;
    const trial = derive(product, c);
    if (!trial.err) { dir = c; derived = trial; break; }
    if (!refusal) refusal = trial.err;
  }
  if (!dir) {
    /* Name where it actually lives. This said "its served tree is another repo" whenever products.json
     * carried no owner, which is a guess, and on 2026-12-16 it was the wrong one: the room's tree is in this
     * repository and only its build output was missing. A diagnostic that names the wrong place sends the
     * next reader looking there. */
    const owner = entry.owner && entry.owner !== 'aethongroup/aethon-desktop' ? entry.owner : '';
    const where = web.dir || (Array.isArray(build.served) && build.served[0]) || '(products.json names no tree)';
    const why = refusal
      ? refusal
      : owner
        ? `its served tree is ${owner} (${where} is not in this checkout), so no file here can be audited`
        : `its tree ${where} is not in this checkout and products.json declares no owner for it, so no file here can be audited - pass --tree ${product}=<dir>`;
    results.push({ product, state: 'not-measured', why });
    continue;
  }
  /* THE RECORD IS NOT THE DEPLOY'S GATE. This audit asks whether the served tree carries the id its own bytes
   * derive - a question about the tree. Whether that width is the one content-id.json records is a separate
   * verdict, and it belongs to the invariant job: putting it here stopped lucid's deploy on a record the deploy
   * cannot change, which made the record unearnable and the site unable to move (measured 2026-12-29). The
   * record is compared where the audit is asked to, with --with-record. */
  const recordWidth = process.argv.includes('--with-record') ? recordedWidth(product) : 0;
  const declaredMetas = [build.meta, ...(Array.isArray(build.meta_also) ? build.meta_also : [])].filter(Boolean);
  const r = audit(dir, derived.id, build.excluded || [], declaredMetas, recordWidth);
  results.push({ product, state: r.findings.length ? 'stale' : 'clean', id: derived.id, files: r.files, binary: r.binary, unclassified: r.unclassified, findings: r.findings, undeclared: r.undeclared, declaredMeta: build.meta || '', declaredSeen: r.declaredSeen });
}

if (asJson) { console.log(JSON.stringify({ results }, null, 2)); }
else {
  for (const r of results) {
    if (r.state === 'clean') {
      console.log(`OK      ${r.product}: ${r.files} served file(s), every id is ${r.id}${r.binary ? ` (${r.binary} binary skipped)` : ''}${r.unclassified ? ` (${r.unclassified} bare-hex token(s) outside a carrier position, counted and not judged)` : ''}${r.declaredMeta ? ` (declared carrier <meta name="${r.declaredMeta}"> present)` : ''}`);
      /* Its own statement, not a second `if` in the chain: as an `if` it opened a new chain and every clean
         product with nothing undeclared fell through to the else below and printed STALE with 0 carriers -
         measured in run 50134742364, where prism, cortex, eon and ident were red on a clean audit. */
      if (r.undeclared && r.undeclared.length) for (const u of r.undeclared) console.log(`UNDECLARED  ${r.product}: index.html carries <meta name="${u.name}" content="${u.token}">, which products.json does not declare - it agrees today and is checked as a carrier, but a carrier nobody declared is one a rename can leave behind`);
    }
    else if (r.state === 'stamped-at-build') console.log(`STAMPED AT BUILD  ${r.product}: ${r.why}`);
    else if (r.state === 'excluded') console.log(`EXCLUDED  ${r.product}: ${r.why}`);
    else if (r.state === 'stale-exclusion') console.log(`STALE EXCLUSION  ${r.product}: ${r.why}`);
    else if (r.state === 'not-measured') console.log(`NOT MEASURED  ${r.product}: ${r.why}`);
    else {
      console.log(`STALE   ${r.product}: ${r.findings.length} carrier(s) do not carry ${r.id}`);
      for (const f of r.findings) console.log(f.missing ? `          ${f.file} carries no <meta name="${f.missing}">, which products.json declares as this product's carrier` : `          ${f.file}:${f.line} ${f.token}`);
    }
  }
}
const stale = results.filter((r) => r.state === 'stale');
const measured = results.filter((r) => r.state !== 'not-measured' && r.state !== 'excluded');
const uncovered = results.filter((r) => r.state === 'not-measured').map((r) => r.product);
const excluded = results.filter((r) => r.state === 'excluded').map((r) => r.product);
const stampedAtBuild = results.filter((r) => r.state === 'stamped-at-build').map((r) => r.product);
const staleExcl = results.filter((r) => r.state === 'stale-exclusion');
console.log('');
console.log(`carrier audit: ${results.length} product(s), ${measured.length} measured, ${stale.length} with a stale carrier, ${excluded.length} excluded by declaration, ${stampedAtBuild.length} stamped at build, ${uncovered.length} not covered by this run`);
if (excluded.length) console.log(`      excluded by declaration (${EXCL_PATH.replace(ROOT + '/', '')}): ${excluded.join(', ')}`);
if (staleExcl.length) {
  console.log('FAIL: an exclusion outlived its reason - the product can be audited now, so the entry hides a check that would run.');
  process.exit(CODE_FINDINGS);
}
if (stale.length) {
  /* THE FIX DEPENDS ON WHAT WAS FOUND. A carrier holding another id of the SAME width is a missing restamp; a
     carrier holding an id of ANOTHER width is a width that moved without a declaration, and telling that reader
     to restamp would send them to the wrong repair - content-id.json's rule is deploy first, then declare. */
  const widthCases = stale.flatMap((r) => (r.findings || []).filter((f) => f.foreignWidth));
  if (widthCases.length) {
    console.log('FAIL: a served file carries an id whose width is not the one content-id.json records for that product (' + widthCases.map((f) => `${f.file}:${f.line} ${f.token} against ${f.foreignWidth} hex`).join(', ') + '). A width change is deployed first and then declared, with its reason, in content-id.json - never made by a restamp.');
  } else {
    console.log('FAIL: a served file still names an id that is not the one its tree derives. Restamp the tree in the commit that moved it.');
  }
  process.exit(CODE_FINDINGS);
}
/* A fleet-wide audit that silently covers four of six products is the disease it exists to cure, at a smaller
 * scale. An uncovered product is named and this exits 3 - the caller either hands the tree over with --tree
 * (the owning repository checked out, as build-id-invariant does for EON) or reads the red. */
if (uncovered.length) {
  console.log(`COULD-NOT-RUN: ${uncovered.length} content-addressed product(s) were not audited because their tree is not in this checkout: ${uncovered.join(', ')}.`);
  console.log('      Pass --tree <product>=<dir> with the owning repository checked out, or this run says nothing about them.');
  process.exit(3);
}
if (!measured.length) {
  console.log('COULD-NOT-RUN: no product tree in this checkout could be measured, so nothing was audited.');
  process.exit(3);
}
