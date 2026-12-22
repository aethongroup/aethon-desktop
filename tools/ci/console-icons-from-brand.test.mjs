#!/usr/bin/env node
/* The console's icons are the brand set, read at build time - and this is what says so.
 *
 * On 2026-12-22 the deploy was red at "The web tree is what this console produces" because the console's
 * sources still held a `var ICONS = {...}` of four base64 PNGs from before the brand set moved to the bare
 * mark. The console served 192/512 at 100% opaque with a mean colour of (22,32,46) - a plate - and the web
 * tree was written from that same copy. Regenerating would have put the plate back, so the copy is gone and
 * both surfaces read brand/icons/sentrix through tools/brand/icon-set.mjs.
 *
 * This test plants each way that could come apart again, one at a time, and requires each to fail:
 *   no embedded copy    a `var ICONS =` declaration back inside ident-console/src would be a second master
 *   the same bytes      what the build hands the Worker is the brand file, byte for byte
 *   the tree too        ident-web's four icons are the brand set (three read, one derived)
 *   the derived 180     a 180 pixel icon that draws the 512's ink and is not a plate
 *   refuses a bad file  a brand icon at the wrong size stops the build instead of being served
 *   refuses a missing   a brand set with no icon-512 stops the build instead of shipping nothing
 *
 * Run: node tools/ci/console-icons-from-brand.test.mjs
 */
import { readFileSync, readdirSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { productIcons, decodePng, inkShare, encodePng } from '../brand/icon-set.mjs';

const repo = fileURLToPath(new URL('../..', import.meta.url));
const sha = (b) => createHash('sha256').update(b).digest('hex');
let failed = 0;
const say = (ok, name, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' - ' + detail : ''}`);
  if (!ok) failed++;
};

/* 1. The embedded copy is gone. A base64 PNG under a `var ICONS` declaration in src/ is the second master
 *    this change removed; a page that inlines a favicon is a different thing and is left alone. */
const srcDir = join(repo, 'ident-console/src');
const carriers = readdirSync(srcDir).filter((f) => f.endsWith('.mjs'))
  .filter((f) => /^\s*var ICONS\s*=/m.test(readFileSync(join(srcDir, f), 'utf8')));
say(carriers.length === 0, 'ident-console/src declares no embedded ICONS', carriers.length ? `found in ${carriers.join(', ')}` : 'the brand set is the only copy');

/* 2. What the build hands the Worker is the brand file. */
const icons = productIcons('sentrix', repo);
for (const [key, file] of [['icon-192', 'icon-192.png'], ['icon-512', 'icon-512.png'], ['icon-maskable', 'icon-maskable.png']]) {
  const brand = readFileSync(join(repo, 'brand/icons/sentrix', file));
  const served = Buffer.from(icons[key], 'base64');
  say(sha(served) === sha(brand), `the console serves brand/icons/sentrix/${file} byte for byte`, `${sha(served).slice(0, 12)} (${served.length} bytes)`);
}

/* 3. The web tree is the same set. Three are read, so they must equal the files; the 180 is derived, so it is
 *    judged by what it draws rather than by its bytes. */
for (const [key, file] of [['icon-192', 'icon-192.png'], ['icon-512', 'icon-512.png'], ['icon-maskable', 'icon-maskable.png']]) {
  const tree = readFileSync(join(repo, 'ident-web', file));
  const brand = readFileSync(join(repo, 'brand/icons/sentrix', file));
  say(sha(tree) === sha(brand), `ident-web/${file} is the brand file`, sha(tree).slice(0, 12));
}

/* 4. The derived 180 draws the 512's ink and is not a plate. The plate this replaces was 100% opaque with a
 *    mean colour of (22,32,46); the bare mark is about 20.7% ink at (82,126,170). */
const touch = decodePng(readFileSync(join(repo, 'ident-web/apple-touch-icon.png')), 'ident-web/apple-touch-icon.png');
const big = decodePng(readFileSync(join(repo, 'brand/icons/sentrix/icon-512.png')), 'brand/icons/sentrix/icon-512.png');
const touchInk = inkShare(touch), bigInk = inkShare(big);
say(touch.width === 180 && touch.height === 180, 'apple-touch-icon is 180x180 as the link declares', `${touch.width}x${touch.height}`);
say(Math.abs(touchInk - bigInk) < 0.02, 'apple-touch-icon draws the 512 mark, not a plate', `ink ${(touchInk * 100).toFixed(1)}% vs ${(bigInk * 100).toFixed(1)}%`);

/* 5 and 6. The reader refuses rather than serving something wrong. Each case plants a brand set of its own,
 *    so nothing here can pass by reading the real one. */
const scratch = join(repo, '.icon-set-test');
const plant = (files) => {
  rmSync(scratch, { recursive: true, force: true });
  mkdirSync(join(scratch, 'brand/icons/sentrix'), { recursive: true });
  for (const [name, size] of Object.entries(files)) {
    const rgba = Buffer.alloc(size * size * 4, 255);
    writeFileSync(join(scratch, 'brand/icons/sentrix', name), encodePng(size, size, rgba));
  }
};
try {
  plant({ 'icon-192.png': 192, 'icon-512.png': 256, 'icon-maskable.png': 512 });
  let refused = null;
  try { productIcons('sentrix', scratch); } catch (e) { refused = e.message; }
  say(!!refused && /256x256/.test(refused), 'a 512 file at 256 pixels stops the build', refused || 'it was served');

  plant({ 'icon-192.png': 192, 'icon-maskable.png': 512 });
  let missing = null;
  try { productIcons('sentrix', scratch); } catch (e) { missing = e.message; }
  say(!!missing && /icon-512\.png/.test(missing), 'a brand set with no icon-512 stops the build', missing || 'it shipped without one');
} finally {
  rmSync(scratch, { recursive: true, force: true });
}

console.log(failed ? `FAIL: ${failed} case(s) did not hold` : 'PASS: the console and its web tree read the brand set, and the reader refuses a wrong one');
process.exit(failed ? 1 : 0);
