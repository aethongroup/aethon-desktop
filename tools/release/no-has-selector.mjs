#!/usr/bin/env node
// No :has() in anything this fleet ships to a browser or a WebView.
//
// Why: a WebView older than Chrome 105 does not merely fail to match a :has() selector, it refuses to
// parse it - "Failed to execute 'querySelector' on 'Document': '#root:has(.window:not(.min))' is not a
// valid selector" - and a stylesheet drops a rule it cannot parse. So every :has() rule is silently dead
// on those devices, with no error anywhere except a console nobody reads. CORTEX proved it on a device on
// 2026-12-15 with two emulators and one APK; EON's eon.css carried eleven.
//
// It reads every surface a rule can hide on, because reading only .css files is a clean result for the
// wrong surface: on 2026-12-15 LUCID's fleet count was six across two stylesheets while a seventh sat in
// the page's own inline <style> block, and the update card that rule was meant to move stayed over the
// last message on an old device. So: every .css file, every inline <style> block in every .html file, and
// every style="..." attribute. Comments are blanked first, in both languages, because this fleet writes
// down why it avoids :has() and an explanation is not a rule.
//
// A rule inside `@supports selector(:has(*))` is not a finding: that block cannot apply on an engine that
// cannot parse the condition, so it degrades to the plain rule beside it instead of silently doing nothing.
//
//   node tools/release/no-has-selector.mjs [--dir DIR ...] [--debt FILE] [--no-debt]
//   node tools/release/no-has-selector.mjs --self-test
//
// Exit 0 nothing unguarded, 1 a finding, 3 nothing was read - an empty scan is not a clean scan.

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

const DEFAULT_DIRS = ['eon-web', 'cortex/site-src/public', 'lucid-web', 'ident-web', 'forge-web', 'prism-web'];

function walk(dir, out) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return false; }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === 'node_modules' || e.name === '.git') continue;
      walk(p, out);
    } else if (e.name.endsWith('.css') || e.name.endsWith('.html') || e.name.endsWith('.htm')) {
      out.push(p);
    }
  }
  return true;
}

/* Blank comments without moving any character, so a line number still points at the line it came from. */
function blankComments(text, html) {
  const out = text.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '));
  return html ? out.replace(/<!--[\s\S]*?-->/g, m => m.replace(/[^\n]/g, ' ')) : out;
}

