/* The release list is read by cursor over GraphQL, and a harness that stubs only the REST paths answers
 * 500 for an endpoint it has never seen. The worker records that verbatim as an upstream failure, so the
 * gate fails on its own blind spot and reports it as the worker's fault.
 *
 * Measured 2026-12-15: three router deploys in thirty minutes went red with feed_error "release feed
 * answered 500" on every platform, and the cause was the stub in tests/dl-route-families.mjs, which knew
 * api.github.com/repos/.../releases and not api.github.com/graphql. Two more harnesses had the same gap.
 *
 * So the answer is built here, once, and every harness that stubs GitHub uses it. A harness that meets an
 * endpoint it does not know should say so out loud rather than impersonate the outside world.
 */

/** The GraphQL answer for a release list, in the shape the worker's query asks for. */
export function graphqlResponse(json, list, init, pageSize = 100) {
  let vars = {};
  try { vars = (JSON.parse(String((init && init.body) || '{}')).variables) || {}; } catch { vars = {}; }
  const after = vars.cursor ? Number(String(vars.cursor).replace(/[^0-9]/g, '')) || 0 : 0;
  const slice = list.slice(after, after + pageSize);
  const next = after + pageSize < list.length ? String(after + pageSize) : null;
  const node = (r) => ({
    tagName: r.tag_name,
    isDraft: !!r.draft,
    isPrerelease: !!r.prerelease,
    publishedAt: r.published_at || null,
    createdAt: r.created_at || r.published_at || null,
    description: r.body || '',
    url: r.html_url,
    releaseAssets: {
      pageInfo: { hasNextPage: false },
      nodes: (r.assets || []).map((a) => (typeof a === 'string' ? { name: a, digest: 'sha256:' + '0'.repeat(64) } : a)),
    },
  });
  return json({ data: { repository: { releases: { pageInfo: { hasNextPage: !!next, endCursor: next }, nodes: slice.map(node) } } } });
}

/** Record an endpoint this stub had no answer for. Only the release host counts: a harness that
 *  deliberately leaves another host unreadable is testing what the worker does without it. */
export function noteGap(url, gaps) {
  if (url.hostname === 'api.github.com') gaps.add(url.hostname + url.pathname);
}

/** Print the gaps and say whether the run measured the stub instead of the worker. */
export function reportGaps(gaps) {
  if (!gaps.size) return false;
  console.log('HARNESS GAP: this stub had no answer for ' + gaps.size + ' endpoint(s), so the cases above measured the stub and not the worker:');
  for (const g of gaps) console.log('  not stubbed: ' + g);
  return true;
}
