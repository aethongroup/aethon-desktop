/* Does the About card print the page stamp the PACKAGE carries, or one the shell knows?
 *
 * A card that prints a constant passes every test anyone would think to write, so this check ships two
 * packages whose renderer/version.json stamps differ from the shell's own version and from each other, and
 * requires the card to print each package's own. It is the 2026-12-16 case made mechanical: a wrapper at
 * app version 1.5.24 wrapping alhayat-room-web-1.5.17 while the host serves 1.5.18. The card must say
 * 1.5.17, because that is what the package holds - a card that "helpfully" printed 1.5.18 would be lying
 * about the bytes on disk.
 *
 *   node tools/desktop/shell/check-about-stamp.mjs
 */
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { aboutText, readPageStamp } = require('./about.js');

let bad = 0;
const ok = (c, what) => {
  if (c) { console.log('  ok ' + what); return; }
  bad++; console.log('FAIL: ' + what);
};

const root = mkdtempSync(join(tmpdir(), 'about-check-'));
const pkg = (name, doc) => {
  const dir = join(root, name);
  mkdirSync(join(dir, 'renderer'), { recursive: true });
  if (doc !== null) writeFileSync(join(dir, 'renderer', 'version.json'), typeof doc === 'string' ? doc : JSON.stringify(doc));
  return dir;
};

try {
  // Two packages, same shell, different pages. The shell's own version is the same for both on purpose:
  // if the card were reading anything but the package, these two would print the same line.
  const a = pkg('room-517', { site: 'https://alhayat-room.aethongroup.workers.dev', build: 'alhayat-room-web-1.5.17' });
  const b = pkg('room-518', { site: 'https://alhayat-room.aethongroup.workers.dev', build: 'alhayat-room-web-1.5.18' });

  const cardA = aboutText({ product: 'Al-Hayat Room', appVersion: '1.5.24', dir: a, platform: 'linux' });
  const cardB = aboutText({ product: 'Al-Hayat Room', appVersion: '1.5.24', dir: b, platform: 'linux' });

  ok(cardA.includes('Page: alhayat-room-web-1.5.17'), 'the card prints the page stamp this package carries (1.5.17)');
  ok(cardB.includes('Page: alhayat-room-web-1.5.18'), 'and a package holding 1.5.18 prints 1.5.18, with the same shell version');
  ok(cardA.includes('1.5.24') && cardB.includes('1.5.24'), 'both print the app version above it, so the two numbers are readable side by side');
  ok(cardA !== cardB, 'the two cards differ - the page line is not a constant in the shell');
  ok(cardA.includes('From: https://alhayat-room.aethongroup.workers.dev'), 'the card names the site the package says it came from');

  // A stamp field under another name: the products do not all call it `build`.
  const c = pkg('stamp-name', { stamp: 'prism-web-v140bd5d' });
  ok(aboutText({ product: 'PRISM', appVersion: '1.0.134', dir: c }).includes('Page: prism-web-v140bd5d'), 'a package that calls it stamp is read the same way');

  // No version.json at all: say so, and never fall back to the app version as if it were the page.
  const d = pkg('no-stamp', null);
  const cardD = aboutText({ product: 'EON', appVersion: '1.12.27', dir: d });
  ok(cardD.includes('Page: not recorded by this package'), 'a package with no version.json says the page is not recorded rather than showing a number');
  ok(!/Page: 1\.12\.27/.test(cardD), 'and it does not pass the app version off as the page stamp');

  // A version.json that is not JSON is the same kind of fact, not a crash.
  const e = pkg('broken', 'not json at all');
  const cardE = aboutText({ product: 'NUR', appVersion: '1.0.13', dir: e });
  ok(/not recorded|no readable/.test(cardE), 'an unreadable version.json is named as such and the card still opens');
  ok(readPageStamp(e).stamp === '', 'and no stamp is invented from it');

  // The shape a real assembled package has, measured on 2026-12-16: renderer/index.html carries the page's
  // own <meta name="build">, and renderer/version.json carries the APP version and no page stamp at all. The
  // card must read the page, or it prints "not recorded" over a package that wraps the page perfectly well -
  // which is exactly what it did before this case existed.
  const real = join(root, 'real-shape');
  mkdirSync(join(real, 'renderer'), { recursive: true });
  writeFileSync(join(real, 'renderer', 'index.html'), '<html><head><meta name="build" content="alhayat-room-web-1.5.18"></head></html>');
  writeFileSync(join(real, 'renderer', 'version.json'), JSON.stringify({ product: 'Al-Hayat Room', version: '1.5.25', site: 'https://alhayat-room.aethongroup.workers.dev' }));
  const cardReal = aboutText({ product: 'Al-Hayat Room', appVersion: '1.5.25', dir: real, platform: 'linux' });
  ok(cardReal.includes('Page: alhayat-room-web-1.5.18'), 'a package whose page carries the marker prints the page, not the app version');
  ok(!/Page: 1\.5\.25/.test(cardReal), 'and never passes the app version off as the page');
} finally {
  rmSync(root, { recursive: true, force: true });
}

console.log(bad ? `FAIL: ${bad} check(s)` : 'about card: the page line comes from the package, proved with two packages that disagree');
process.exit(bad ? 1 : 0);
