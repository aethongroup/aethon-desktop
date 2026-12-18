#!/usr/bin/env node
/* i18n-fallback-scan.mjs - a fallback that can never run is not a fallback.
 *
 * Why this exists: a translator that answers a missing key with a placeholder ("[[activities]]") answers with
 * something TRUTHY, so the idiom `t('activities') || 'Activities'` never reaches its fallback and the reader sees
 * brackets. That is a check that looks like it handles the case and cannot - the same class as a gate that grades
 * its own inputs. It is invisible to every coverage number, because the key is missing and the string is present.
 *
 * Two facts are measured, and they are kept apart on purpose:
 *   1. the call sites: `<translator>(...) || <fallback>` and the `??` and ternary forms;
 *   2. the translators: what each one returns for a key it does not have. A bracketed placeholder, the key
 *      itself, and undefined are three different answers, and only the first two make the fallback dead.
 *
 * The scan refuses to guess a file's meaning from a truncated read: a file too large to read whole is reported as
 * skipped, and a run that read no file exits 3 rather than passing on an empty read.
 *
 *   node tools/release/i18n-fallback-scan.mjs --tree . --tree /tmp/orion-web
 *   node tools/release/i18n-fallback-scan.mjs --selftest
 *
 * Exit: 0 nothing to refuse, 1 a dead fallback, 3 read nothing.
 */
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const many = (k) => argv.map((a, i) => (a === '--' + k ? argv[i + 1] : null)).filter(Boolean);
const EXT = new Set(['.js', '.mjs', '.html', '.java', '.kt']);
/* A big file is read whole: the shell that carries the defect is a single 1.7 MB index.html, and skipping it
   because of its size is the blind spot this tool exists to avoid. Only a file too big to hold in memory is
   skipped, and it is named when it is. */
const MAX_BYTES = 24_000_000;
/* The names a translator goes by in this fleet. A name not here is not swept, and the run says which names it
 * used, so "nothing found" cannot be mistaken for "nothing looked at". */
