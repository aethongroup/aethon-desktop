'use strict';
// What version is running, what changed, and is there a newer one.
const fs = require('fs'), path = require('path');
const { guardedFetch } = require('./connectors/http');
const root = path.join(__dirname, '..');
const version = () => JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;

/** CHANGELOG.md: "## 2.1.0 - 2026-11-30" then "- English text // النص العربي" lines */
function changelog(limit = 20) {
  let text = ''; try { text = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8'); } catch { return []; }
  const out = []; let cur = null;
  for (const line of text.split('\n')) {
    const h = /^##\s+(\d+\.\d+\.\d+)\s*(?:-\s*(.+))?$/.exec(line.trim());
    if (h) { cur = { version: h[1], date: (h[2] || '').trim(), items: [] }; out.push(cur); continue; }
    const b = /^-\s+(.+)$/.exec(line.trim()); if (b && cur) { const [en, ar] = b[1].split(' // '); cur.items.push({ en: en.trim(), ar: (ar || en).trim() }); }
  }
  return out.slice(0, limit);
}
const cmp = (a, b) => { const x = String(a).replace(/^v/, '').split('.').map(Number), y = String(b).replace(/^v/, '').split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); } return 0; };

let cache = null;
/** looks at a release feed (GitHub "latest release" JSON, or {version,url,notes}); remembered for 6 hours */
async function checkUpdate({ url, repo, allowPrivate, force }) {
  const current = version();
  // /releases/latest is whatever landed last, not the newest SENTRIX release: an audio pack or a docs
  // bundle published into the same repository takes that slot, and the check then either offers its tag as
  // a version or refuses with "no version" and hides the real one. So the list is read and the product's
  // own tag prefix picked out of it, and a list with no such release is an error naming the prefix rather
  // than a quiet "you are on the latest". The comparison and the version test are untouched.
  const PREFIX = 'sentrix-v';
  /* The list is read a page at a time until a release carrying this product's tag prefix is found.
     One page was not enough and the failure was invisible from outside: on 2026-12-15 the repository held
     55 releases and the newest 30 carried no sentrix-v tag, so a deployed client answered "no release
     carries the sentrix-v prefix" - an error, not an update. Raising per_page would have worked that day
     and broken again the next time the list outgrew the number, so the page count is a bound with a
     reason rather than a guess: thirty per page, twenty pages, and the code says what it read when it
     finds nothing. Twenty pages is six hundred releases, twice the three hundred the repository held on
     2026-12-15 - the list grew from 55 to 300 in a day, so a bound of eight pages (240) would already
     have been too small to reach a release at position 250. Thirty per page is not a leftover either: a
     hundred releases in one response is over a megabyte of JSON with their notes in it, and the guarded
     fetch refuses a body that size, which is how the first version of this fix failed its own live
     check. A release list is newest-first, so the first match on the first page that has one is the
     newest match. */
  const PER_PAGE = 30, MAX_PAGES = 20;
  const feed = url || (repo ? `https://api.github.com/repos/${repo}/releases` : '');
  if (!feed) return { configured: false, current };
  if (!force && cache && cache.feed === feed && Date.now() - cache.at < 6 * 3600000) return cache.value;
  let value;
  try {
    let j = null, pages = 0;
    if (url) {
      const { res, text } = await guardedFetch(url, { headers: { accept: 'application/json', 'user-agent': 'sentrix-update-check' } }, { signal: AbortSignal.timeout(8000), allowPrivate });
      if (!res.ok) throw new Error(`the update feed answered ${res.status}`);
      j = JSON.parse(text);
    } else {
      for (let page = 1; page <= MAX_PAGES; page++) {
        const u = `${feed}?per_page=${PER_PAGE}&page=${page}`;
        const { res, text } = await guardedFetch(u, { headers: { accept: 'application/json', 'user-agent': 'sentrix-update-check' } }, { signal: AbortSignal.timeout(8000), allowPrivate });
        if (!res.ok) throw new Error(`the update feed answered ${res.status} on page ${page}`);
        const body = JSON.parse(text);
        if (!Array.isArray(body)) throw new Error('the update feed did not return a release list');
        pages++;
        j = body.find((r) => !r.draft && String(r.tag_name || '').startsWith(PREFIX)) || null;
        if (j || body.length < PER_PAGE) break;
      }
      if (!j) throw new Error(`no release in ${repo} carries the ${PREFIX} prefix in the ${pages} page(s) of ${PER_PAGE} read, so which version is newest was not measured`);
    }
    let latest = String(j.tag_name || j.version || '');
    if (latest.startsWith(PREFIX)) latest = latest.slice(PREFIX.length);
    latest = latest.replace(/^v/, '');
    if (!/^\d+\.\d+\.\d+/.test(latest)) throw new Error('the update feed has no version');
    value = { configured: true, current, latest, updateAvailable: cmp(latest, current) > 0, url: j.html_url || j.url || '', notes: String(j.body || j.notes || '').slice(0, 2000), checkedAt: new Date().toISOString() };
  } catch (e) { value = { configured: true, current, error: e.message, checkedAt: new Date().toISOString() }; }
  cache = { feed, at: Date.now(), value }; return value;
}
module.exports = { version, changelog, checkUpdate, cmp };
