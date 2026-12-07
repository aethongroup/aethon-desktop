/* The opening mark has to be embedded, and no loaded call site may hand the overlay a file.
 *
 * PRISM had this exactly backwards for a night: the embedded data URI was correct, and
 * index.html called PRISMOpen.play({mark: "prism-mark.png"}). play() prefers a passed
 * mark, so the overlay fetched and decoded the file on every launch, painted its fill
 * first and drew the mark when the fetch landed. Every fix to the embedded mark was dead
 * code, and the symptom - the mark missing for a few hundred milliseconds and then
 * appearing - looked like rendering rather than a call site.
 *
 * This test walks the script tags in real pages, so it only judges code that actually
 * runs. A file no page loads is reported as unused, never as a fault: a test that stays
 * red on dead files teaches everyone to ignore it.
 *
 * Two faults it can see:
 *   1. a loaded call site passes a mark that is not a data: URI
 *   2. a loaded overlay's self-start is gated on an attribute the loading tag does not
 *      carry - the overlay then never runs: no error, no splash, the app just appears
 *
 * Run: node tests/open-mark-callsite-regression.mjs
 */
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SKIP = new Set(['node_modules', '.git', 'gate-input', 'ev', 'tests']);
const SCRIPT_TAG = /<script\b([^>]*)>/gi;
const ATTR = /([\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
const MARK_ARG = /\bmark\s*:\s*(['"`])([^'"`]*)\1/g;
const DATA_ATTR = /data-mark\s*=\s*(['"])([^'"]*)\1/g;
const SELF_START_GATE = /if\s*\(\s*cs\s*&&[^)]*getAttribute\(\s*['"]([\w-]+)['"]/;

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const files = walk(root);
const pages = files.filter((f) => extname(f) === '.html');

function resolveScript(pageDir, src) {
  const clean = src.split('?')[0].split('#')[0];
  if (!clean || /^https?:|^\/\//.test(clean)) return null;
  const candidates = clean.startsWith('/')
    ? [join(root, clean), join(pageDir, clean)]
    : [join(pageDir, clean)];
  for (const c of candidates) {
    const n = normalize(c);
    if (existsSync(n) && statSync(n).isFile()) return n;
  }
  return null;
}

const problems = [];
const loaded = new Map();   // script path -> [{page, attrs}]
let tags = 0;

for (const page of pages) {
  const html = readFileSync(page, 'utf8');
  for (const tag of html.matchAll(SCRIPT_TAG)) {
    const attrs = {};
    for (const a of tag[1].matchAll(ATTR)) attrs[a[1].toLowerCase()] = a[2] ?? a[3] ?? '';
    if (!attrs.src) continue;
    const target = resolveScript(dirname(page), attrs.src);
    if (!target) continue;
    tags++;
    if (!loaded.has(target)) loaded.set(target, []);
    loaded.get(target).push({ page, attrs });
  }
}

// 1 and 2, only for scripts a page actually loads.
for (const [script, uses] of loaded) {
  const text = readFileSync(script, 'utf8');
  const rel = script.slice(root.length + 1);
  // Only the opening overlay's own entry call counts. A product may have other play()
  // functions with a mark argument that has nothing to do with the opening screen -
  // CORTEX's room animation takes mark:"stage", mark:"lab" and so on, and judging those
  // as launch marks is how a test earns being ignored.
  const isOverlay = /document\.currentScript/.test(text);
  const entryCalls = isOverlay
    ? [...text.matchAll(MARK_ARG), ...text.matchAll(/([A-Za-z_$][\w$]*Open)\s*\.\s*play\s*\([^)]*\bmark\s*:\s*(['"`])([^'"`]*)\2/g)
        .map((m) => ({ 0: m[0], 2: m[3] }))]
    : [...text.matchAll(/([A-Za-z_$][\w$]*Open)\s*\.\s*play\s*\([^)]*\bmark\s*:\s*(['"`])([^'"`]*)\2/g)
        .map((m) => ({ 0: m[0], 2: m[3] }))];
  for (const m of entryCalls) {
    if (!m[2].startsWith('data:')) problems.push(`${rel}: the opening overlay is called with mark "${m[2]}" - a file, not the embedded mark`);
  }
  for (const m of text.matchAll(DATA_ATTR)) {
    if (!m[2].startsWith('data:')) problems.push(`${rel}: data-mark="${m[2]}" hands the overlay a file`);
  }
  const gate = text.match(SELF_START_GATE);
  if (gate) {
    const attr = gate[1];
    for (const use of uses) {
      if (!(attr in use.attrs)) {
        problems.push(`${rel}: self-starts only when the tag carries ${attr}, and ${use.page.slice(root.length + 1)} does not carry it - the overlay never runs`);
      }
    }
  }
}

// 3. The page's own Content-Security-Policy has to allow data: images. REDLINE's desktop
// page had default-src 'self' with no img-src, so the embedded thumbnail could never
// render: what the frames showed was the PNG fetched from disk, fast enough to land in
// the first painted frame and look correct. They believed a code path that could not run.
// Three independent ways the same fix has been dead tonight - a call site passing a path,
// a self-start gated on an attribute, and a CSP that forbids the scheme. Each looked like
// working code.
// The content value contains single quotes ('self'), so it is matched by its own
// delimiter: a value in double quotes may hold single quotes and the other way round.
const META_CSP = /<meta[^>]+http-equiv\s*=\s*["']Content-Security-Policy["'][^>]*content\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;

function directives(csp) {
  const out = {};
  for (const part of csp.split(';')) {
    const bits = part.trim().split(/\s+/);
    if (bits[0]) out[bits[0].toLowerCase()] = bits.slice(1);
  }
  return out;
}

function allowsDataImages(csp) {
  const d = directives(csp);
  const src = d['img-src'] || d['default-src'];
  if (!src) return true;                       // nothing restricts images
  return src.some((t) => t.toLowerCase() === 'data:');
}

function headersCsp(pageDir) {
  // Cloudflare Pages: _headers applies to every path in the directory it sits in, and to
  // the directories under it. Walk up to the repo root and take the first one that sets it.
  let dir = pageDir;
  for (;;) {
    const f = join(dir, '_headers');
    if (existsSync(f)) {
      for (const line of readFileSync(f, 'utf8').split('\n')) {
        const m = line.match(/^\s*Content-Security-Policy:\s*(.+)$/i);
        if (m) return m[1].trim();
      }
    }
    if (dir === root || dir.length <= root.length) return null;
    dir = dirname(dir);
  }
}

const overlayPages = new Set();
for (const uses of loaded.values()) for (const u of uses) overlayPages.add(u.page);
for (const page of [...overlayPages].sort()) {
  const rel = page.slice(root.length + 1);
  const html = readFileSync(page, 'utf8');
  const policies = [];
  for (const m of html.matchAll(META_CSP)) policies.push({ where: 'meta', csp: m[1] ?? m[2] });
  const h = headersCsp(dirname(page));
  if (h) policies.push({ where: '_headers', csp: h });
  if (!policies.length) {
    console.log(`  no csp   ${rel}  (no policy, so data: images are allowed)`);
    continue;
  }
  let ok = true;
  for (const pol of policies) {
    if (!allowsDataImages(pol.csp)) {
      ok = false;
      problems.push(`${rel}: its ${pol.where} policy does not allow data: images, so the embedded mark can never render - something else is drawing the mark and the first frame is waiting on it`);
    }
  }
  console.log(`  ${ok ? 'csp ok  ' : 'csp BLOCKS'} ${rel}  (${policies.map((x) => x.where).join(', ')})`);
}

// Everything else that looks like an opening overlay, reported by name and not judged.
const unused = files
  .filter((f) => extname(f) === '.js' && !loaded.has(f))
  .filter((f) => {
    const t = readFileSync(f, 'utf8');
    return /document\.currentScript/.test(t) && /\bplay\s*\(/.test(t);
  })
  .map((f) => f.slice(root.length + 1));

console.log(`pages: ${pages.length}, local script tags resolved: ${tags}, scripts loaded: ${loaded.size}`);
for (const [script, uses] of [...loaded].sort()) {
  console.log(`  loaded   ${script.slice(root.length + 1)}  <- ${uses.map((u) => u.page.slice(root.length + 1)).join(', ')}`);
}
for (const u of unused.sort()) console.log(`  unused   ${u}  (no page loads it; not judged)`);

if (!tags) {
  console.log('FAIL: no page loads a local script at all, so this proves nothing');
  process.exit(1);
}
if (problems.length) {
  for (const p of problems) console.log('FAIL: ' + p);
  console.log('\nFAIL: a loaded opening overlay is handed a file, or never runs');
  process.exit(1);
}
console.log('PASS: every loaded overlay runs, and its mark is embedded - no path, no URL, no filename');
