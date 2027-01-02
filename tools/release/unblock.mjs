#!/usr/bin/env node
/*
 * The unblock a person runs, made for every desktop download.
 *
 * WHY THIS IS A GENERATOR AND NOT A PARAGRAPH ON A PAGE. Every installer this fleet publishes is unsigned
 * (the repository says so in its own description), so the first thing a person meets on every platform is
 * the operating system refusing the file they just downloaded:
 *
 *   Windows  "Windows protected your PC" - Microsoft Defender SmartScreen, because an unsigned file has no
 *            reputation. Microsoft's own guidance for an unsigned build is: the user must choose "Run anyway".
 *            Before that dialog there is a second block on the same file: the Mark-of-the-Web, which is what
 *            "Unblock" in the file's properties clears.
 *   macOS    "Apple could not verify ... is free of malware" - Gatekeeper, because the app is not signed or
 *            notarized. Apple's current documented route is System Settings > Privacy & Security > Open Anyway;
 *            the right-click > Open shortcut that older pages still print was removed in macOS 15.
 *   Linux    an AppImage arrives without the execute bit, because no download sets one, and on a current
 *            Ubuntu it also needs FUSE 2 (libfuse2t64 from 24.04 on). A .deb does not have this problem.
 *
 * A sentence on a page is not an unblock: it is a thing to read, and the person is looking at a dialog. So
 * each product gets files that DO it - one runnable file per platform plus the same steps in text beside it -
 * and they ship with the release, next to the installer they are about.
 *
 * WHAT THIS DOES NOT DO. It does not sign anything, and it does not pretend the warning is wrong. The files
 * say what the warning is and what it is not, because a person told "ignore it" learns nothing and a person
 * told why can decide.
 *
 * usage:
 *   unblock.mjs --product LUCID --version 1.10.168 --platform win --asset LUCID.Setup.1.10.168.exe --out DIR
 *   unblock.mjs --product LUCID --version 1.10.168 --platform all --asset-win ... --asset-mac ... --asset-linux ... --out DIR
 *   unblock.mjs --self-test
 */
