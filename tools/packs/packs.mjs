#!/usr/bin/env node
// Build and verify versioned pack sets.
//
// A pack set is the translations one product ships at one version, published as its own release:
//   packs-<product>-<version>/
//     packs.tar.gz          the locale files, one per locale, at the archive root
//     packs.tar.gz.sha256   the digest of that tarball
//     manifest.json         product, version, and per-locale md5 + key count
//
// Why: the repo copy, the web copy and the packaged copy of the translations drifted apart because
// each was its own source of truth. With one artifact per version, every surface can be proved
// against the same bytes.
//
//   node make-pack.mjs --product forge --version 1.0.15 --dir <locale-dir> --out <outdir>
//   node verify-pack.mjs --manifest manifest.json --dir <packaged-locale-dir>
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const arg = (name, fallback = null) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : fallback;
};
const md5 = (buf) => crypto.createHash('md5').update(buf).digest('hex');

function locales(dir) {
  return fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
}

function makePack() {
  const product = arg('product');
  const version = arg('version');
  const dir = arg('dir');
  const out = arg('out', process.cwd());
  if (!product || !version || !dir) {
    console.error('usage: make-pack.mjs --product <name> --version <ver> --dir <locale-dir> [--out <dir>]');
    process.exit(2);
  }
  fs.mkdirSync(out, { recursive: true });
  const files = locales(dir);
  if (!files.length) {
    console.error(`no locale json in ${dir}`);
    process.exit(1);
  }
  const manifest = { product, version, locales: {}, tarball: `packs.tar.gz` };
  let counts = new Set();
  for (const f of files) {
    const loc = f.replace(/\.json$/, '');
    const buf = fs.readFileSync(path.join(dir, f));
    let keys;
    try {
      keys = Object.keys(JSON.parse(buf.toString('utf8'))).length;
    } catch (e) {
      console.error(`FAIL: ${f} is not valid json: ${e.message}`);
      process.exit(1);
    }
    counts.add(keys);
    manifest.locales[loc] = { md5: md5(buf), keys };
    // A packaged app loads the .js copy under file://, where fetch() cannot read json. Carry both
    // forms in the manifest, or a package can ship new json and stale js and still look correct.
    const jsFile = path.join(dir, `${loc}.js`);
    if (fs.existsSync(jsFile)) manifest.locales[loc].js_md5 = md5(fs.readFileSync(jsFile));
  }
  manifest.locale_count = files.length;
  manifest.key_counts = [...counts].sort((a, b) => a - b);
  // One archive with the locale files at the root, built from a staging copy so the input dir
  // is never mutated and the archive carries nothing but the packs.
  const stage = fs.mkdtempSync('/tmp/packstage-');
  for (const f of files) {
    fs.copyFileSync(path.join(dir, f), path.join(stage, f));
    const jsFile = path.join(dir, f.replace(/\.json$/, '.js'));
    if (fs.existsSync(jsFile)) fs.copyFileSync(jsFile, path.join(stage, f.replace(/\.json$/, '.js')));
  }
  const tar = path.join(out, 'packs.tar.gz');
  execFileSync('tar', ['czf', tar, '-C', stage, '.'], { stdio: 'inherit' });
  const tarBuf = fs.readFileSync(tar);
  fs.writeFileSync(`${tar}.sha256`, `${crypto.createHash('sha256').update(tarBuf).digest('hex')}  packs.tar.gz\n`);
  manifest.tarball_sha256 = crypto.createHash('sha256').update(tarBuf).digest('hex');
  fs.writeFileSync(path.join(out, 'manifest.json'), `${JSON.stringify(manifest, null, 1)}\n`);
  console.log(`pack set ${product} ${version}: ${files.length} locales, key counts ${manifest.key_counts.join('/')}`);
  console.log(`tarball sha256 ${manifest.tarball_sha256}`);
}

function verifyPack() {
  const manifestPath = arg('manifest');
  const dir = arg('dir');
  if (!manifestPath || !dir) {
    console.error('usage: verify-pack.mjs --manifest <manifest.json> --dir <packaged-locale-dir>');
    process.exit(2);
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const present = new Set(locales(dir).map((f) => f.replace(/\.json$/, '')));
  const problems = [];
  for (const [loc, want] of Object.entries(manifest.locales)) {
    if (!present.has(loc)) {
      problems.push(`${loc}: missing from the package`);
      continue;
    }
    const buf = fs.readFileSync(path.join(dir, `${loc}.json`));
    const got = md5(buf);
    if (got !== want.md5) problems.push(`${loc}: md5 ${got} != manifest ${want.md5}`);
    let keys = 0;
    try {
      keys = Object.keys(JSON.parse(buf.toString('utf8'))).length;
    } catch (e) {
      problems.push(`${loc}: not valid json`);
    }
    if (keys !== want.keys) problems.push(`${loc}: ${keys} keys != manifest ${want.keys}`);
    if (want.js_md5) {
      const jsFile = path.join(dir, `${loc}.js`);
      if (!fs.existsSync(jsFile)) problems.push(`${loc}: .js pack missing from the package`);
      else {
        const jsGot = md5(fs.readFileSync(jsFile));
        if (jsGot !== want.js_md5) problems.push(`${loc}: js md5 ${jsGot} != manifest ${want.js_md5}`);
      }
    }
  }
  const extra = [...present].filter((l) => !(l in manifest.locales));
  if (extra.length) problems.push(`locales in the package but not in the manifest: ${extra.join(', ')}`);
  if (problems.length) {
    console.error(`FAIL: packaged packs do not match ${manifest.product} ${manifest.version}`);
    for (const p of problems) console.error(`  ${p}`);
    process.exit(1);
  }
  console.log(`OK: ${Object.keys(manifest.locales).length} locales match ${manifest.product} ${manifest.version}`);
}

if (arg('product')) makePack();
else verifyPack();
