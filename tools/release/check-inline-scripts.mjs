#!/usr/bin/env node
/* A page whose own inline script does not parse cannot work, so it must never be at a URL.

   2026-12-14: ORION's shell went live and drew nothing - wallpaper and a clock, no desktop - because a CSS
   rule had been inserted inside a JavaScript string in the page's inline script, which broke the parse of the
   whole script. The shell never built, the page served, and the only reason anyone found out is that a video
   of it came back black and somebody looked at the frames. An hour of a live page that could not work.

   The check costs seconds and needs no browser: extract every inline script from the page and ask node to
   parse it. That names the file and the line, where a console read needs a browser and a person watching.

   What it does NOT do: fetch anything, run the page, or judge style. A script that parses but does nothing is
   not this check's business; a script that does not parse is nobody's business being at a URL.

   Exit 0 every inline script parses, 1 at least one does not (named with its line), 3 could not run (no node,
   a page that could not be read), 4 the page carries no inline script at all - declared, not assumed, because
   a page with nothing to check is not a pass.

   usage: node tools/release/check-inline-scripts.mjs <page.html> [...]
          node tools/release/check-inline-scripts.mjs --self-test
*/
import { readFileSync, existsSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { whyFailed } from '../ci/child-failure.mjs';
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

// Scripts that are not JavaScript. A page may carry JSON or a template inside a <script> tag and neither is
// code: checking those as JavaScript would report a syntax error about data, which is a false red.
const NOT_JS = new Set(['application/json', 'application/ld+json', 'importmap', 'text/template',
                        'text/x-template', 'text/html', 'application/x-template',
                        // text/plain is a data block by definition, and PRISM's page keeps its licence text in
                        // one. Checking it as JavaScript reported "1 of 20 inline script(s) do not parse" for
                        // a page whose scripts were all fine, and the deploy refused to upload because of
                        // prose (measured 2026-12-14, prism-web-deploy run 49377412598).
                        'text/plain', 'text/markdown', 'text/x-handlebars-template']);

export function inlineScripts(html) {
  // Returns [{code, type, startLine}] for every <script> with no src. The start line is where the script's
  // content begins in the page, so a reported line can be turned into a page line.
  const out = [];
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    const attrs = m[1] || '';
    if (/\bsrc\s*=/i.test(attrs)) continue;
    const tm = /\btype\s*=\s*["']?([^"'\s>]+)/i.exec(attrs);
    const type = (tm ? tm[1] : 'text/javascript').toLowerCase();
    if (NOT_JS.has(type)) continue;
    const before = html.slice(0, m.index + m[0].indexOf('>') + 1);
    const startLine = before.split('\n').length;
    out.push({ code: m[2], type, startLine });
  }
  return out;
}

function nodeCheck(code, type, dir, n, startLine) {
  // node --check parses without running. A module is checked as a module, because a page's type="module"
  // script legitimately carries import statements that a classic script may not.
  const ext = type === 'module' ? '.mjs' : '.js';
  const f = join(dir, `inline-${n}${ext}`);
  writeFileSync(f, code);
  try {
    execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' });
    return null;
  } catch (e) {
    /* A child that failed is reported through whyFailed, so the row names how it ended as well as what it
       said. The catch rule (tools/ci/lint-child-failures.py) failed this line on run 49350872397 - the
       sentence carried node's output but never its exit status, and a check killed by a signal prints
       neither. Taken as a one-line mechanical fix, the way the same rule was taken in build-id-fleet.mjs,
       so the wording lives in one place. */
    const err = (e.stderr || e.stdout || Buffer.from('')).toString() || whyFailed(e);
    // The line node reports is a line of the temp file. Say the page's line instead: a number a person has to
    // translate is a number they will not use. The first line of node's message carries "<file>:<line>".
    const out = err.trim().split('\n').filter(Boolean).slice(0, 3).map((ln) => {
      const m = /^\S*inline-\d+\.m?js:(\d+)/.exec(ln);
      return m ? ln.replace(/^\S*inline-\d+\.m?js:(\d+)/, `page line ${Number(m[1]) + startLine - 1}`) : ln;
    });
    return out.join(' | ');
  }
}

export function check(pagePath, opts = {}) {
  let html;
  try {
    html = readFileSync(pagePath, 'utf8');
  } catch (e) {
    return { rc: 3, why: `${pagePath} could not be read (${e.message}), so whether its inline scripts parse was not measured` };
  }
  const scripts = inlineScripts(html);
  if (scripts.length === 0) {
    return { rc: 4, why: `${pagePath} carries no inline script, so there is nothing for this check to parse` };
  }
  const dir = opts.dir || mkdtempSync(join(tmpdir(), 'inline-'));
  const bad = [];
  scripts.forEach((s, i) => {
    const err = nodeCheck(s.code, s.type, dir, i, s.startLine);
    if (err) bad.push({ index: i, type: s.type, startLine: s.startLine, err });
  });
  if (bad.length) {
    return { rc: 1, bad, scripts: scripts.length, why: `${pagePath}: ${bad.length} of ${scripts.length} inline script(s) do not parse` };
  }
  return { rc: 0, scripts: scripts.length, why: `${pagePath}: all ${scripts.length} inline script(s) parse` };
}

const CASES_DECLARED = 7;
if ((IS_PROGRAM && process.argv.includes('--self-test'))) {
  const dir = mkdtempSync(join(tmpdir(), 'inline-st-'));
  const page = (name, body) => { const f = join(dir, name); writeFileSync(f, body); return f; };
  let cases = 0;
  const st = (ok, label) => { cases += 1; console.log((ok ? 'ok   ' : 'FAIL ') + label); if (!ok) process.exitCode = 1; };

  st(check(page('good.html', '<body><script>var a = 1; if (a) { console.log(a); }</script></body>')).rc === 0,
     'a page whose inline script parses passes');
  st(check(page('bad.html', '<body><script>var a = 1; const s = "unterminated;</script></body>')).rc === 1,
     'a page whose inline script does not parse fails - the ORION shape, a string broken open');
  st(check(page('css.html', '<body><script>var s = "ok";\n.x { color: red; }\n</script></body>')).rc === 1,
     'a CSS rule inside a JavaScript string is a parse error and is caught');
  st(check(page('src.html', '<body><script src="/app.js"></script></body>')).rc === 4,
     'a page with no inline script is not-applicable rather than a pass');
  st(check(page('json.html', '<body><script type="application/json">{"a": 1,}</script></body>')).rc === 4,
     'a JSON block is not JavaScript and is not parsed as code');
  // PRISM's licence text lives in a text/plain block. Read as JavaScript it is a syntax error about prose,
  // and the page it belonged to was refused a deploy for it.
  const plain = page('plain.html', '<body><script>var a = 1;</script><script type="text/plain">PRISM open-source licences - MIT: permission is hereby granted, free of charge</script></body>');
  st(check(plain).rc === 0, 'a text/plain block is data, not code, and does not fail the page it sits in');
  const two = page('two.html', '<body><script>var ok = 1;</script><script type="module">import x from "y"; var b = ;</script></body>');
  const r = check(two);
  st(r.rc === 1 && r.bad.length === 1 && r.bad[0].index === 1,
     'with two scripts, the broken second one is the one named');
  console.log(`check-inline-scripts self-test: ${cases - (process.exitCode ? 1 : 0)} of ${CASES_DECLARED} cases behaved`);
  if (cases !== CASES_DECLARED) { console.log(`FAIL: ${cases} cases ran and ${CASES_DECLARED} were declared`); process.exitCode = 1; }
  process.exit(process.exitCode || 0);
}

/* THIS FILE'S CLI RUNS ONLY WHEN THIS FILE IS THE PROGRAM. It ran on import until 2027-01-02: a module
   that imported inlineScripts() for its own check got this file's argument parser instead, which read that
   module's flags as page paths and exited on them. The self-test above already had this guard; the command
   did not. */
if (IS_PROGRAM) {
  // --allow-empty: a page with no inline script is NOT-APPLICABLE, and a deploy that publishes such a page must
  // not fail on that. The line is still printed, so a reader sees the check ran and found nothing to parse.
  const argv = process.argv.slice(2);
  const allowEmpty = argv.includes('--allow-empty');
  const pages = argv.filter((a) => a !== '--allow-empty');
  if (pages.length === 0) {
    console.log('usage: node tools/release/check-inline-scripts.mjs <page.html> [...] | --self-test');
    process.exit(2);
  }
  let worst = 0;
  for (const p of pages) {
    if (!existsSync(p)) {
      console.log(`COULD-NOT-RUN: ${p} is not there, so whether its inline scripts parse was not measured`);
      worst = Math.max(worst, 3);
      continue;
    }
    const r = check(p);
    if (r.rc === 0) { console.log(`PASS: ${r.why}`); }
    else if (r.rc === 4) { console.log(`NOT-APPLICABLE: ${r.why}`); }
    else if (r.rc === 3) { console.log(`COULD-NOT-RUN: ${r.why}`); }
    else {
      console.log(`FAIL: ${r.why}`);
      for (const b of r.bad) {
        console.log(`  script ${b.index + 1} (type=${b.type}) starts at page line ${b.startLine}: ${b.err}`);
      }
    }
    worst = Math.max(worst, (r.rc === 4 && allowEmpty) ? 0 : r.rc);
  }
  process.exit(worst);
}