import { mkdirSync, writeFileSync, readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const PLATFORMS = ['win', 'mac', 'linux'];

/* The file a person double-clicks is named after the product, with the spaces taken out of the way: a file
 * called "Al-Hayat Room-windows-unblock.cmd" is one quoting mistake away from not running at all.
 *
 * A DOT IS NOT A SPACE, AND IT IS KEPT. The spelling a file name can carry is the product's own name with the
 * spaces turned into dots - the same rule that names the build-identity files ("Al-Hayat.Room-1.5.363.
 * build-identity-linux.json", from `printf '%s' "$PRODUCT" | tr ' ' '.'` in desktop-release.yml) and the same
 * string GitHub stores when an upload named with a space is renamed ("Al-Hayat Room-1.5.29-x64.exe" is held as
 * "Al-Hayat.Room-1.5.29-x64.exe"). Until 2027-01-02 this turned the dot into a dash too, so a helper written
 * from "Al-Hayat.Room" came out "Al-Hayat-Room-..." while the installer beside it and the publish gate both
 * said "Al-Hayat.Room" - the writer and the gate disagreeing in the direction that reads green and refuses at
 * the release. */
export function slug(label) {
  return String(label).trim().replace(/[^A-Za-z0-9.]+/g, '-').replace(/^-|-$/g, '');
}

/* WHAT THE PERSON READS, PER PLATFORM. One function per platform so the text and the runnable file cannot
 * drift apart: the .cmd and the .txt are written from the same strings. */
function windowsText({ product, version, asset }) {
  return [
    `${product} ${version} - Windows`,
    '',
    'Windows will warn about this file twice, and neither warning means the file is damaged or has a virus:',
    '',
    '1. THE FILE IS MARKED AS COMING FROM THE INTERNET ("Mark of the Web"). Windows holds such a file until',
    '   it is unblocked. Unblock it with the .cmd beside this text, or by hand:',
    '     right-click the file > Properties > at the bottom tick "Unblock" > OK',
    '',
    '2. "WINDOWS PROTECTED YOUR PC" (Microsoft Defender SmartScreen). It appears because the build is not',
    '   signed, so Windows has no reputation for it yet. Microsoft\'s own instruction for an unsigned build:',
    '     click "More info", then click "Run anyway".',
    '',
    'WHAT THIS CANNOT GET PAST: on Windows 11 with Smart App Control switched on, an unsigned file can be',
    'blocked with no "Run anyway" at all. That is a Windows setting, not this file. If you see a block with',
    'no way past it, Smart App Control is on (Windows Security > App & browser control > Smart App Control)',
    'and turning it off is a decision about your whole PC, not about this download.',
    '',
    `The installer is ${asset}. Check the SHA-256 on the download page before you run it if you want to be`,
    'sure the bytes are the ones that were published.',
    ''
  ].join('\n');
}

function windowsCmd({ product, version, asset }) {
  return `@echo off
rem ${product} ${version} - run this once, after the installer is in your Downloads folder.
rem It clears the Mark of the Web, which is the first of the two warnings Windows shows for an unsigned build.
rem The second one, SmartScreen, is a dialog: click "More info", then "Run anyway". This file cannot do that
rem for you and does not try to.
setlocal
set "TARGET=%~1"
if "%TARGET%"=="" set "TARGET=%USERPROFILE%\\Downloads\\${asset}"
if not exist "%TARGET%" (
  echo Could not find:
  echo    %TARGET%
  echo.
  echo If the installer is somewhere else, drag it onto this file, or run:
  echo    %~nx0 "C:\\path\\to\\${asset}"
  echo.
  pause
  exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -Command "Unblock-File -LiteralPath '%TARGET%'; $s = Get-Item -LiteralPath '%TARGET%' -Stream Zone.Identifier -ErrorAction SilentlyContinue; if ($s) { Write-Host 'STILL MARKED as coming from the internet.'; exit 1 } else { Write-Host 'Unblocked: Windows will not hold this file for being from the internet.' }"
if errorlevel 1 (
  echo.
  echo The mark is still there. Clear it by hand: right-click the installer ^> Properties ^> tick "Unblock" ^> OK.
  pause
  exit /b 1
)
echo.
echo Next: double-click the installer.
echo If Windows says "Windows protected your PC": click "More info", then "Run anyway".
pause
`;
}

function macText({ product, version }) {
  return [
    `${product} ${version} - macOS`,
    '',
    'macOS will refuse this app the first time, because it is not signed with an Apple Developer ID and not',
    'notarized. The alert says Apple cannot check it for malicious software. That is about the signature, not',
    'about what the app does.',
    '',
    'TWO STEPS, IN THIS ORDER:',
    '',
    '1. Open the .dmg and drag the app into Applications.',
    '2. Run the .command beside this text (double-click it). It removes the quarantine flag macOS put on the',
    '   app when it was downloaded. If macOS will not run the .command either, right-click it and choose Open.',
    '',
    'IF macOS STILL REFUSES THE APP:',
    '  - Try to open the app once, so the alert appears.',
    '  - Open System Settings > Privacy & Security, scroll down.',
    '  - Click "Open Anyway", then "Open" in the dialog that appears.',
    '  That is Apple\'s current route (support.apple.com/en-us/102445). The old shortcut - right-click the',
    '  app and choose Open - was removed in macOS 15 and does nothing there.',
    '',
    'WHAT THIS DOES NOT DO: it does not make the app signed. macOS may warn again on the next update you',
    'install by hand, and the same two steps apply.',
    ''
  ].join('\n');
}

function macCommand({ product, version }) {
  return `#!/bin/bash
# ${product} ${version} - run this once, after the app is in Applications.
#
# What it does: removes com.apple.quarantine from the app bundle. That flag is what macOS attaches to
# anything downloaded, and it is what makes Gatekeeper stop the app before it starts. Removing it is the
# same thing as the System Settings > Privacy & Security > Open Anyway button, done in one step.
#
# What it does not do: sign the app. If macOS still refuses it after this, use that button - Apple's own
# route, which is the one that works on macOS 15 and later.
set -u

APP="\${1:-/Applications/${product}.app}"

if [ ! -d "$APP" ]; then
  echo "Not found: $APP"
  echo
  echo "Open the .dmg, drag ${product}.app into Applications, then run this again."
  echo "If the app has a different name, pass its path: $0 \\"/Applications/Your App.app\\""
  read -r -p "Press return to close. " _
  exit 1
fi

xattr -dr com.apple.quarantine "$APP" 2>/dev/null
LEFT=$(xattr -p com.apple.quarantine "$APP" 2>/dev/null)
if [ -n "$LEFT" ]; then
  echo "The quarantine flag is still on $APP ($LEFT)."
  echo "Use Apple's route instead: try to open the app, then System Settings > Privacy & Security > Open Anyway."
  read -r -p "Press return to close. " _
  exit 1
fi

echo "Done: $APP is no longer quarantined."
echo "If macOS still refuses it, open the app once and then use System Settings > Privacy & Security > Open Anyway."
read -r -p "Press return to close. " _
`;
}

function linuxText({ product, version, asset }) {
  return [
    `${product} ${version} - Linux`,
    '',
    'The .deb installs normally: double-click it, or run  sudo apt install ./<file>.deb  .',
    '',
    `The AppImage (${asset}) needs two things, and neither is a warning you can click past:`,
    '',
    '1. IT IS NOT EXECUTABLE. No download sets the execute bit, so double-clicking it does nothing at all.',
    '   Run the .sh beside this text with the AppImage, or by hand:',
    '     chmod +x <file>.AppImage',
    '',
    '2. IT NEEDS FUSE 2. On Ubuntu 24.04 and later the package is libfuse2t64; before that it is libfuse2:',
    '     sudo apt install libfuse2t64     # Ubuntu 24.04+',
    '     sudo apt install libfuse2        # Debian, Ubuntu before 24.04',
    '   Without it the AppImage prints "AppImages require FUSE to run" and stops.',
    '',
    'Then run it:  ./<file>.AppImage',
    ''
  ].join('\n');
}

function linuxScript({ product, version, asset }) {
  return `#!/bin/sh
# ${product} ${version} - make the AppImage runnable, and say what is missing if it still will not start.
#
# Two separate blocks on Linux, and they fail differently: without the execute bit nothing happens at all,
# and without FUSE the AppImage starts and then prints that it requires FUSE. So both are checked here and
# each is named, rather than one message covering whichever happened.
set -u

APP="\${1:-./${asset}}"

if [ ! -f "$APP" ]; then
  echo "Not found: $APP"
  echo "Pass the AppImage: $0 /path/to/${asset}"
  exit 1
fi

chmod +x "$APP" || { echo "Could not make $APP executable."; exit 1; }
echo "Made $APP executable."

if command -v ldconfig >/dev/null 2>&1 && ! ldconfig -p 2>/dev/null | grep -q 'libfuse\\.so\\.2'; then
  echo
  echo "This AppImage needs FUSE 2, and this system does not have it. Install it:"
  echo "  Ubuntu 24.04 or later:  sudo apt install libfuse2t64"
  echo "  Debian, older Ubuntu:   sudo apt install libfuse2"
  echo
  echo "Then run: $APP"
  exit 0
fi

echo "Now run: $APP"
`;
}

/* THE VERSION IS IN THE FILE NAME. It was not, and the duplicate-name audit red the fleet for it on
 * 2027-01-01: alhayat-linux-unblock.sh and CORTEX-windows-unblock.cmd each existed twice, same size, different
 * bytes, because the version lives inside the file and the name never changed. A name that does not carry the
 * version is a name that means two different files, so a link to the older one silently serves the newer one.
 * The version is slugged rather than typed, and it is refused when it is empty: a file called
 * "<product>-linux-unblock-.sh" is the same defect wearing the fix. */
export function versionSlug(version) {
  return String(version || '').trim().replace(/[^A-Za-z0-9.]/g, '-').replace(/-{2,}/g, '-').replace(/^-|-$/g, '');
}

export function filesFor({ product, label, version, platform, asset }) {
  /* TWO NAMES, BECAUSE THERE ARE TWO READERS. `product` is the name the file is called after and it has to be the
   * one the publish gate will look for - that gate reads the product from the release tag (unblock-gate.sh, from_tag),
   * so for a product whose tag says "alhayat" and whose installer says "Al-Hayat.Room" the file name follows the tag
   * or the release can never publish. `label` is what the person reads inside the file, and there it is the product's
   * own name. They are the same string for most products; passing a label only changes the words, never a file name. */
  const s = slug(product);
  const v = versionSlug(version);
  if (!v) throw new Error('no version, so the unblock file name would not say which release it is for');
  const ctx = { product: label || product, version, asset };
  if (platform === 'win') {
    return [
      { name: `${s}-windows-unblock-${v}.txt`, body: windowsText(ctx) },
      { name: `${s}-windows-unblock-${v}.cmd`, body: windowsCmd(ctx) }
    ];
  }
  if (platform === 'mac') {
    return [
      { name: `${s}-macos-unblock-${v}.txt`, body: macText(ctx) },
      { name: `${s}-macos-unblock-${v}.command`, body: macCommand(ctx) }
    ];
  }
  if (platform === 'linux') {
    return [
      { name: `${s}-linux-unblock-${v}.txt`, body: linuxText(ctx) },
      { name: `${s}-linux-unblock-${v}.sh`, body: linuxScript(ctx) }
    ];
  }
  throw new Error(`unknown platform ${platform}`);
}

/* The names the publish gate looks for. One place, because a gate that built its own list would drift from
 * the generator the first time either changed. */
export function expectedNames(product) {
  const s = slug(product);
  return {
    win: [`${s}-windows-unblock-${v}.txt`, `${s}-windows-unblock-${v}.cmd`],
    mac: [`${s}-macos-unblock-${v}.txt`, `${s}-macos-unblock-${v}.command`],
    linux: [`${s}-linux-unblock-${v}.txt`, `${s}-linux-unblock-${v}.sh`]
  };
}

function args(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const k = a.slice(2);
    if (k === 'self-test') { o.selfTest = true; continue; }
    o[k] = argv[++i];
  }
  return o;
}

