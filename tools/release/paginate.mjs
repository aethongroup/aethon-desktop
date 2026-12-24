/* A LIST READ TO THE END, OR A REFUSAL. One place, because the fixed page count keeps coming back.
 *
 * Ported from aethongroup/site-datum tools/release/paginate.mjs (58dade14) on 2026-12-24, where the same defect
 * had stopped every site deploy. In this repository five readers walked the release list with a number chosen the
 * day each was written (cut-repackage 40, fleet-sweep 40, version-parity 40, served-bytes 500,
 * check-update-pointer.py 500). A constant that was true when it was written is the same defect one release later.
 *
 * On 2026-12-24 aethongroup/aethon-desktop passed 2,000 releases. The built-but-not-served check walked the
 * release list twenty pages of a hundred, could no longer reach the end, refused - correctly - and every site
 * deploy stopped on "has more releases than 20 pages". The same shape was in three other readers in this tree and
 * five in aethon-desktop, each with its own number (20, 40, 500) chosen the day it was written. A constant that was
 * true when it was written is the same defect one release later, and a count of part of something is not a count
 * of it.
 *
 * Two protocols, because the two APIs state the end differently, and both statements are followed rather than
 * guessed:
 *   walkGitHubPages     GitHub says where the list ends in the Link header's rel="next". No link, no more pages.
 *   walkCloudflarePages Cloudflare says how many pages exist in result_info.total_pages.
 *
 * The ceiling in each is a bound on this loop, not on the list: reaching it is a refusal, named, and never a short
 * list passed off as the whole one.
 */

const DEFAULT_MAX = 500;

export async function walkGitHubPages(firstUrl, { headers = {}, maxPages = DEFAULT_MAX, what = 'the list', fetchImpl = null } = {}) {
  /* fetchImpl exists for one reader: served-bytes has a fixture seam (SERVED_BYTES_PAGES_DIR) that plants a
     truncated list so its refusal can be watched instead of argued about. The walk is the same walk; only the
     transport is the fixture's. */
  const doFetch = fetchImpl || ((u, o) => fetch(u, o));
  const all = [];
  let url = firstUrl;
  let page = 0;
  while (url) {
    page += 1;
    if (page > maxPages) throw new Error(`${what} still named a next page after ${maxPages} pages; it was not read to the end`);
    const r = await doFetch(url, { headers });
    if (r.status === 403 || r.status === 429) {
      const body = await r.text().catch(() => '');
      throw new Error(`${what} answered ${r.status}${/rate limit/i.test(body) ? ' (rate limit)' : ''} on page ${page}`);
    }
    if (!r.ok) throw new Error(`${what} answered ${r.status} on page ${page}`);
    const batch = await r.json();
    if (!Array.isArray(batch)) throw new Error(`${what} page ${page} was not a list`);
    all.push(...batch);
    /* The API's own statement about where the list ends. A short page with a next link means the bound moved,
       not that the list ended, so the link decides. */
    const link = r.headers.get('link') || '';
    const next = link.match(/<([^>]+)>;\s*rel="next"/);
    url = next ? next[1] : null;
  }
  return all;
}

export async function walkCloudflarePages(firstUrl, { headers = {}, perPage = 10, maxPages = DEFAULT_MAX, what = 'the list' } = {}) {
  const all = [];
  const sep = firstUrl.includes('?') ? '&' : '?';
  for (let page = 1; page <= maxPages; page += 1) {
    const url = `${firstUrl}${sep}page=${page}&per_page=${perPage}`;
    const r = await fetch(url, { headers });
    if (!r.ok) throw new Error(`${what} answered HTTP ${r.status} on page ${page}`);
    const body = await r.json();
    if (!body || body.success === false) throw new Error(`${what} answered success=false on page ${page}`);
    const batch = body.result || [];
    all.push(...batch);
    const total = (body.result_info && body.result_info.total_pages) || 1;
    if (!batch.length || page >= total) return all;
  }
  throw new Error(`${what} still had pages after ${maxPages}; it was not read to the end`);
}