/* One CSS fragment, starting at a known line, with @supports guards tracked. */
function scanCss(fragment, firstLine, hits, inGuard) {
  let guard = inGuard ? 1 : 0;
  const lines = fragment.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const opens = (line.match(/{/g) || []).length;
    const closes = (line.match(/}/g) || []).length;
    const opensGuard = /@supports[^{]*:has\s*\(/.test(line);
    const wasGuarded = guard > 0;
    if (opensGuard || wasGuarded) guard = Math.max(0, guard + opens - closes);
    const guardedLine = opensGuard || wasGuarded;
    const n = (line.match(/:has\(/g) || []).length;
    if (n && !guardedLine) hits.push({ line: firstLine + i, count: n, text: line.trim().slice(0, 120) });
  }
  return guard;
}

export function scanText(text, isHtml) {
  const src = blankComments(text, isHtml);
  const hits = [];
  if (!isHtml) { scanCss(src, 1, hits, false); return hits; }

  const lines = src.split('\n');
  let inStyle = false, styleStart = 0, buffer = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    let rest = line;
    while (rest.length) {
      if (!inStyle) {
        const open = rest.indexOf('<style');
        if (open === -1) break;
        const close = rest.indexOf('>', open);
        if (close === -1) break;
        inStyle = true; styleStart = i + 1; buffer = [''];
        rest = rest.slice(close + 1);
      } else {
        const end = rest.indexOf('</style>');
        if (end === -1) { buffer.push(rest); rest = ''; break; }
        buffer.push(rest.slice(0, end));
        scanCss(buffer.join('\n'), styleStart, hits, false);
        inStyle = false; buffer = [];
        rest = rest.slice(end + 8);
      }
    }
    if (inStyle && i + 1 === lines.length) scanCss(buffer.join('\n'), styleStart, hits, false);
    /* style attributes, on any line that is not inside a style block */
    if (!inStyle) {
      const attr = /style\s*=\s*("([^"]*)"|'([^']*)')/g;
      let m;
      while ((m = attr.exec(line)) !== null) {
        const value = m[2] !== undefined ? m[2] : m[3];
        if (/:has\(/.test(value)) hits.push({ line: i + 1, count: (value.match(/:has\(/g) || []).length, text: ('style="' + value + '"').slice(0, 120) });
      }
    }
  }
  return hits;
}

/* One normal form for both sides of the comparison. The cut is 200 characters, not 80: a rule on one
   line with two selectors is longer than 80, and a row that is truncated while the finding is not can
   never match - the check then reports a finding AND a stale row for the same line. */
const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 200);
export function identity(f) {
  return (f.file + ' ' + norm(f.text));
}

export function readDebt(file) {
  if (!file || !fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8').split('\n')
    .map(l => l.trim())
    .filter(l => l && !l.startsWith('#'))
    .map(l => l.replace(/\s+/g, ' ').trim().slice(0, 200));
}

export function scan(dirs) {
  const files = [], unreadable = [];
  for (const d of dirs) if (!walk(d, files)) unreadable.push(d);
  const findings = [];
  for (const f of files) {
    let text;
    try { text = fs.readFileSync(f, 'utf8'); } catch (e) { unreadable.push(f); continue; }
    const isHtml = /\.html?$/.test(f);
    for (const hit of scanText(text, isHtml)) findings.push({ file: f, ...hit });
  }
  return { files, findings, unreadable };
}

function selfTest() {
  const dir = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'nohas-'));
  let bad = 0;
  const say = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) bad++; };
  const write = (rel, body) => {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), body);
  };

  write('css/a.css', '.pg:has(.composer){padding:0}\n.ok{color:red}\n');
  write('css/b.css', '.pg.has-composer{padding:0}\n.ok{color:red}\n');
  write('css/c.css', '/* a comment about :has(.window) is not a rule */\n@supports selector(:has(*)){ .composer:has(.live){opacity:1} }\n.plain:has(.thing){color:red}\n');
  write('page/d.html',
    '<!doctype html><html><head>\n' +
    '<!-- an html comment about :has(.x) is not a rule -->\n' +
    '<style>\n.pg:has(.composer){padding-bottom:1px}\n</style>\n' +
    '</head><body>\n' +
    '<div style="color:red">plain</div>\n' +
    '<div style="display:none" data-x="1">plain</div>\n' +
    '<span style="opacity:1">x</span>\n' +
    '<p style="margin:0">y</p>\n' +
    '</body></html>\n');
  write('page/e.html', '<html><body><div style="opacity:1">fine</div></body></html>\n');
  write('page/f.html', '<html><body><div style="color:red;--x:1" class="ok">fine</div></body></html>\n');

  const css = scan([path.join(dir, 'css')]);
  say(css.findings.length === 2 && css.findings.some(f => f.file.endsWith('a.css') && f.line === 1), 'a stylesheet with an unguarded :has() is a finding at its line, a comment and a @supports guard are not (' + css.findings.length + ' found)');
  const page = scan([path.join(dir, 'page')]);
  const inlineStyle = page.findings.filter(f => f.file.endsWith('d.html'));
  say(inlineStyle.length === 1 && inlineStyle[0].line === 4, 'a rule inside an inline <style> block is a finding, at the line it sits on (found ' + JSON.stringify(inlineStyle.map(f => f.line)) + ')');
  const clean = scan([path.join(dir, 'page')]).findings.filter(f => f.file.endsWith('e.html') || f.file.endsWith('f.html'));
  say(clean.length === 0, 'a page with style attributes that carry no :has() is clean');

  /* a planted style attribute must be caught, and named */
  write('attr/g.html', '<html><body>\n<div style="color:red">a</div>\n<div style="display:block">b</div>\n<div style="--x:1">c</div>\n<div style="display:none;--y:2">d</div>\n</body></html>\n');
  const attrClean = scan([path.join(dir, 'attr')]);
  say(attrClean.findings.length === 0, 'style attributes without :has() are clean');
  write('attr/h.html', '<html><body>\n<div style="color:red">a</div>\n<div style="&:has(.x){display:none}">b</div>\n</body></html>\n');
  const attrBad = scan([path.join(dir, 'attr')]);
  say(attrBad.findings.length === 1 && attrBad.findings[0].file.endsWith('h.html') && attrBad.findings[0].line === 3, 'a :has() in a style attribute is a finding, at its line (' + JSON.stringify(attrBad.findings.map(f => f.line)) + ')');

  const empty = scan([path.join(dir, 'nowhere')]);
  say(empty.unreadable.length === 1 && empty.files.length === 0, 'a directory that cannot be read is reported, not read as clean');

  fs.writeFileSync(path.join(dir, 'debt.txt'), '# a comment\n' + identity(css.findings[0]) + '\n');
  const debt = readDebt(path.join(dir, 'debt.txt'));
  say(debt.length === 1 && debt[0] === identity(css.findings[0]), 'a debt row matches the finding it was written from');

  fs.rmSync(dir, { recursive: true, force: true });
  console.log(bad ? 'self-test FAILED' : 'self-test: an unguarded :has() is found in a stylesheet, in an inline <style> block and in a style attribute, each named by file and line; comments in both languages and @supports guards are not findings; a directory that cannot be read is not a pass');
  return bad ? 1 : 0;
}

