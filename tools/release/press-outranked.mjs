#!/usr/bin/env node
/* Does a program's pressed state lose to its hover state?
 *
 * Found on EON 2026-12-13: the depth block's press rule was :active:not(:disabled) - three compounds - and its
 * hover rule was :hover:not(:disabled):not([aria-disabled="true"]) - four. A real pointer press is also a hover,
 * so the browser resolved the hover declarations while :active was true, and the pressed state had never been
 * seen by a person. A programmatic aria-pressed toggle passes the same rule, because that path has no :hover
 * beside it - which is how a check can be green over a state nobody can reach.
 *
 *   node tools/release/press-outranked.mjs [--roots a,b] [--json] [--self-test]
 *
 * What this lint does NOT prove: that a pressed state renders correctly where it is not outranked. That needs a
 * pointer held down in a real browser with the computed box-shadow and transform read while :active is true, in
 * both schemes - and at the device pixel ratio the program actually ships to. The proof taken on EON on
 * 2026-12-13 was at DPR 1 (390 CSS px and desktop), because the browser tool's mobile preset sets the viewport
 * without changing devicePixelRatio. A 390-wide viewport at DPR 1 is a narrow desktop window, not a phone: a
 * density proof needs --force-device-scale-factor on a local Chrome or a device farm, and "proved at 390" must
 * not be read as "proved on a phone".
 *
 * For every rule carrying :active it finds the rules carrying :hover that target the same element (the selector
 * with the state pseudo-classes and the disabled/aria-disabled guards removed is the same string), compares
 * specificity, and reports the ones where hover wins outright or ties and comes later in the file. Exit 1 when
 * anything is reported.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))));
const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const roots = (opt('roots', '') || '').split(',').filter(Boolean);
const asJson = argv.includes('--json');

/* specificity of one complex selector, as [ids, classes+attrs+pseudoclasses, elements] */
function spec(sel) {
  let a = 0, b = 0, c = 0, i = 0;
  const inner = (s) => { /* max of a comma list, for :is()/:not()/:where() */
    let best = [0, 0, 0];
    for (const part of splitTop(s)) { const v = spec(part); if (cmp(v, best) > 0) best = v; }
    return best;
  };
  while (i < sel.length) {
    const ch = sel[i];
    if (ch === '#') { a++; i++; while (i < sel.length && /[\w-]/.test(sel[i])) i++; continue; }
    if (ch === '.') { b++; i++; while (i < sel.length && /[\w-]/.test(sel[i])) i++; continue; }
    if (ch === '[') { b++; let d = 0; while (i < sel.length) { if (sel[i] === '[') d++; if (sel[i] === ']') { d--; if (!d) { i++; break; } } i++; } continue; }
    if (ch === ':') {
      const dbl = sel[i + 1] === ':';
      i += dbl ? 2 : 1;
      let name = ''; while (i < sel.length && /[\w-]/.test(sel[i])) name += sel[i++];
      if (sel[i] === '(') {
        let d = 0, start = i + 1, s = '';
        while (i < sel.length) { if (sel[i] === '(') d++; if (sel[i] === ')') { d--; if (!d) break; } i++; }
        s = sel.slice(start, i); i++;
        if (['is', 'not', 'where', 'matches'].includes(name)) {
          if (name !== 'where') { const v = inner(s); a += v[0]; b += v[1]; c += v[2]; }
          continue;
        }
        b++; continue;
      }
      if (dbl) c++; else b++;
      continue;
    }
    if (/[A-Za-z]/.test(ch)) { c++; i++; while (i < sel.length && /[\w-]/.test(sel[i])) i++; continue; }
    i++;
  }
  return [a, b, c];
}
const cmp = (x, y) => (x[0] - y[0]) || (x[1] - y[1]) || (x[2] - y[2]);
function splitTop(s) { const out = []; let d = 0, cur = ''; for (const ch of s) { if ('(['.includes(ch)) d++; if (')]'.includes(ch)) d--; if (ch === ',' && !d) { out.push(cur); cur = ''; continue; } cur += ch; } if (cur.trim()) out.push(cur); return out.map(x => x.trim()).filter(Boolean); }
/* the selector with the state pseudo-classes and their guards removed: two rules with the same base target the same element */
const base = (sel) => sel
  .replace(/:hover/g, '').replace(/:active/g, '')
  .replace(/:not\(:disabled\)/g, '').replace(/:not\(\[aria-disabled=["']?true["']?\]\)/g, '')
  .replace(/:not\(\[aria-disabled\]\)/g, '')
  .replace(/\s+/g, ' ').trim();

function rules(file) {
  let css;
  if (file.endsWith('#style')) {
    const html = fs.readFileSync(file.slice(0, -6), 'utf8');
    css = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map(m => m[1]).join('\n');
  } else css = fs.readFileSync(file, 'utf8');
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const out = []; let i = 0;
  while (i < css.length) {
    const open = css.indexOf('{', i); if (open < 0) break;
    const sel = css.slice(i, open).trim();
    let d = 0, j = open;
    for (; j < css.length; j++) { if (css[j] === '{') d++; else if (css[j] === '}') { d--; if (!d) break; } }
    const body = css.slice(open + 1, j);
    if (sel && !sel.startsWith('@')) for (const one of splitTop(sel)) out.push({ sel: one, body, at: i });
    else if (sel.startsWith('@media')) { /* nested rules are read by the same walk */ }
    i = j + 1;
  }
  return out;
}

function walk(dir, acc = []) {
  let es = [];
  try { es = fs.readdirSync(dir, { withFileTypes: true }); } catch { return acc; }
  for (const e of es) {
    if (e.name === 'node_modules' || e.name === '.git' || e.name === 'dist' || e.name === 'build') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, acc);
    else if (e.name.endsWith('.css')) acc.push(p);
    /* a program that keeps its styles inline is still a program: alhayat's buttons live in an app.html <style> */
    else if (e.name.endsWith('.html')) { try { if (/<style[\s>]/i.test(fs.readFileSync(p, 'utf8'))) acc.push(p + '#style'); } catch {} }
  }
  return acc;
}

const findings = [];
function scan(files) {
  for (const f of files) {
    const rs = rules(f);
    const hovers = rs.filter(r => /:hover/.test(r.sel) && /box-shadow/.test(r.body));
    const actives = rs.filter(r => /:active/.test(r.sel) && /box-shadow/.test(r.body));
    for (const act of actives) {
      for (const hov of hovers) {
        if (base(act.sel) !== base(hov.sel)) continue;
        const sA = spec(act.sel), sH = spec(hov.sel);
        const d = cmp(sH, sA);
        if (d > 0 || (d === 0 && hov.at > act.at)) {
          findings.push({ file: path.relative(root, f.replace(/#style$/, ' (inline style)')), active: act.sel, hover: hov.sel, activeSpec: sA.join(','), hoverSpec: sH.join(','), why: d > 0 ? 'hover is more specific' : 'equal specificity, hover comes later' });
        }
      }
    }
  }
}

if (argv.includes('--self-test')) {
  const os = await import('node:os');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'press-'));
  const mk = (name, css) => { const p = path.join(tmp, name); fs.writeFileSync(p, css); return p; };
  const bad = mk('bad.css', ':is(button,.btn):hover:not(:disabled):not([aria-disabled="true"]){box-shadow:0 4px 10px #000}\n:is(button,.btn):active:not(:disabled){box-shadow:inset 0 2px 4px #000;transform:translateY(1px)}\n');
  const good = mk('good.css', ':is(button,.btn):hover:not(:disabled):not([aria-disabled="true"]){box-shadow:0 4px 10px #000}\n:is(button,.btn):active:not(:disabled):not([aria-disabled="true"]){box-shadow:inset 0 2px 4px #000}\n');
  const before = findings.length; scan([bad]); const caught = findings.length - before;
  const before2 = findings.length; scan([good]); const clean = findings.length - before2;
  const okc = caught === 1 && clean === 0;
  console.log(okc ? 'PASS self-test: the shorter :active is reported and the matched one is not' : `FAIL self-test: caught ${caught}, false positives ${clean}`);
  process.exit(okc ? 0 : 1);
}

const files = roots.length ? roots.flatMap(r => walk(path.resolve(root, r))) : walk(root);
scan(files);
if (asJson) { console.log(JSON.stringify({ findings, files: files.length }, null, 1)); process.exit(findings.length ? 1 : 0); }
for (const f of findings) {
  console.log(`${f.file}\n  active: ${f.active}   [${f.activeSpec}]\n  hover:  ${f.hover}   [${f.hoverSpec}]\n  -> ${f.why}: the pressed state cannot be seen while the pointer is over the control`);
}
console.log(findings.length ? `FAIL: ${findings.length} pressed rule(s) outranked by hover, across ${files.length} stylesheet(s)` : `PASS: no pressed rule is outranked by hover, across ${files.length} stylesheet(s)`);
process.exit(findings.length ? 1 : 0);
