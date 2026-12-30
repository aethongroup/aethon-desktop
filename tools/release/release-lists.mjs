/* The release list, read by cursor through GraphQL - ONE read, in one place.
 *
 * This is the generator's own reader (derive-downloads.mjs), lifted out unchanged so a second caller can use
 * the same code instead of a second implementation. Two reads of the same lists that can disagree is how the
 * cross-check came to report agreement against a list it had not read: on 2026-12-30 the page-number REST read
 * stopped at GitHub's 1,000-result ceiling with HTTP 422 at page 11, the caller fell back to the duplicate
 * report's own list, and the run exited 0 with the sentence "COMPARE: not run, no list read this run".
 *
 * A token is required: the GraphQL API refuses anonymous reads. A run without one is could-not-run, and it
 * names the names it looked for. It does not fall back to the page-number read, because that read stops at
 * result 1,000 and a list built from part of a list is indistinguishable from a complete one.
 *
 * Failures that are not the releases' fault (no token, rate limited) throw an error carrying
 * `couldNotRun: true`; the caller decides whether that is an exit 3 or a sentence. Everything else throws.
 */
const defaultSleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* THE HEADERS THE READ SENDS, WHICH THE LIFT LEFT BEHIND. derive-downloads.mjs defined
   `const headers = { accept: 'application/vnd.github+json', 'user-agent': 'datum-downloads-page' }` at module
   scope, and the read used it; when the read moved into this module the spread came with it and the constant did
   not, so the first real GraphQL read died with "headers is not defined" (route-cross-check run 52687367759,
   2026-12-30) and answered COULD-NOT-RUN. Nothing had exercised that line before: the page-number REST fallback
   it replaced was the path that ran. */
const headers = { accept: 'application/vnd.github+json', 'user-agent': 'datum-downloads-page' };

