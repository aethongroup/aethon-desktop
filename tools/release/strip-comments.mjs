#!/usr/bin/env node
/* strip-comments.mjs - a link inside a comment is not a link a person can click.
 *
 * On 2026-12-21 download-links.mjs reported six dead PRISM links that were all inside a block comment recording
 * why that route was abandoned. The live sheet was already fixed and every option answered 302 to the published
 * file. The check's sentence - "a person can click this and it is dead" - was not what it measured, and a check
 * whose sentence is wrong gets argued with until somebody switches it off.
 *
 * So the scan reads code, not prose. This walks the text once, tracking the states that matter - single and
 * double quotes, template literals, line and block comments - and returns the same text with the comments
 * blanked out. It is deliberately small and deliberately tested in both directions: a URL in a string survives,
 * a URL in a comment does not, and the third case is the one that catches a lazy implementation - code that
 * follows a comment must still be there, so a stripper that returned '' would fail.
 *
 * Usage:
 *   strip-comments.mjs --file path [--print]
 *   strip-comments.mjs --selftest
 */
import { readFileSync } from 'node:fs';
import { extname } from 'node:path';
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

export function stripComments(text, kind = 'js') {
  if (kind === 'json') return text;
  if (kind === 'html') {
    // An HTML comment, and then the JS inside <script> blocks, which is where a link usually lives.
    const noHtml = text.replace(/<!--[\s\S]*?-->/g, (m) => ' '.repeat(m.length));
    return noHtml.replace(/(<script\b[^>]*>)([\s\S]*?)(<\/script>)/gi, (m, open, body, close) => open + stripComments(body, 'js') + close);
  }
  let out = '';
  let i = 0;
  const n = text.length;
  while (i < n) {
    const c = text[i];
    const next = text[i + 1];
    if (c === '/' && next === '/') {
      const end = text.indexOf('\n', i);
      const stop = end === -1 ? n : end;
      out += ' '.repeat(stop - i);
      i = stop;
      continue;
    }
    if (c === '/' && next === '*') {
      const end = text.indexOf('*/', i + 2);
      const stop = end === -1 ? n : end + 2;
      // Blank, but keep the newlines so line numbers in a finding still mean something.
      out += text.slice(i, stop).replace(/[^\n]/g, ' ');
      i = stop;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') {
      const quote = c;
      let j = i + 1;
      while (j < n) {
        if (text[j] === '\\') { j += 2; continue; }
        if (text[j] === quote) { j += 1; break; }
        j += 1;
      }
      out += text.slice(i, j);
      i = j;
      continue;
    }
    out += c;
    i += 1;
  }
  return out;
}

export function kindOf(file) {
  const e = extname(file).toLowerCase();
  if (e === '.json' || e === '.webmanifest') return 'json';
  if (e === '.html' || e === '.htm') return 'html';
  return 'js';
}

function selftest() {
  const fails = []; let n = 0;
  const want = (c, m) => { n++; console.log((c ? 'PASS self-test: ' : 'SELF-TEST FAIL: ') + m); if (!c) fails.push(m); };
  const live = 'const u = "https://prism-axd.pages.dev/download?os=mac";';
  const block = '/* was https://prism-axd.pages.dev/download?os=win, abandoned */';
  const line = '// https://datum-dl.pages.dev/dl/prism/ old route';

  const s1 = stripComments(live);
  want(s1.includes('https://prism-axd.pages.dev/download?os=mac'), 'a URL in a string survives - that is a link a person can click');
  const s2 = stripComments(block);
  want(!s2.includes('prism-axd.pages.dev'), 'a URL in a block comment does not survive - nothing can click it');
  const s3 = stripComments(line);
  want(!s3.includes('datum-dl.pages.dev'), 'a URL in a line comment does not survive');
  const s4 = stripComments('const a = 1; /* gone */ const b = "kept";');
  want(s4.includes('const a = 1') && s4.includes('const b = "kept"'), 'code on both sides of a comment survives, so a stripper that returned nothing would fail here');
  const s5 = stripComments('const s = "a /* not a comment */ b";');
  want(s5.includes('/* not a comment */'), 'a comment marker inside a string is not treated as a comment');
  const s6 = stripComments('const t = `https://x.pages.dev/dl/${name}`;');
  want(s6.includes('https://x.pages.dev/dl/'), 'a URL inside a template literal survives');
  const s7 = stripComments('<p>hi</p><!-- https://x.pages.dev/dead --><script>var u="https://x.pages.dev/live.exe";</script>', 'html');
  want(!s7.includes('dead') && s7.includes('https://x.pages.dev/live.exe'), 'in HTML the comment goes and the script string stays');
  const s8 = stripComments('{"u":"https://x.pages.dev/a.json"}', 'json');
  want(s8.includes('https://x.pages.dev/a.json'), 'JSON is left alone - it has no comments');
  const s9 = stripComments(block).split('\n').length === block.split('\n').length;
  want(s9, 'blanking a comment keeps its newlines, so a line number in a finding still means something');

  if (fails.length) { console.log('SELF-TEST FAIL: ' + fails.length + ' case(s)'); return 1; }
  console.log(`selftest passed: ${n} cases, none of them needing the network`);
  return 0;
}

if ((IS_PROGRAM && process.argv.includes('--selftest'))) process.exit(selftest());
const i = process.argv.indexOf('--file');
if (i >= 0) {
  const f = process.argv[i + 1];
  const out = stripComments(readFileSync(f, 'utf8'), kindOf(f));
  if (process.argv.includes('--print')) console.log(out);
  else console.log(`${f}: ${out.length} bytes after stripping comments`);
}
