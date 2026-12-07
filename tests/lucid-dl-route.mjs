#!/usr/bin/env node
/*
 * /dl/<os> must pass the caller's query through to the download worker.
 *
 * The worker caches the release list for 600s and documents ?refresh=1 as the way past it. The site's
 * /dl route dropped the query on its 302, so for up to ten minutes after a release /dl/mac answered
 * with the previous tag and no caller could force a fresh answer. Measured on 1.9.26: /dl/mac ->
 * lucid-mac-v1.9.25 while datum-dl/latest/lucid/mac?refresh=1 -> lucid-mac-v1.9.26.
 *
 * Run: node tests/lucid-dl-route.mjs
 */
import { readFileSync } from 'node:fs';

const W = readFileSync('lucid-web/_worker.js', 'utf8');
const failures = [];

function check(name, fn) {
  try { console.log('  ok   ' + name + ' - ' + fn()); }
  catch (e) { failures.push(name); console.log('  FAIL ' + name + ' - ' + e.message); }
}
function assert(cond, msg) { if (!cond) throw new Error(msg); }

check('the /dl route forwards the query to the download worker', () => {
  const call = W.match(/handleDl\(url\.pathname[^;]*\);/);
  assert(call, 'no /dl call site found');
  assert(/url\.search/.test(call[0]), 'the /dl call site drops the query string: ' + call[0]);
  const fn = W.slice(W.indexOf('async function handleDl'), W.indexOf('async function handleDl') + 900);
  assert(/\+ \(search \|\| ''\)/.test(fn), 'handleDl builds its redirect without the query');
  return 'query preserved on the 302';
});

console.log('\n' + (failures.length ? failures.length + ' failed' : '1 passed, 0 failed'));
process.exit(failures.length ? 1 : 0);