if ((IS_PROGRAM && process.argv.includes('--self-test'))) process.exit(selfTest());

const args = process.argv.slice(2);
const dirs = [];
let debtFile = 'tools/ci/no-has-selector-debt.txt';
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--dir') dirs.push(args[++i]);
  else if (args[i] === '--debt') debtFile = args[++i];
  else if (args[i] === '--no-debt') debtFile = '';
}
const roots = dirs.length ? dirs : DEFAULT_DIRS.filter(d => fs.existsSync(d));

if (!roots.length) {
  console.log('COULD-NOT-RUN: none of the default directories exist here (' + DEFAULT_DIRS.join(', ') + '), so nothing was scanned');
  process.exit(3);
}

const { files, findings, unreadable } = scan(roots);
if (!files.length) {
  console.log('COULD-NOT-RUN: ' + roots.join(', ') + ' yielded no .css or .html file, so a clean result would mean nothing was read');
  process.exit(3);
}
const debt = readDebt(debtFile);
const stylesheets = files.filter(f => f.endsWith('.css')).length;
const pages = files.filter(f => /\.html?$/.test(f)).length;
console.log('scanned ' + files.length + ' file(s) under ' + roots.join(', ') + ' (' + stylesheets + ' stylesheet(s), ' + pages + ' page(s), inline <style> blocks and style attributes included)' + (debtFile ? ', against ' + debtFile : ', with no debt file'));
let bad = 0, owed = 0;
for (const f of findings) {
  const id = identity(f);
  const at = f.file + ':' + f.line + ' carries ' + f.count + ' :has() - ' + f.text;
  if (debt.includes(id)) { owed++; console.log('DEBT: ' + at); }
  else { bad++; console.log('FAIL: ' + at); }
}
for (const d of debt) {
  if (!findings.some(f => identity(f) === d)) { bad++; console.log('FAIL: the debt row is gone from the tree and still in the file, so the file is not shrinking: ' + d); }
}
for (const u of unreadable) console.log('NOTE: ' + u + ' could not be read');
if (bad) {
  console.log('a WebView older than Chrome 105 refuses to parse that selector and drops the whole rule, so every :has() rule is dead there. Move the question into a class on the container and let the CSS read it.');
  process.exit(1);
}
console.log('PASS: no unguarded :has() outside the ' + owed + ' named debt row(s)');
process.exit(0);
