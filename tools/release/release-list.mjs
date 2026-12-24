/* Reading a repository's release list to its end, in one place.
 *
 * WHY THIS IS ITS OWN MODULE. Every reader in this tree that walks releases needs the same three
 * properties, and each one learned them separately: the page count comes from the API's own Link header
 * rather than a number somebody picked, a short page ends the list, and a run that can see neither refuses
 * loudly instead of reporting a window as the world. Measured 2026-12-24: this repository's feed check had
 * a ten-page ceiling, another lane raised it to forty, and the repository had already passed a thousand
 * releases - so the check went to COULD-NOT-RUN on every run (51555138731) and a "large enough" number was
 * only a later expiry date. A ceiling the repository can permanently exceed is a check with an expiry date.
 *
 * The fixture beside this file plants both cases: a list whose Link header names three pages must be read
 * to three, and a host that always answers a full page and never names a last one must make the reader
 * refuse - not stop at its backstop and call what it saw the whole list.
 */
export const BACKSTOP_PAGES = 500;

export async function readRepoReleases(repo, { token = '', fetchImpl = fetch, perPage = 100 } = {}) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error(`invalid recorded repository: ${repo}`);
  const out = [];
  let lastPage = 0;
  let page = 1;
  for (; page <= BACKSTOP_PAGES; page++) {
    const res = await fetchImpl(`https://api.github.com/repos/${repo}/releases?per_page=${perPage}&page=${page}`, {
      headers: { accept: 'application/vnd.github+json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      signal: AbortSignal.timeout(60000)
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      const err = new Error(`the release list for ${repo} answered ${res.status}: ${body.slice(0, 300)}`);
      err.status = res.status;
      throw err;
    }
    if (page === 1) {
      const link = (res.headers && res.headers.get && res.headers.get('link')) || '';
      const m = /[?&]page=(\d+)[^>]*>;\s*rel="last"/.exec(link);
      lastPage = m ? Number(m[1]) : 0;
    }
    const batch = await res.json();
    out.push(...batch);
    if (batch.length < perPage) break;
    if (lastPage && page >= lastPage) break;
  }
  if (page > BACKSTOP_PAGES) {
    throw new Error(`${repo}: ${BACKSTOP_PAGES} pages of ${perPage} releases and the API never named a last page, so the newest release cannot be named from a list this reader cannot see the end of`);
  }
  return out;
}