function selfTest() {
  let ok = 0, total = 0;
  const fail = (m) => { console.log(`FAIL self-test: ${m}`); };
  const pass = (m) => { ok++; console.log(`PASS self-test: ${m}`); };
  const check = (name, cond) => { total++; cond ? pass(name) : fail(name); };

  const dir = join(tmpdir(), `unblock-selftest-${process.pid}`);
  mkdirSync(dir, { recursive: true });

  /* A product whose label has a space in it, because two of the products this ships for do, and a file
   * called "Al Hayat Room-macos-unblock.command" is the one that breaks first. The name written from it is the
   * product's own spelling with dots for the spaces, which is the string the installer beside it carries. */
  const product = 'Al Hayat Room';
  const dotted = 'Al.Hayat.Room';
  const version = '1.5.262';
  const assets = { win: 'Al-Hayat.Room-1.5.262-x64.exe', mac: 'Al-Hayat.Room-1.5.262-arm64.dmg', linux: 'Al-Hayat.Room-1.5.262-x86_64.AppImage' };

  for (const p of PLATFORMS) {
    const files = filesFor({ product, version, platform: p, asset: assets[p] });
    for (const f of files) writeFileSync(join(dir, f.name), f.body);
  }

  const names = readdirSync(dir).sort();
  check('every platform writes a text file and a runnable file', names.length === 6);
  check('the product name is slugged, so no file name carries a space', names.every((n) => !n.includes(' ')));
  check('the runnable files are named so a person can tell which is which', names.some((n) => n.includes('-windows-unblock-')) && names.some((n) => n.includes('-macos-unblock-')) && names.some((n) => n.includes('-linux-unblock-')));
  check('every file name carries the version, so one name never means two files', names.every((n) => n.includes(`-unblock-${versionSlug(version)}.`)));
  /* A DOT SURVIVES THE SLUG, AND THAT IS THE POINT OF THE CHANGE. The room's product is spelled "Al-Hayat.Room"
   * in every file name it ships; a helper named "Al-Hayat-Room-..." is a file the publish gate looks for and
   * does not find, and the release it belongs to never publishes. */
  const dottedNames = filesFor({ product: dotted, version, platform: 'linux', asset: assets.linux }).map((f) => f.name);
  check('a dot in the product name survives into the file name', dottedNames.every((n) => n.startsWith(`${dotted}-`)) && dottedNames.every((n) => !n.startsWith('Al-Hayat-Room-')));
  check('two versions produce different names for the same product and platform',
    JSON.stringify(filesFor({ product, version, platform: 'linux', asset: assets.linux }).map((f) => f.name))
    !== JSON.stringify(filesFor({ product, version: '1.5.263', platform: 'linux', asset: assets.linux }).map((f) => f.name)));
  let emptyRefused = false;
  try { filesFor({ product, version: '', platform: 'linux', asset: assets.linux }); } catch { emptyRefused = true; }
  check('a missing version is refused rather than named into the file', emptyRefused);

  /* THE SHELL FILES HAVE TO PARSE. A .command that does not parse is a file that opens a terminal, prints a
   * syntax error and closes - the exact "nothing happened" a person reports. */
  for (const n of [`Al-Hayat-Room-macos-unblock-${versionSlug(version)}.command`, `Al-Hayat-Room-linux-unblock-${versionSlug(version)}.sh`]) {
    total++;
    try {
      execFileSync('bash', ['-n', join(dir, n)], { stdio: 'pipe' });
      pass(`${n} parses`);
    } catch (e) {
      fail(`${n} does not parse: ${String(e.stderr || e.message).slice(0, 200)}`);
    }
  }

  const vs = versionSlug(version);
  const win = readFileSync(join(dir, `Al-Hayat-Room-windows-unblock-${vs}.cmd`), 'utf8');
  const mac = readFileSync(join(dir, `Al-Hayat-Room-macos-unblock-${vs}.command`), 'utf8');
  const lin = readFileSync(join(dir, `Al-Hayat-Room-linux-unblock-${vs}.sh`), 'utf8');
  const macTxt = readFileSync(join(dir, `Al-Hayat-Room-macos-unblock-${vs}.txt`), 'utf8');
  const winTxt = readFileSync(join(dir, `Al-Hayat-Room-windows-unblock-${vs}.txt`), 'utf8');
  /* THE ROUTES ARE THE POINT, AND EACH ONE IS THE ROUTE ITS VENDOR DOCUMENTS TODAY. A file that says
   * "allow it in your settings" without naming the setting is a paragraph again. */
  check('windows clears the Mark of the Web itself', win.includes('Unblock-File') && win.includes('Zone.Identifier'));
  check('windows names SmartScreen\'s actual buttons', winTxt.includes('More info') && winTxt.includes('Run anyway'));
  check('windows names the one block it cannot get past', winTxt.includes('Smart App Control'));
  check('mac removes the quarantine flag itself', mac.includes('xattr -dr com.apple.quarantine'));
  check('mac names Apple\'s current route', macTxt.includes('Privacy & Security') && macTxt.includes('Open Anyway'));
  check('mac says the old right-click shortcut no longer works', /removed in macOS 15/.test(macTxt));
  check('linux sets the execute bit itself', lin.includes('chmod +x'));
  check('linux names the FUSE package both ways', lin.includes('libfuse2t64') && lin.includes('libfuse2'));
  check('the version the files are about is in them', win.includes(version) && mac.includes(version) && lin.includes(version));

  /* The default path a person is told to run has to be the app's own name, not a placeholder. */
  check('the mac default target is the product\'s app in /Applications', mac.includes(`/Applications/${product}.app`));
  check('the linux default target is the asset that shipped', lin.includes(assets.linux));

  console.log(`self-test: ${ok}/${total}`);
  return ok === total;
}

const a = args(process.argv.slice(2));
if (a.selfTest) process.exit(selfTest() ? 0 : 1);

const product = a.product;
const label = a.label;
const version = a.version;
const out = a.out;
if (!product || !version || !out) {
  console.error('usage: unblock.mjs --product LABEL --version V --platform win|mac|linux|all --out DIR');
  console.error('       unblock.mjs --self-test');
  process.exit(64);
}
const platforms = !a.platform || a.platform === 'all' ? PLATFORMS : [a.platform];
mkdirSync(out, { recursive: true });
let wrote = 0;
for (const p of platforms) {
  const asset = a[`asset-${p}`] || a.asset || '';
  if (!asset && p === 'linux') {
    console.error(`unblock: no asset name for ${p}, so the file cannot tell the person which AppImage to run`);
    process.exit(64);
  }
  for (const f of filesFor({ product, label, version, platform: p, asset })) {
    writeFileSync(join(out, f.name), f.body);
    console.log(`wrote ${join(out, f.name)}`);
    wrote++;
  }
}
if (!wrote) process.exit(1);
