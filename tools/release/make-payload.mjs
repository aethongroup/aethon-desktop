#!/usr/bin/env node
// Build every LUCID payload from one web build, in one run, with one manifest.
//
// The reason this exists: web, desktop and android payloads used to be assembled by hand, one
// after another. That is how an android payload kept v73's web while the web payload moved to
// v73d - nothing in the process forbade it, so a parity gate had to catch it afterwards. Here the
// single web tree is the only source of web bytes, the build id is read out of that tree instead of
// being typed in, and the android tree is compared against it before anything is written.
//
// Usage:
//   node tools/release/make-payload.mjs \
//     --web stage/v73d --desktop apps/d --android lucid-android-src \
//     --version 1.9.12 --tag lucid-payload-v73e --out dist/payload
//
// Output: lucid-<build>-web.zip, lucid-<build>-web.tar.gz, lucid-desktop-<build>.tar.gz,
//         lucid-android-<build>.tar.gz, lucid-payload-manifest.json

import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const args = {};
for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
for (const need of ['web', 'desktop', 'android', 'version', 'tag', 'out']) {
  if (!args[need]) { console.error(`FAIL: --${need} is required`); process.exit(1); }
}

const fail = (m) => { console.error(`FAIL: ${m}`); process.exit(1); };
const sha = (f) => createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const walk = (dir, base = dir) => {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p, base));
    else out.push(path.relative(base, p));
  }
  return out;
};
const copyTree = (from, to) => { fs.mkdirSync(to, { recursive: true }); for (const rel of walk(from)) { fs.mkdirSync(path.dirname(path.join(to, rel)), { recursive: true }); fs.copyFileSync(path.join(from, rel), path.join(to, rel)); } };

const WEB = path.resolve(args.web), DESK = path.resolve(args.desktop), AND = path.resolve(args.android);
const OUT = path.resolve(args.out);
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

// 1. The web build must be a complete build, and it names itself. The build id is read here, never
//    passed in, so a payload label cannot disagree with the bytes inside it.
for (const must of ['index.html', 'sw.js', 'app.js', 'styles.css', 'aethon-auth.js', 'aethon-splash.js', '_worker.js']) {
  if (!fs.existsSync(path.join(WEB, must))) fail(`the web build has no ${must}`);
}
const sw = fs.readFileSync(path.join(WEB, 'sw.js'), 'utf8');
const m = sw.match(/const C = "([^"]+)"/);
if (!m) fail('the web build sw.js carries no cache version');
const BUILD = m[1];

const webFiles = walk(WEB);
if (webFiles.length < 50) fail(`the web build has only ${webFiles.length} files, which is not a full build`);

// 2. Desktop: the shell plus the same web bytes. The shell must carry its packaging gate.
for (const must of ['main.js', 'preload.js', 'package.json']) {
  if (!fs.existsSync(path.join(DESK, must))) fail(`the desktop tree has no ${must}`);
}
if (!fs.readFileSync(path.join(DESK, 'main.js'), 'utf8').includes('app.isPackaged')) {
  fail('the desktop main.js carries no app.isPackaged gate');
}
const deskPkg = JSON.parse(fs.readFileSync(path.join(DESK, 'package.json'), 'utf8'));
if (deskPkg.version !== args.version) fail(`the desktop package.json says ${deskPkg.version}, not ${args.version}`);
// Visible copy only: the author's address may carry the old spelling, the name shown to people may not.
const visible = String(deskPkg.author || '').replace(/<[^>]*>/g, '').trim();
if (/aethon/i.test(String(deskPkg.description || ''))) fail(`the desktop package.json description still says AETHON: ${deskPkg.description}`);
if (/aethon/i.test(visible)) fail(`the desktop package.json author name still says AETHON: ${visible}`);

// 3. Android: the native project plus the same web bytes, with only native.js allowed to differ.
if (!fs.existsSync(path.join(AND, 'android', 'app', 'build.gradle'))) fail('the android tree has no native project');
if (!fs.existsSync(path.join(AND, 'www', 'native.js'))) fail('the android tree has no native.js');

// Desktop and Android both have a package.json at their tar root, and they are different files
// (lucid-desktop and lucid-app). They get their own staging trees so one cannot overwrite the other.
const stageDesk = path.join(OUT, '.desk');
const stageAnd = path.join(OUT, '.and');
copyTree(WEB, path.join(stageDesk, 'www'));
for (const must of ['main.js', 'preload.js', 'package.json']) fs.copyFileSync(path.join(DESK, must), path.join(stageDesk, must));

