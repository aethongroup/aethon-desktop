#!/usr/bin/env node
// A release may not ship a reference that resolves to nothing, or to an HTML page.
//
// Why this exists: on a host that answers unknown paths with the app shell, a missing asset does
// not 404 - it returns index.html with 200 and the right content-type for the file the page asked
// for. A <script src="/aethon-auth.js"> whose file was renamed therefore arrived as HTML, parsed
// as JavaScript, and threw a syntax error in the console while every deploy log and status code
// said the site was fine. The same shape hid a missing /app.js behind a 200 for weeks.
//
// The fix has two halves. A 404.html on the host makes the miss loud instead of green, but a page
// that names a file it does not carry is still broken, just loudly. This is the other half: the
// build refuses to produce a payload whose own references do not resolve to a real file of the
// kind the reference asked for.
//
// What it reads, per file in the tree:
//   .html  src=, href=, poster=, srcset= and every url(), with inline <script> blocks removed first
//   .css   url() and @import
//   .js    import/export-from, import(), new Worker(), new URL(..., import.meta.url)
// Anything with a scheme (http:, https:, data:, blob:, mailto:, tel:), a protocol-relative //host,
// an anchor, or a name the page builds at runtime (it contains ${ or is concatenated) is skipped:
// it is not a file this tree is supposed to carry.
//
// A reference is only a problem when it is asking for a FILE - a script, stylesheet, image, font,
// media file, or anything with a file extension. A plain link (href="/dl/windows") is a route the
// worker answers, not a file this tree carries, so it is not checked here. That boundary is what
// keeps this gate honest: it fails on the thing that hides behind a 200 shell, and stays quiet
// about routes that only exist once the worker is in front of the tree.
//
// Exit code 1 and a line per bad reference. Every line names the file that asks for it, so the fix
// is the next thing you read.
//
// Usage:
//   node tools/release/asset-refs.mjs --web prism/desk-src/app
//   node tools/release/asset-refs.mjs --web lucid-web --quiet

import fs from 'node:fs';
import path from 'node:path';

const TEXT = new Set(['.html', '.htm', '.css', '.js', '.mjs']);
// A reference with one of these extensions is asking for a thing, not a page. If what it resolves
// to is an HTML document, the request will be answered with the shell and the browser will treat
// markup as code, style or an image.
const WANTS_A_FILE = /\.(?:js|mjs|css|json|webmanifest|png|jpe?g|gif|svg|webp|avif|ico|woff2?|ttf|otf|mp4|webm|wasm|txt|xml)$/i;
const DOCUMENT = /\.(?:html?)$/i;

export function walk(dir, base = dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p, base));
    else out.push(path.relative(base, p));
  }
  return out;
}

const looksLikeHtml = (file) => {
  const head = fs.readFileSync(file).subarray(0, 512).toString('utf8').trimStart().toLowerCase();
  return head.startsWith('<!doctype html') || head.startsWith('<html') || head.startsWith('<!--');
};

