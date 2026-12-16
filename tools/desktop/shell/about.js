/* What the About card says, and where each line comes from.
 *
 * A desktop package wraps a page, and those are two facts that drift apart silently: on 2026-12-16 the
 * Al-Hayat Room wrapper pinned alhayat-room-web-1.5.17 while the host served 1.5.18, so the computer build
 * was a page behind the phone beside it and nothing looked broken. The version number above it was the
 * only number anyone could read, and it was right.
 *
 * So the card prints both, and the page line is read from the package at run time - renderer/version.json,
 * which the fetcher writes from the page it actually downloaded - never from a value written into this
 * shell when it was built. A card that prints a constant passes every test anyone would think to write,
 * which is why the check beside this file ships a package whose stamp differs from the shell's version and
 * asserts the card prints the package's.
 *
 * No electron here on purpose: this is the part a check can run.
 */
const fs = require('fs');
const path = require('path');

/* The stamp the wrapped page carries, read from the package.
 * Returns {stamp, site, where} - stamp is '' when the package records none, and `where` always says which
 * file was read or why none was, so the card can be honest instead of blank. */
function readPageStamp(dir) {
  const file = path.join(dir, 'renderer', 'version.json');
  let raw;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch (e) {
    return { stamp: '', site: '', where: `no ${path.join('renderer', 'version.json')} in this package (${(e && e.code) || 'unreadable'})` };
  }
  let doc;
  try {
    doc = JSON.parse(raw);
  } catch (e) {
    return { stamp: '', site: '', where: 'renderer/version.json is not JSON, so the page it wraps cannot be named' };
  }
  /* The stamp is whatever the page calls itself: `build` is the meta build marker, `stamp` and `id` are the
   * two other names the products' version.json files use. First one present wins; a package that carries
   * none says so rather than showing the app version twice. */
  const stamp = String(doc.build || doc.stamp || doc.id || '').trim();
  const site = String(doc.site || doc.url || '').trim();
  return { stamp, site, where: 'renderer/version.json' };
}

/* The card, as lines. product and appVersion come from the shell; the page line from the package. */
function aboutText({ product, appVersion, dir, platform }) {
  const page = readPageStamp(dir);
  const lines = [
    `${product || 'DATUM'} ${appVersion || ''}`.trim(),
    '',
    `Page: ${page.stamp || 'not recorded by this package'}`,
  ];
  if (page.site) lines.push(`From: ${page.site}`);
  if (!page.stamp) lines.push(`(${page.where})`);
  if (platform) lines.push(`Platform: ${platform}`);
  return lines.join('\n');
}

module.exports = { readPageStamp, aboutText };
