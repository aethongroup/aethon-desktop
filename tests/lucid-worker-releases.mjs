#!/usr/bin/env node
/* A release list read must page, or not exist.
 *
 * The IDENT lane found a one-page reader in this worker: releases?per_page=100, newest lucid-* tag by
 * prefix. On 2026-12-15 that repo took 300 releases in a day, so a hundred foreign releases can land
 * between two LUCID cuts and the prefix would fall off the page.
 *
 * The reader here was dead - nothing called it, because every download resolves through datum-dl - so
 * it was removed rather than paged. This test is what keeps a reader from coming back in the shape that
 * breaks: any releases? fetch in lucid-web must sit inside a loop that names a bound.
 *
 *   node tests/lucid-worker-releases.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const files = ['lucid-web/_worker.js', 'lucid-web/sw.js', 'lucid-web/app.js', 'lucid-web/native.js'];
let bad = 0;
const fail = (m) => { bad++; console.log('FAIL ' + m); };
const ok = (m) => console.log('ok   ' + m);

for (const f of files) {
  if (!fs.existsSync(f)) continue;
  const src = fs.readFileSync(f, 'utf8');
  const lines = src.split('\n');
  lines.forEach((line, i) => {
    if (!/releases\?per_page=|releases\?[^'"`]*per_page/.test(line)) return;
    /* The shape that is allowed: a fetch inside a loop with a named bound, i.e. a MAX_PAGES-like
       constant in the same file and a `while`/`for` around it. Anything else is the one-page read. */
    const hasBound = /MAX_RELEASE_PAGES|PAGE_LIMIT|MAX_PAGES/.test(src);
    const loop = /\b(for|while)\s*\(/.test(lines.slice(Math.max(0, i - 25), i + 1).join('\n'));
    if (!hasBound || !loop) {
      fail(`${f}:${i + 1} reads one page of releases with no named bound and no loop: ${line.trim().slice(0, 90)}`);
    }
  });
}
if (!bad) ok('no single-page release reader in ' + path.basename('lucid-web'));

/* The guard has to be able to go red, or it is decoration. */
const sample = "const r = await fetch('https://api.github.com/repos/x/y/releases?per_page=100');";
const wouldCatch = /releases\?per_page=/.test(sample) && !/MAX_RELEASE_PAGES|PAGE_LIMIT|MAX_PAGES/.test(sample);
if (!wouldCatch) fail('the detector does not catch the shape it exists for');
else ok('the detector catches the one-page shape');

console.log(bad ? `FAIL: ${bad} finding(s)` : 'PASS: no single-page release reader');
process.exit(bad ? 1 : 0);