const NAMES = ['t', 'T', 'tr', '_t', 'i18n.t', 'L10n.t', 'tr_', 'translate'];
const CALL = new RegExp('(?:^|[^\\w.])(' + NAMES.map((n) => n.replace('.', '\\.')).join('|') + ')\\(([^()]*(?:\\([^()]*\\)[^()]*)*)\\)\\s*(\\|\\||\\?\\?|\\?)', 'g');
/* What a translator answers for a key it does not have. Three shapes, three different consequences. */
const TRANSLATOR_DEF = /(?:function\s+(\w+)\s*\(|(?:const|let|var)\s+(\w+)\s*=\s*(?:function\s*)?\()/g;

function walk(dir, out, skipped) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
  for (const e of entries) {
    if (e.name === 'node_modules' || e.name === '.git') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { walk(p, out, skipped); continue; }
    if (!EXT.has(path.extname(e.name))) continue;
    /* This tool's own comments and self-test carry the idiom as text, and a scanner that reports itself is a
       scanner nobody reads. */
    if (e.name === 'i18n-fallback-scan.mjs') continue;
    let st; try { st = fs.statSync(p); } catch (err) { continue; }
    if (st.size > MAX_BYTES) { skipped.push(p + ' (' + Math.round(st.size / 1024) + ' kB)'); continue; }
    out.push(p);
  }
}

function scanFile(file) {
  const text = fs.readFileSync(file, 'utf8');
  const sites = [];
  CALL.lastIndex = 0;
  let m;
  let lineNo = 1, counted = 0;
  while ((m = CALL.exec(text)) !== null) {
    const name = m[1];
    const args = m[2].trim();
    const op = m[3];
    /* `$t()` with no argument is a state test, not a translation */
    if (!args) continue;
    /* a defect quoted in a comment is not a defect: skip line and block comment text */
    const before = text.slice(Math.max(0, m.index - 120), m.index);
    if (/\/\/[^\n]*$/.test(before) || /\/\*(?:(?!\*\/)[\s\S])*$/.test(before)) continue;
    for (let i = counted; i < m.index; i++) if (text.charCodeAt(i) === 10) lineNo++;
    counted = m.index;
    const from = Math.max(0, m.index - 30);
    sites.push({ line: lineNo, name, args: args.slice(0, 60), op,
      snippet: text.slice(from, m.index + 90).replace(/\s+/g, ' ').trim().slice(0, 130) });
  }
  return sites;
}

/* What each translator answers for a missing key, read from its own definition. */
function translatorAnswers(text) {
  const out = [];
  const re = /(?:function\s+(\w+)\s*\([^)]*\)\s*\{|(?:const|let|var)\s+(\w+)\s*=\s*(?:\([^)]*\)|\w+)\s*=>\s*\{?)/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    const name = m[1] || m[2];
    if (!NAMES.includes(name)) continue;
    const body = text.slice(m.index, Math.min(text.length, m.index + 600));
    let answer = 'unknown';
    if (/\[\['|'\[\['|"\[\["|\[\["|\[\[`/.test(body)) answer = 'bracketed placeholder';
    else if (/\|\|\s*k\b|return\s+k\b|return\s+key\b/.test(body)) answer = 'the key itself';
    else if (/\|\|\s*''|\|\|\s*""|return\s+''|return\s+""/.test(body)) answer = 'empty string';
    else if (/return\s+(null|undefined)/.test(body)) answer = 'undefined';
    if (answer !== 'unknown') out.push({ name, answer });
  }
  return out;
}

function selftest() {
  let bad = 0;
  const ok = (c, m) => { if (!c) { bad++; console.log('self-test FAILED: ' + m); } };
  const dir = fs.mkdtempSync('/tmp/fallback-');
  fs.writeFileSync(path.join(dir, 'a.js'), [
    "const t = (k) => (I18N[lang] || I18N.ar)[k] || ('[[' + k + ']]');",
    "const label = t('activities') || 'Activities';",
    "const fine = t('done');",
    "const alsoFine = t('x') === undefined ? 'fallback' : t('x');",
  ].join('\n'));
  fs.writeFileSync(path.join(dir, 'b.js'), "const t = (k) => DICT[k];\nconst s = t('missing') || 'English';\n");
  const files = []; const skipped = [];
  walk(dir, files, skipped);
  ok(files.length === 2, 'two files read');
  const a = scanFile(path.join(dir, 'a.js'));
  ok(a.length === 1 && a[0].args === "'activities'", 'the dead-fallback site is found, the plain call is not');
  const answers = translatorAnswers(fs.readFileSync(path.join(dir, 'a.js'), 'utf8'));
  ok(answers.some((x) => x.answer === 'bracketed placeholder'), 'a bracketed placeholder is named');
  const b = translatorAnswers(fs.readFileSync(path.join(dir, 'b.js'), 'utf8'));
  ok(b.length === 0, 'a translator with no fallback in its body is not claimed to have one');
  fs.rmSync(dir, { recursive: true, force: true });
  if (bad) { console.log('self-test FAILED: ' + bad); process.exit(1); }
  console.log('self-test PASS');
  process.exit(0);
}

if (argv.includes('--selftest')) selftest();

const trees = many('tree');
if (!trees.length) { console.error('usage: --tree <dir> [--tree <dir>] | --selftest'); process.exit(2); }
const files = []; const skipped = [];
for (const t of trees) walk(t, files, skipped);
if (!files.length) { console.log('COULD-NOT-RUN: no .js/.mjs/.html/.java/.kt file was read in ' + trees.join(', ')); process.exit(3); }

let findings = 0, dead = 0;
const byTree = new Map();
for (const f of files) {
  let sites; let text;
  try { text = fs.readFileSync(f, 'utf8'); } catch (e) { continue; }
  sites = scanFile(f);
  if (!sites.length) continue;
  const answers = translatorAnswers(text);
  const bracketed = answers.some((a) => a.answer === 'bracketed placeholder' || a.answer === 'the key itself');
  for (const s of sites) {
    findings++;
    const verdict = bracketed ? 'DEAD' : 'live';
    if (bracketed) dead++;
    const line = verdict + ' ' + f + ':' + s.line + '  ' + s.name + '(' + s.args + ') ' + s.op + ' ...  '
      + (bracketed ? '(this translator answers a missing key with ' + (answers.find((a) => a.answer !== 'empty string').answer) + ', so the fallback cannot run)' : '(the translator answers nothing for a missing key, so the fallback runs)');
    if (!byTree.has(f)) byTree.set(f, []);
    byTree.get(f).push(line);
  }
}
for (const [f, lines] of byTree) { console.log('== ' + f); for (const l of lines) console.log('  ' + l); }
console.log('');
console.log('read ' + files.length + ' file(s) of the ' + EXT.size + ' extensions, in ' + trees.length + ' tree(s)'
  + (skipped.length ? '; skipped ' + skipped.length + ' too large to read whole: ' + skipped.slice(0, 3).join(', ') : '')
  + '; translator names swept: ' + NAMES.join(', '));
console.log(findings + ' fallback site(s), ' + dead + ' of them dead');
if (dead) { console.log('FAIL [i18n fallback]: ' + dead + ' call site(s) where a truthy placeholder makes the fallback unreachable'); process.exit(1); }
process.exit(0);