export async function readReleaseList(repo, opts = {}) {
  const token = String(opts.token || '');
  const TOKEN_FILE = String(opts.tokenFile || '');
  const FETCH_MS = Number(opts.fetchMs || 30000);
  const sleep = opts.sleep || defaultSleep;
  const stopBefore = opts.stopBefore || null;
  const cap = Number(opts.cap || 50);
  const allowCapHit = !!opts.allowCapHit;
  if (!token) {
    /* NO TOKEN IS COULD-NOT-RUN, NOT A DEGRADED READ. This used to fall back to the page-number REST read,
       which stops at GitHub's 1,000-result ceiling - so the run generated a feed from part of a list and the
       result looked exactly like a complete one. That fallback existed because once there was no other read;
       there is one now, and a wrong mode kept for a caller that does not exist is a mode somebody will
       eventually call and believe. Measured 2026-12-22: run 51044589831 took that path because the step
       exported GH_TOKEN and this file read GITHUB_TOKEN, and it died at result 1,000 five minutes in. */
    throw Object.assign(new Error(`COULD-NOT-RUN: the release list for ${repo} cannot be read without a token. Looked for GITHUB_TOKEN and GH_TOKEN${TOKEN_FILE ? ' and ' + TOKEN_FILE : ''}, and found none. The only complete read is by cursor, the GraphQL API refuses anonymous reads, and the page-number REST read stops at GitHub's 1,000-result ceiling - a feed built from part of a list looks complete and is not. Nothing was generated and nothing was said about the releases.`), { couldNotRun: true });
  }
  const CAP = cap;
  const all = [];
  const [owner, name] = String(repo).split('/');
  if (!owner || !name) throw new Error(`the repository "${repo}" is not an owner/name pair, so the release list cannot be asked for`);
  const query = `query($owner:String!,$name:String!,$cursor:String){
    repository(owner:$owner,name:$name){
      releases(first:100, after:$cursor, orderBy:{field:CREATED_AT,direction:DESC}){
        pageInfo{hasNextPage endCursor}
        nodes{
          tagName isDraft isPrerelease publishedAt createdAt description
          releaseAssets(first:100){ pageInfo{hasNextPage} nodes{ name size digest } }
        }
      }
    }
  }`;
  let cursor = null;
  for (let page = 1; page <= CAP; page++) {
    let res = null, why = '', answer = null;
    for (let attempt = 1; attempt <= 4; attempt++) {
      res = await fetch('https://api.github.com/graphql', { signal: AbortSignal.timeout(FETCH_MS), method: 'POST',
        headers: { ...headers, 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({ query, variables: { owner, name, cursor } }),
      });
      let text = '';
      try { text = await res.text(); } catch { text = ''; }
      try { answer = JSON.parse(text); } catch { answer = null; }
      const errors = (answer && answer.errors) || null;
      const firstError = errors && errors[0] ? String(errors[0].message || '') : '';
      const rateLimited = res.status === 429 || (res.status === 403 && /rate limit|abuse/i.test(text + ' ' + firstError))
        || /rate limit|abuse detection/i.test(firstError);
      why = `api.github.com/graphql answered HTTP ${res.status}`
        + (firstError ? ` (${firstError.replace(/\s+/g, ' ').slice(0, 200)})` : '')
        + `; body=${String(text).replace(/\s+/g, ' ').slice(0, 200)}`;
      if (rateLimited) {
        throw Object.assign(new Error(`COULD-NOT-RUN: the release list for ${repo} could not be read by cursor because the GraphQL API refused the read as rate limited: ${why}. Nothing was generated and nothing was said about the releases. The read is a budget, not a fault in the releases, and re-running later is the whole fix.`), { couldNotRun: true });
      }
      if (res.ok && !errors && answer && answer.data) break;
      const waitable = res.status === 429 || res.status === 403 || res.status >= 500 || !res.ok;
      if (!waitable || attempt === 4) break;
      const pause = Math.min(30000, 2000 * Math.pow(2, attempt - 1));
      console.error(`release list for ${repo} answered on attempt ${attempt}, waiting ${Math.round(pause / 1000)}s: ${why}`);
      await sleep(pause);
    }
    if (!answer || !answer.data || !answer.data.repository) {
      throw new Error(`release list for ${repo} could not be read by cursor: ${why}. The token this run holds is ${token ? 'set' : 'EMPTY'}`);
    }
    const rels = answer.data.repository.releases;
    if (!rels || !Array.isArray(rels.nodes)) {
      throw new Error(`release list for ${repo} answered without a releases connection, so nothing about the releases was read: ${why}`);
    }
    for (const n of rels.nodes) {
      const assets = (n.releaseAssets && n.releaseAssets.nodes) || [];
      if (n.releaseAssets && n.releaseAssets.pageInfo && n.releaseAssets.pageInfo.hasNextPage) {
        throw new Error(`release ${n.tagName} carries more than 100 assets, so its file list would be built from part of the release. The feed is never built from part of a list, so this run stops here rather than publishing a row that cannot see the rest of that release.`);
      }
      all.push({
        tag_name: n.tagName,
        draft: !!n.isDraft,
        prerelease: !!n.isPrerelease,
        published_at: n.publishedAt || null,
        created_at: n.createdAt || null,
        body: n.description || '',
        assets: assets.map((a) => ({
          name: a.name,
          size: a.size,
          digest: a.digest || null,
          browser_download_url: `https://github.com/${repo}/releases/download/${n.tagName}/${a.name}`,
        })),
      });
    }
    if (stopBefore && page === 1) {
      console.log(`release list for ${repo}: reading every page by cursor, because no page boundary is sound for "published since" (a stop would have fallen at ${new Date(stopBefore).toISOString()})`);
    }
    if (!rels.pageInfo || !rels.pageInfo.hasNextPage) {
      console.log(`release list for ${repo}: read to the end of the list in ${page} page(s) of at most 100, ${all.length} release(s), which is every release the repository has`);
      break;
    }
    cursor = rels.pageInfo.endCursor;
    if (page === CAP) {
      if (!allowCapHit) throw new Error(`the release listing for ${repo} hit the ${CAP}-page cap with more still to read, so the feed would be built from part of the releases`);
      console.log(`deeper read for ${repo}: stopped at the ${CAP}-page ceiling, which is as far as this read goes`);
      break;
    }
  }
  return all.filter((r) => !r.draft && !r.prerelease).sort((a, b) => {
    const ta = Date.parse(a.published_at || a.created_at || 0);
    const tb = Date.parse(b.published_at || b.created_at || 0);
    return tb - ta;
  });
}