copyTree(WEB, path.join(stageAnd, 'www'));
// The one file the app carries that the web does not: the native bridge the app injects.
fs.copyFileSync(path.join(AND, 'www', 'native.js'), path.join(stageAnd, 'www', 'native.js'));
copyTree(path.join(AND, 'android'), path.join(stageAnd, 'android'));
fs.copyFileSync(path.join(AND, 'package.json'), path.join(stageAnd, 'package.json'));

// The android tree's own www is a hand-kept mirror of the web build. It is NOT what ships:
// the payload's www is written from the web build, with native.js on top. So the one thing
// worth checking is that the mirror has not drifted from the web it claims to mirror.
// Compare the tree in the repo against the web build. The old check compared the staging
// tree against the web build, which is the web build compared with the copy just made from
// it: it could never fail, and it reported success while that tree carried an auth client
// two host changes out of date.
const andWww = path.join(AND, 'www');
const appOnly = new Set(['native.js']);
const andWebFiles = walk(andWww);
const strays = andWebFiles.filter((rel) => !appOnly.has(rel) && !webFiles.includes(rel));
if (strays.length) {
  const list = strays.slice(0, 5).join(', ') + (strays.length > 5 ? ` (+${strays.length - 5} more)` : '');
  fail(`lucid-android-src/www carries files that are neither the web build's nor native.js: ${list}`);
}
const drifted = andWebFiles.filter((rel) => !appOnly.has(rel) && sha(path.join(andWww, rel)) !== sha(path.join(WEB, rel)));
if (drifted.length) {
  const list = drifted.slice(0, 5).join(', ') + (drifted.length > 5 ? ` (+${drifted.length - 5} more)` : '');
  fail(`lucid-android-src/www has drifted from the web build at ${list}; mirror the web build or keep only native.js`);
}
// The staged tree is the web build plus native.js, by construction; assert it once, so a change
// to how it is assembled cannot pass silently.
const stagedExtra = walk(path.join(stageAnd, 'www')).filter((rel) => !webFiles.includes(rel));
if (stagedExtra.length !== 1 || stagedExtra[0] !== 'native.js') {
  fail(`the staged android web carries more than native.js: ${stagedExtra.join(', ')}`);
}

// 4. Write the four payloads.
const name = { web: `lucid-${BUILD}-web`, desktop: `lucid-desktop-${BUILD}`, android: `lucid-android-${BUILD}` };
const webStage = path.join(OUT, '.web');
copyTree(WEB, webStage);
execFileSync('zip', ['-qr', path.join(OUT, `${name.web}.zip`), '.'], { cwd: webStage });
execFileSync('tar', ['czf', path.join(OUT, `${name.web}.tar.gz`), '.'], { cwd: webStage });
execFileSync('tar', ['czf', path.join(OUT, `${name.desktop}.tar.gz`), './package.json', './preload.js', './main.js', './www'], { cwd: stageDesk });
execFileSync('tar', ['czf', path.join(OUT, `${name.android}.tar.gz`), 'android', 'package.json', 'www'], { cwd: stageAnd });

// 5. The manifest is written from the files this run produced, not from memory.
const desktopFiles = {};
for (const rel of walk(stageDesk)) desktopFiles[rel] = sha(path.join(stageDesk, rel));
const manifest = {
  generated: new Date().toISOString(),
  payload_tag: args.tag,
  version: args.version,
  web_build: BUILD,
  assets: {
    web: { name: `${name.web}.tar.gz`, sha256: sha(path.join(OUT, `${name.web}.tar.gz`)) },
    desktop: { name: `${name.desktop}.tar.gz`, sha256: sha(path.join(OUT, `${name.desktop}.tar.gz`)) },
    android: { name: `${name.android}.tar.gz`, sha256: sha(path.join(OUT, `${name.android}.tar.gz`)) },
  },
  desktop_files: desktopFiles,
};
fs.writeFileSync(path.join(OUT, 'lucid-payload-manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
for (const d of [stageDesk, stageAnd, webStage]) fs.rmSync(d, { recursive: true, force: true });

console.log(`payload ${args.tag}: version ${args.version}, web build ${BUILD}, ${webFiles.length} web files, ${Object.keys(desktopFiles).length} desktop files`);
for (const [k, v] of Object.entries(manifest.assets)) console.log(`  ${k.padEnd(8)} ${v.name} ${fs.statSync(path.join(OUT, v.name)).size} ${v.sha256}`);
