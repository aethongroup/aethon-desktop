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
 *
 * The page itself is the authority, not a file beside it: renderer/index.html carries the page's own
 * <meta name="build"> marker, and that is what the served page and the packaged page both say. Measured on a
 * real assembled package on 2026-12-16: its renderer/version.json carries the APP's version (1.5.25) and no
 * page stamp at all, so a card reading only that file printed "not recorded" over a package that wraps
 * alhayat-room-web-1.5.18 perfectly well. The file is the fallback, the page is the answer.
 *
 * Returns {stamp, site, where} - stamp is '' when the package records none, and `where` always says what was
 * read or why none was, so the card can be honest instead of blank. */
function readPageStamp(dir) {
  const index = path.join(dir, 'renderer', 'index.html');
  let html = '';
  try {
    html = fs.readFileSync(index, 'utf8');
  } catch (e) {
    html = '';
  }
  const meta = html.match(/<meta[^>]+name=["']build["'][^>]*content=["']([^"']+)["']/i)
    || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]*name=["']build["']/i);
  const file = path.join(dir, 'renderer', 'version.json');
  let doc = {};
  let why = '';
  try {
    doc = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    why = `no readable ${path.join('renderer', 'version.json')} (${(e && e.code) || 'unreadable'})`;
  }
  const site = String(doc.site || doc.url || '').trim();
  if (meta && meta[1].trim()) {
    return { stamp: meta[1].trim(), site, where: 'renderer/index.html' };
  }
  /* The stamp under another name, for a package whose page marker is absent: the products do not all use
   * `build`. A package that carries none says so rather than showing the app version twice. */
  const stamp = String(doc.build || doc.stamp || doc.id || '').trim();
  return { stamp, site, where: stamp ? 'renderer/version.json' : (why || 'renderer/index.html carries no build marker and version.json names no page') };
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