// Pull references out of one file, each with the kind of thing it is asking for.
function refsOf(file, body) {
  const ext = path.extname(file).toLowerCase();
  const out = [];
  const push = (ref, kind) => {
    if (!ref) return;
    const u = ref.trim().replace(/&amp;/g, '&');
    if (!u || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(u)) return;   // scheme, //host, anchor
    if (/['"`+]|\$\{|[<>]/.test(u)) return;                          // built at runtime
    const clean = u.split('?')[0].split('#')[0];
    if (!clean || clean === '.') return;
    out.push({ ref: clean, kind });
  };

  if (ext === '.html' || ext === '.htm') {
    // Inline script bodies are JavaScript, not references: they carry blob URLs, variable names and
    // data built at runtime. Only the markup is scanned.
    const markup = body
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, (tag) => {
        // Keep the opening tag: <script src="x.js"> is a reference, only its body is code.
        const open = /^<script\b[^>]*>/i.exec(tag);
        return open ? `${open[0]}</script>` : '';
      });
    // Whole tags, so a script src and a link href are not confused with an anchor.
    for (const tag of markup.matchAll(/<([a-z][a-z0-9-]*)\b[^>]*>/gi)) {
      const name = tag[1].toLowerCase();
      const text = tag[0];
      const isStylesheet = name === 'link' && /rel\s*=\s*["']?stylesheet/i.test(text);
      const kind = name === 'script' ? 'script'
        : isStylesheet ? 'stylesheet'
        : name === 'img' ? 'image'
        : name === 'video' || name === 'audio' || name === 'source' ? 'media'
        : name === 'link' ? 'asset'
        : 'document';
      for (const m of text.matchAll(/\b(?:src|href|poster)\s*=\s*"([^"]*)"/gi)) push(m[1], kind);
      for (const m of text.matchAll(/\b(?:src|href|poster)\s*=\s*'([^']*)'/gi)) push(m[1], kind);
      for (const m of text.matchAll(/\bsrcset\s*=\s*"([^"]*)"/gi)) {
        for (const part of m[1].split(',')) push(part.trim().split(/\s+/)[0], 'image');
      }
    }
    for (const m of markup.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/gi)) push(m[1], 'asset');
    return out;
  }

  if (ext === '.css') {
    for (const m of body.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/gi)) push(m[1], 'asset');
    for (const m of body.matchAll(/@import\s+['"]([^'"]+)['"]/gi)) push(m[1], 'stylesheet');
    return out;
  }

  // .js / .mjs: only the shapes that are reliably a file this tree must carry. A quoted site path
  // is deliberately not one of them - worker code is full of paths it answers or refuses to serve
  // (LUCID's _worker.js lists /bidi-guard.mjs and /package.json in a NEVER_SERVED set), and a gate
  // that calls those missing files is a gate people switch off.
  for (const m of body.matchAll(/\b(?:import|export)\b[^;'"]*?from\s*['"]([^'"]+)['"]/g)) {
    if (/^[./]/.test(m[1])) push(m[1], 'script');
  }
  for (const m of body.matchAll(/\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g)) {
    if (/^[./]/.test(m[1])) push(m[1], 'script');
  }
  for (const m of body.matchAll(/new\s+Worker\s*\(\s*['"]([^'"]+)['"]/g)) push(m[1], 'script');
  for (const m of body.matchAll(/new\s+URL\s*\(\s*['"]([^'"]+)['"]\s*,\s*import\.meta\.url\s*\)/g)) push(m[1], 'asset');
  return out;
}

// A deny list is where an inconvenient path would go to be quietly 404ed, so an entry nobody can
// explain is a defect in the list rather than a fact about the site. Every entry in a set or map
// whose name says what it is (NEVER_SERVED, DENY, BLOCKED, EXCLUDE, FORBIDDEN) must carry a reason:
// a second string in the pair (a Map), a trailing // comment, or a comment line directly above.
const DENY_NAME = /(?:NEVER_SERVED|NEVER_SERVE|DENY|DENIED|BLOCKED|EXCLUDE|EXCLUDED|FORBIDDEN|BANNED)/i;

function denyListProblems(rel, body) {
  const out = [];
  const lines = body.split('\n');
  const lineOf = (offset) => {
    let acc = 0;
    for (let i = 0; i < lines.length; i++) { acc += lines[i].length + 1; if (acc > offset) return i; }
    return lines.length - 1;
  };
  const prevComment = (idx) => {
    for (let i = idx - 1; i >= 0; i--) {
      const t = lines[i].trim();
      if (!t) continue;
      return t.startsWith('//') || t.startsWith('/*') || t.startsWith('*');
    }
    return false;
  };
  for (const m of body.matchAll(/\b(?:const|let|var)\s+([A-Za-z0-9_$]+)\s*=\s*new\s+(Set|Map)\s*\(\s*\[([\s\S]*?)\]\s*\)/g)) {
    if (!DENY_NAME.test(m[1])) continue;
    const isMap = m[2] === 'Map';
    const literalStart = m.index + m[0].indexOf(m[3]);
    const byLine = new Map();
    for (const q of m[3].matchAll(/['"`]([^'"`]*)['"`]/g)) {
      const abs = literalStart + q.index;
      const ln = lineOf(abs);
      if (!byLine.has(ln)) byLine.set(ln, []);
      byLine.get(ln).push(q[1]);
    }
    for (const [ln, strings] of byLine) {
      // In a Map the pair is [path, reason], so the second string on the line is the reason.
      const entries = isMap ? strings.filter((_, i) => i % 2 === 0) : strings;
      const reasons = isMap ? strings.filter((_, i) => i % 2 === 1) : [];
      const hasTrailing = /\/\//.test(lines[ln].replace(/^[^/]*?['"`][^'"`]*['"`]/, ''));
      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i];
        const explained = (isMap && reasons[i]) || hasTrailing || prevComment(ln);
        if (!explained) out.push({ file: rel, ref: entry, kind: 'deny-list', why: `entry in ${m[1]} has no stated reason` });
      }
    }
  }
  return out;
}

export function checkAssetRefs(root, { quiet = false } = {}) {
  const dir = path.resolve(root);
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) {
    throw new Error(`not a directory: ${dir}`);
  }
  const files = walk(dir);
  const problems = [];
  let checked = 0;

  for (const rel of files) {
    const ext = path.extname(rel).toLowerCase();
    if (!TEXT.has(ext)) continue;
    const body = fs.readFileSync(path.join(dir, rel), 'utf8');
    if (ext === '.js' || ext === '.mjs') problems.push(...denyListProblems(rel, body));
    const here = path.dirname(rel);
    for (const { ref, kind } of refsOf(rel, body)) {
      // A link to a route is not a file this tree carries. Only references that want a file are
      // checked, which is the whole defect class: the miss that comes back as the shell with a 200.
      const wantsFile = kind === 'script' || kind === 'stylesheet' || kind === 'image' ||
        kind === 'media' || kind === 'asset' || WANTS_A_FILE.test(ref);
      if (!wantsFile) continue;
      checked++;
      // A path that ends in / is a directory index.
      const wanted = ref.endsWith('/') ? `${ref}index.html` : ref;
      const target = wanted.startsWith('/')
        ? path.join(dir, wanted)
        : path.resolve(path.join(dir, here), wanted);
      const shown = path.relative(dir, target) || '.';

      if (!fs.existsSync(target)) {
        // Missing is the trap: on a shell-fallback host this is the shell with 200.
        problems.push({ file: rel, ref, kind, why: 'resolves to nothing in the tree' });
        continue;
      }
      if (fs.statSync(target).isDirectory()) {
        problems.push({ file: rel, ref, kind, why: 'resolves to a directory with no index' });
        continue;
      }
      const targetExt = path.extname(target).toLowerCase();
      if (DOCUMENT.test(targetExt) || looksLikeHtml(target)) {
        problems.push({ file: rel, ref, kind, why: `a ${kind} that resolves to an HTML document (${shown})` });
      }
    }
  }

  if (!quiet) {
    console.log(`asset refs: ${checked} checked across ${files.filter(f => TEXT.has(path.extname(f).toLowerCase())).length} files in ${path.basename(dir)}`);
    for (const p of problems) {
      if (p.kind === 'deny-list') console.log(`FAIL ${p.file}: ${p.why} (${p.ref})`);
      else console.log(`FAIL ${p.file} asks for ${p.ref} (${p.kind}): ${p.why}`);
    }
  }
  return { checked, problems };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = {};
  for (let i = 2; i < process.argv.length; i++) {
    if (process.argv[i].startsWith('--')) {
      const k = process.argv[i].replace(/^--/, '');
      const v = process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[++i] : true;
      args[k] = v;
    }
  }
  if (!args.web) { console.error('usage: node tools/release/asset-refs.mjs --web <dir> [--quiet]'); process.exit(2); }
  const { problems } = checkAssetRefs(args.web, { quiet: !!args.quiet });
  process.exit(problems.length ? 1 : 0);
}
