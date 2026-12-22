#!/usr/bin/env node
/* The committed bundle must be the build of the source beside it.
 *
 * Measured 2026-12-16 in the CORTEX v5.79 archive: public/app.js was 735,507 bytes and carried no
 * reference to src/kernel.js, while src/main.js imports it. The archive had been packaged from a
 * bundle built before the source it claimed to be, and every test in it that read the bundle was
 * measuring a tree nobody had. Rebuilding that same tree produced 891,048 bytes.
 *
 * The build id cannot catch this. It is a hash of the published bytes, so a stale bundle is perfectly
 * consistent with itself: the carriers agree, the deploy gate passes, and the site names a build of
 * code nobody wrote. The only measurement that separates a bundle from its source is to build the
 * source again and compare the bytes. esbuild is deterministic for this input, so this is an exact
 * comparison, not a heuristic: same source, same options, same bytes.
 *
 * Usage: node tools/guard-bundle-freshness.mjs [siteDir] [--self-test]
 * Exit: 0 the bundle is the build of the source; 1 it is not; 3 could not measure.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { BUNDLE_OPTIONS } from './bundle-options.mjs';
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

const short = (buf) => crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);

/* Rebuild the source in memory, with the same options the build ships, and compare it with the file
   the tree carries. The entry point is resolved against the site directory rather than the caller's
   cwd, so the guard measures the tree it was pointed at and not the one it happens to be standing in. */
async function check(site) {
  const bundlePath = path.join(site, 'public', 'app.js');
  if (!fs.existsSync(bundlePath)) {
    return { code: 3, message: 'CANNOT MEASURE: ' + bundlePath + ' is not there, so there is no bundle to compare' };
  }
  if (!fs.existsSync(path.join(site, 'src', 'main.js'))) {
    return { code: 3, message: 'CANNOT MEASURE: ' + path.join(site, 'src', 'main.js') + ' is not there, so there is no source to build' };
  }
  let built;
  try {
    const { build } = require('esbuild');
    const result = await build({ ...BUNDLE_OPTIONS, absWorkingDir: site, write: false, logLevel: 'silent' });
    built = Buffer.from(result.outputFiles[0].contents);
  } catch (error) {
    return { code: 3, message: 'CANNOT MEASURE: the source did not build, so the bundle could not be compared: ' + error.message };
  }
  const committed = fs.readFileSync(bundlePath);
  if (built.equals(committed)) {
    return { code: 0, message: 'the bundle is the build of its source (' + committed.length + ' bytes, ' + short(committed) + ')' };
  }
  let at = 0;
  const limit = Math.min(built.length, committed.length);
  while (at < limit && built[at] === committed[at]) at++;
  return {
    code: 1,
    message: 'FAIL: public/app.js is not the build of src. Committed ' + committed.length + ' bytes (' + short(committed) +
      '), the source builds to ' + built.length + ' bytes (' + short(built) + '), first difference at byte ' + at + '.\n' +
      'The tree carries a bundle older than the source beside it, so everything that reads the bundle is reading code nobody wrote.\n' +
      'Run npm run build and commit public/app.js with the source it came from.',
  };
}

if ((IS_PROGRAM && process.argv.includes('--self-test'))) {
  /* Four cases, because a guard that only ever passes is not evidence. A fresh tree passes; a source
     change the bundle does not carry is refused; a bundle with one byte flipped is refused; a tree with
     no bundle is unmeasurable rather than fine. */
  let fails = 0;
  const say = (ok, msg) => { console.log((ok ? 'PASS self-test: ' : 'SELF-TEST FAIL: ') + msg); if (!ok) fails++; };
  const { build } = require('esbuild');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bundle-fresh-'));
  const make = () => {
    fs.rmSync(tmp, { recursive: true, force: true });
    fs.mkdirSync(path.join(tmp, 'src'), { recursive: true });
    fs.mkdirSync(path.join(tmp, 'public'), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'src', 'dep.js'), 'export const label = "first";\n');
    fs.writeFileSync(path.join(tmp, 'src', 'main.js'), 'import { label } from "./dep.js";\ndocument.title = label;\n');
  };
  const bundle = () => build({ ...BUNDLE_OPTIONS, absWorkingDir: tmp, outfile: path.join(tmp, 'public', 'app.js'), logLevel: 'silent' });

  make();
  await bundle();
  const fresh = await check(tmp);
  say(fresh.code === 0, 'a bundle that is the build of its source passes (' + fresh.message + ')');

  fs.writeFileSync(path.join(tmp, 'src', 'dep.js'), 'export const label = "second";\n');
  const stale = await check(tmp);
  say(stale.code === 1 && /first difference at byte/.test(stale.message), 'a source change the bundle does not carry is refused');

  await bundle();
  const bytes = fs.readFileSync(path.join(tmp, 'public', 'app.js'));
  bytes[bytes.length - 1] = bytes[bytes.length - 1] === 0x3b ? 0x3a : 0x3b;
  fs.writeFileSync(path.join(tmp, 'public', 'app.js'), bytes);
  const flipped = await check(tmp);
  say(flipped.code === 1, 'a bundle with one byte changed is refused');

  fs.rmSync(path.join(tmp, 'public', 'app.js'));
  const missing = await check(tmp);
  say(missing.code === 3, 'a tree with no bundle is unmeasurable, not fine');

  fs.rmSync(tmp, { recursive: true, force: true });
  process.exit(fails ? 1 : 0);
}

const siteArg = process.argv.slice(2).find((a) => !a.startsWith('--'));
const site = siteArg ? path.resolve(siteArg) : path.join(here, '..');
const result = await check(site);
console.log(result.message);
process.exit(result.code);
