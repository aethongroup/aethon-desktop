#!/usr/bin/env node
/* The version the page reports has to be the version the page is.
 *
 * LUCID's page carried <meta name="lucid-build" content="v823"> next to a <meta name="build"
 * content="v774"> that nothing had updated since the day it was typed. Every gate that reads
 * lucid-build said the site was current, and the stamp a person or a tool reads said it was 42
 * builds behind. So this reads the served page and the served service worker and fails unless the
 * three numbers that describe one build agree: the stamp the page reports, the build id the app
 * uses, and the cache name the service worker was built with.
 *
 * Usage:
 *   node tools/release/build-stamp-gate.mjs --base https://lucid-aethon.pages.dev
 *   node tools/release/build-stamp-gate.mjs --dir lucid-web          (the tree, before a deploy)
 *   node tools/release/build-stamp-gate.mjs --selftest               (planted mismatch, expect red)
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const BASE = (opt('base', '') || '').replace(/\/+$/, '');
const DIR = opt('dir', '');

const grab = (html, name) => {
  const m = html.match(new RegExp(`<meta name="${name}" content="([^"]*)"`));
  return m ? m[1] : null;
};
const cacheName = (sw) => { const m = sw.match(/const C\s*=\s*"([^"]*)"/); return m ? m[1] : null; };

export function compare(label, page, sw) {
  const reported = grab(page, 'build');
  const appBuild = grab(page, 'lucid-build');
  const cache = cacheName(sw);
  const fails = [];
  if (!reported) fails.push(`${label}: the page carries no <meta name="build">, so it reports no version at all`);
  if (!appBuild) fails.push(`${label}: the page carries no <meta name="lucid-build">, so the app has no build id`);
  if (!cache) fails.push(`${label}: the service worker names no cache version`);
  if (reported && appBuild && reported !== appBuild) fails.push(`${label}: the page reports ${reported} but its app build is ${appBuild}`);
  if (appBuild && cache && appBuild !== cache) fails.push(`${label}: the app build is ${appBuild} but the service worker cache is ${cache}`);
  return { fails, reported, appBuild, cache };
}

if (args.includes('--selftest')) {
  const page = '<meta name="lucid-build" content="v900">\n<meta name="build" content="v774">';
  const sw = 'const C = "v900";';
  const r = compare('planted', page, sw);
  const caught = r.fails.length === 1 && /reports v774/.test(r.fails[0]);
  const ok = compare('planted-good', '<meta name="lucid-build" content="v900"><meta name="build" content="v900">', sw);
  console.log(caught ? 'selftest ok: a stale reported stamp fails, naming both numbers' : 'selftest FAILED: a stale stamp was not caught');
  console.log(ok.fails.length === 0 ? 'selftest ok: agreeing stamps pass' : 'selftest FAILED: agreeing stamps were rejected');
  process.exit(caught && ok.fails.length === 0 ? 0 : 1);
}

let page, sw, label;
if (BASE) {
  const pageRes = await fetch(`${BASE}/?r=${Date.now()}`, { headers: { 'cache-control': 'no-cache' } });
  page = await pageRes.text();
  const swRes = await fetch(`${BASE}/sw.js?r=${Date.now()}`, { headers: { 'cache-control': 'no-cache' } });
  sw = await swRes.text();
  label = BASE;
} else if (DIR) {
  page = readFileSync(join(DIR, 'index.html'), 'utf8');
  sw = readFileSync(join(DIR, 'sw.js'), 'utf8');
  label = DIR;
} else {
  console.error('give --base <url> or --dir <tree>'); process.exit(2);
}

const r = compare(label, page, sw);
for (const f of r.fails) console.log(`FAIL ${f}`);
if (r.fails.length) process.exit(1);
console.log(`PASS: ${label} reports ${r.reported}, its app build is ${r.appBuild}, and its service worker cache is ${r.cache} - one build, three agreeing numbers`);
