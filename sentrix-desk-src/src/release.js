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
  const feed = url || (repo ? `https://api.github.com/repos/${repo}/releases?per_page=30` : '');
  if (!feed) return { configured: false, current };
  if (!force && cache && cache.feed === feed && Date.now() - cache.at < 6 * 3600000) return cache.value;
  let value;
  try {
    const { res, text } = await guardedFetch(feed, { headers: { accept: 'application/json', 'user-agent': 'sentrix-update-check' } }, { signal: AbortSignal.timeout(8000), allowPrivate });
    if (!res.ok) throw new Error(`the update feed answered ${res.status}`);
    const body = JSON.parse(text);
    let j;
    if (url) {
      j = body;
    } else {
      if (!Array.isArray(body)) throw new Error('the update feed did not return a release list');
      j = body.find((r) => !r.draft && String(r.tag_name || '').startsWith(PREFIX));
      if (!j) throw new Error(`no release in ${repo} carries the ${PREFIX} prefix, so which version is newest was not measured`);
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