/* ---- self-test: the walk follows the API's own statement, and refuses rather than returning a short list ---- */
async function selfTest() {
  const real = globalThis.fetch;
  const assert = (c, m) => { if (!c) throw new Error('SELFTEST FAILED: ' + m); };
  try {
    // GitHub: three pages, each naming the next in Link; a short page with a next link still continues.
    globalThis.fetch = async (url) => {
      const page = Number(new URL(url).searchParams.get('page'));
      const body = page < 3 ? Array.from({ length: page === 2 ? 1 : 100 }, (_, i) => ({ page, i })) : [];
      const headers = new Map();
      if (page < 3) headers.set('link', `<https://api.github.com/x?per_page=100&page=${page + 1}>; rel="next", <https://api.github.com/x?per_page=100&page=3>; rel="last"`);
      return { status: 200, ok: true, headers: { get: (k) => headers.get(k) || null }, json: async () => body };
    };
    const got = await walkGitHubPages('https://api.github.com/x?per_page=100&page=1', { what: 'test list' });
    assert(got.length === 101, `github walk returned ${got.length} rows, expected 101 (a short page with a next link must not end the walk)`);

    // GitHub: no next link means the end, even on a full page.
    globalThis.fetch = async () => ({ status: 200, ok: true, headers: { get: () => null }, json: async () => [{}, {}] });
    assert((await walkGitHubPages('https://api.github.com/x')).length === 2, 'a list with no next link must end');

    // GitHub: a ceiling reached is a refusal, never a short list.
    globalThis.fetch = async (url) => ({ status: 200, ok: true, headers: { get: () => `<${url}&page=2>; rel="next"` }, json: async () => [{}] });
    let refused = false;
    try { await walkGitHubPages('https://api.github.com/x?page=1', { maxPages: 3, what: 'endless list' }); } catch (e) { refused = /not read to the end/.test(e.message); }
    assert(refused, 'a list that never ends must be refused by name');

    // GitHub: a rate limit is its own message, not a silent empty list.
    globalThis.fetch = async () => ({ status: 403, ok: false, text: async () => 'API rate limit exceeded' });
    refused = false;
    try { await walkGitHubPages('https://api.github.com/x', { what: 'limited list' }); } catch (e) { refused = /403 \(rate limit\)/.test(e.message); }
    assert(refused, 'a rate limit must be named');

    // Cloudflare: total_pages decides, and reaching the ceiling is a refusal.
    globalThis.fetch = async (url) => {
      const page = Number(new URL(url).searchParams.get('page'));
      return { status: 200, ok: true, json: async () => ({ success: true, result: [{ page }], result_info: { total_pages: 3 } }) };
    };
    assert((await walkCloudflarePages('https://api.cloudflare.com/client/v4/x', { what: 'cf list' })).length === 3, 'cloudflare walk must read all total_pages');
    globalThis.fetch = async (url) => {
      const page = Number(new URL(url).searchParams.get('page'));
      return { status: 200, ok: true, json: async () => ({ success: true, result: [{ page }], result_info: { total_pages: 99 } }) };
    };
    refused = false;
    try { await walkCloudflarePages('https://api.cloudflare.com/client/v4/x', { maxPages: 4, what: 'endless cf list' }); } catch (e) { refused = /not read to the end/.test(e.message); }
    assert(refused, 'a cloudflare list past the ceiling must be refused');

    // An empty list is an answer, not a failure.
    globalThis.fetch = async () => ({ status: 200, ok: true, headers: { get: () => null }, json: async () => [] });
    assert((await walkGitHubPages('https://api.github.com/x')).length === 0, 'an empty list is an empty list');
  } finally {
    globalThis.fetch = real;
  }
  console.log('PAGINATE OK: the walk follows the listing\'s own statement of where it ends, and a ceiling reached is a refusal by name.');
}

if (process.argv[1] && import.meta.url === `file://${process.argv[1]}` && process.argv.includes('--self-test')) {
  selfTest().catch((e) => { console.error(e.message); process.exit(1); });
}
