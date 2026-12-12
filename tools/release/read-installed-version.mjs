#!/usr/bin/env node
/* read-installed-version.mjs - the version of an installed Electron app, packed or unpacked.
 *
 * Why: the self-update proof found the installed exe and then read resources\app.asar. IDENT and CORTEX
 * ship unpacked - resources\app\package.json and no archive - so two products could not be measured at
 * all. A proof that can only read one of the two layouts reports a product as unmeasurable because of
 * how it was packed, which is not a fact about the product.
 *
 * Usage: node read-installed-version.mjs <install directory containing the exe>
 * Prints the version and exits 0, or prints what it looked for and exits 3.
 *
 * With READ_IDENTITY=1 it prints the packaged app's identity instead - name, productName, appId and
 * version - because Electron names the app's data directory after productName, then name, then the
 * runtime's own default. That last fallback is how IDENT's published build came to write into a
 * directory called Mozilla.
 */
import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = process.argv[2];
const fail = (m) => { console.error('read-installed-version: ' + m); process.exit(3); };
if (!dir) fail('usage: read-installed-version.mjs <install directory>');
if (!existsSync(dir)) fail('no such directory: ' + dir);

const here = dirname(fileURLToPath(import.meta.url));
const archive = join(dir, 'resources', 'app.asar');
const unpacked = join(dir, 'resources', 'app', 'package.json');

function identityOf(pkg) {
  const build = (pkg && pkg.build) || {};
  return {
    name: (pkg && pkg.name) || '',
    productName: (pkg && pkg.productName) || '',
    appId: build.appId || '',
    version: (pkg && pkg.version) || ''
  };
}

if (process.env.READ_IDENTITY === '1') {
  if (existsSync(unpacked)) {
    try {
      console.log(JSON.stringify(identityOf(JSON.parse(readFileSync(unpacked, 'utf8')))));
      process.exit(0);
    } catch (e) {
      fail('resources\\app\\package.json is not JSON: ' + String(e.message || e));
    }
  }
  // A packed archive keeps package.json inside it. read-asar-version.mjs reads that entry out, so a
  // packed app's identity is read rather than reported as unknown - which is how PRISM's proof stopped at
  // its first step on 12 December with "no unpacked resources\app\package.json to read an identity from",
  // having already read the version from the exe.
  if (existsSync(archive)) {
    try {
      const out = execFileSync(process.execPath, [join(here, 'read-asar-version.mjs'), archive, '--identity'], { encoding: 'utf8' });
      console.log(JSON.stringify(identityOf(JSON.parse(String(out)))));
      process.exit(0);
    } catch (e) {
      const said = String((e && (e.stderr || e.message)) || e).trim().split('\n').pop();
      fail('resources\\app.asar carries a package.json that could not be read: ' + said);
    }
  }
  fail('no resources\\app.asar and no resources\\app\\package.json to read an identity from under ' + dir);
}

if (existsSync(archive)) {
  try {
    const out = execFileSync(process.execPath, [join(here, 'read-asar-version.mjs'), archive], { encoding: 'utf8' });
    const v = String(out).trim();
    if (v) { console.log(v); process.exit(0); }
    fail('the archive at ' + archive + ' was read but carried no version');
  } catch (e) {
    const said = String((e && (e.stderr || e.message)) || e).trim().split('\n').pop();
    fail('resources\\app.asar could not be read: ' + said);
  }
}

if (existsSync(unpacked)) {
  try {
    const pkg = JSON.parse(readFileSync(unpacked, 'utf8'));
    if (pkg && pkg.version) { console.log(String(pkg.version)); process.exit(0); }
    fail('resources\\app\\package.json carries no version field');
  } catch (e) {
    fail('resources\\app\\package.json is not JSON: ' + String(e.message || e));
  }
}

fail('this install has neither resources\\app.asar nor resources\\app\\package.json under ' + dir);
