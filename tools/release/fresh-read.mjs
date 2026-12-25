/* One rule for reading a live document as it is right now.
 *
 * On 2026-12-25 served-vs-committed.mjs sent `cache-control: no-cache` as a REQUEST header and did not bust
 * the URL. A request header asks an intermediary to revalidate; it says nothing to a client-side cache, and
 * nothing to an edge holding a copy keyed by the bare URL. Every row of that comparison is read through two
 * such calls, so the hole sat under every number it printed - the numbers happened to match the host, which
 * is the only reason it read green.
 *
 * Three parts, and each does what the others do not:
 *   cache: 'no-store'      the client must not store the answer (derive-downloads.mjs does this in four places)
 *   cache-control, pragma  an intermediary that honours the header revalidates
 *   ?cb=<unique per read>  no two reads share a cache key, so a copy keyed by URL cannot be inherited
 *
 * And a bound. fetch has no default timeout, so one socket that never answers held a whole comparison open
 * with no verdict and no end: the run dies at the job's timeout and the row says nothing about the host.
 * 30s matches derive-downloads' FETCH_MS; a caller may pass its own `timeoutMs`, and its own `signal` wins
 * over both, because it may be bounding something longer than one read.
 *
 * The buster is appended, not assumed: a URL that already carries a query gets `&`, not a second `?`. A caller
 * may pass what else it needs (a redirect mode, a user agent, a signal); headers are merged, and no-store is
 * not overridable - a reader that stores the answer is the defect this module exists to prevent.
 */
export const READ_TIMEOUT_MS = Number(process.env.FRESH_READ_TIMEOUT_MS || 30000);
let reads = 0;
export const busted = (url) => `${url}${url.includes('?') ? '&' : '?'}cb=${Date.now()}-${++reads}`;
/* A caller that already busts its own URL keeps its buster. served-files.mjs, for one, busts per retry attempt
   with the attempt number in the value, which is what makes its "previous bytes once, the reference's on the
   next read" case a real second read - adding a second cb beside it would keep the freshness and lose the
   attempt from the URL. So: add one when there is none, and never double it. */
export const hasBuster = (url) => /[?&]cb=/.test(url);
/* The buster is ours, so a check that reports the URL it read must not report ours. Response.url carries the
   query a caller asked with, so a check that prints it (verify-site says "status 200 at <url>", latest-vs-version
   parses the tag out of the final URL) would otherwise start naming a cb= that means nothing to a reader. */
export const withoutBuster = (url) => String(url)
  .replace(/([?&])cb=[^&]*(?=&|$)/, '$1')
  .replace(/[?&]$/, '');
export const freshRead = (url, init = {}) => {
  const { timeoutMs, ...rest } = init;
  return fetch(hasBuster(url) ? url : busted(url), {
    ...rest,
    headers: { 'cache-control': 'no-cache', pragma: 'no-cache', ...(rest.headers || {}) },
    cache: 'no-store',
    signal: rest.signal ?? AbortSignal.timeout(Number(timeoutMs) || READ_TIMEOUT_MS),
  });
};
