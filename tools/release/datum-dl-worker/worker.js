// THIS FILE IS AN INPUT OF THE PUSH DEPLOY, AND THAT IS A FACT THE FILTER HAS TO CARRY. The workflow's paths list named
// this directory with a glob until 2026-12-27, so a change to a readback tool in it redeployed aethon-dl - the host every
// download in the fleet goes through - and moved the body the readback was comparing against. The list names the shipped
// files now; this comment is here so the worker.js path itself is exercised by a push rather than by a manual dispatch, and
// the bundler strips comments, so the deployed program is unchanged.
// AETHON / DATUM download router.
// /gh/<owner>/<repo>/<tag>/<file> stream the release asset for a repo we own, 302 to GitHub otherwise
// /latest/<product>/<os>           302 to the newest release that really has an asset for that OS
// /version/<product>/<os>          JSON: resolved version, file, url, sha256 sidecar
// /version/<product>               JSON: every platform at once
// A download route never falls back to an HTML page: a missing asset is a JSON 404.
//
// REDEPLOYED ON PURPOSE, 2026-12-24. Issue #3426 records what happened on the night of 23 December:
// the router was rolled back in production and the Worker went on serving a build older than main,
// with nothing left to re-deploy it because the next commit that touched this directory was waiting
// on a release nobody had scheduled. This comment is that commit. It changes no behaviour on purpose -
// a router deploy has to be provable against the code that was already reviewed, and a "while I am
// here" fix would make the readback after it say two things at once. The readback that matters is the
// one dl-worker-push-deploy.yml takes: it must deploy, prove the routes, and not roll back.
//
// Every URL this worker hands out is its own /gh path, so a download link in someone's hand names a
// host we control. What sits behind /gh can change - GitHub's release asset today, R2 next - without
// a single published string moving. That is the point: on 2026-12-09 aethon-desktop had 186 links in
// the user's chat that were raw github.com asset URLs, and none of them could have survived the repo
// going private.
//
// WHAT STREAMING COSTS, because this was tried and reverted once. Until 2026-12-08 /gh streamed
// every repo; a download was one request per byte range, a paused-and-resumed download several, and
// on 8 Dec that plus metadata polling spent the free plan's 100,000 requests by 15:05Z and left every
// download and in-app update dead until the reset. Streaming is back on 2026-12-09 for our own repos
// only, on the arithmetic that a download is a handful of requests and the polling was the fire. If
// The second path is meant to be R2, and R2 is not available to this account: the API answers
// "Please enable R2 through the Cloudflare Dashboard", which needs billing details entered in the
// dashboard by the account owner. Do not plan around an R2 bucket until someone has turned it on.
// Until then /gh must not fail alone, so it does not: see fallback().

// Keep the deployed worker self-contained: route and deployment gates import a temporary copy.
// Build status is deliberately separate from the updater's published artifact rows.
// The issuer is GitHub's OIDC issuer, the audience is this writer's own, and the token must name this
// branch and this repository: a token minted for another workflow, another branch or another repository is
// refused before any write. This writer also binds the immutable repo IDs and check run ID. It is never
// called on a read. (It used to say "same as ORION's lang-fill verifier"; that door was removed on
// 2026-12-28 and this sentence now states the binding rather than comparing it to a file that is gone.)
const ISSUER = 'https://token.actions.githubusercontent.com';
const REPO = 'aethongroup/aethon-desktop';
const AUDIENCE = 'datum-build-status-v1';
const EVENTS = new Set(['workflow_dispatch', 'repository_dispatch', 'push', 'release', 'schedule']);
let cache = { keys: null, until: 0, pending: null };
function bytes(s) {
  return Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
}
function decode(s) { return JSON.parse(new TextDecoder().decode(bytes(s))); }
const denied = (status = 401) => ({ status });
const numericId = s => typeof s === 'string' && /^[1-9][0-9]{0,23}$/.test(s);
async function publicKeys(now) {
  if (cache.keys && now < cache.until) return cache.keys;
  if (!cache.pending) cache.pending = (async () => {
    const r = await fetch(`${ISSUER}/.well-known/jwks`, {
      headers: { accept: 'application/json' }, signal: AbortSignal.timeout(2500), redirect: 'error',
    });
    if (!r.ok) throw new Error('issuer unavailable');
    const {keys} = await r.json();
    if (!Array.isArray(keys) || !keys.length) throw new Error('issuer returned no keys');
    cache = {keys, until: now + 300_000, pending: null};
    return keys;
  })().finally(() => { cache.pending = null; });
  return cache.pending;
}
export async function verifyBuildWriter(request, now = Date.now()) {
  const token = request.headers.get('authorization') || '';
  if (token.length > 12_000 || !/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/i.test(token)) return denied();
  const parts = token.slice(7).split('.');
  let h, c;
  try { h = decode(parts[0]); c = decode(parts[1]); } catch { return denied(); }
  if (!h || !c || h.alg !== 'RS256' || typeof h.kid !== 'string' || !/^[\w-]{1,160}$/.test(h.kid)) return denied();
  const t = Math.floor(now / 1000);
  const aud = Array.isArray(c.aud) ? c.aud : [c.aud];
  const workflow = new RegExp(`^${REPO}/\\.github/workflows/[a-zA-Z0-9_.-]+\\.ya?ml@refs/heads/main$`);
  if (c.iss !== ISSUER || aud.length !== 1 || aud[0] !== AUDIENCE || c.repository !== REPO ||
      c.repository_id !== '1475921676' || c.repository_owner_id !== '362444838' ||
      c.ref !== 'refs/heads/main' || !EVENTS.has(c.event_name) ||
      !workflow.test(c.workflow_ref || '') || (c.job_workflow_ref && !workflow.test(c.job_workflow_ref)) ||
      ![c.exp,c.iat,c.nbf].every(Number.isInteger) || c.exp <= t || c.exp <= c.iat || c.exp - c.iat > 600 ||
      c.iat > t + 20 || c.nbf > t + 20 || !numericId(c.run_id) || !numericId(c.run_attempt) || !numericId(c.check_run_id)) return denied();
  let list;
  try { list = await publicKeys(now); } catch { return denied(503); }
  const jwk = list.find(k => k.kid === h.kid && k.kty === 'RSA' && (!k.alg || k.alg === 'RS256') && (!k.use || k.use === 'sig'));
  if (!jwk) return denied();
  try {
    const alg = {name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256'};
    const key = await crypto.subtle.importKey('jwk', {kty:'RSA', n:jwk.n, e:jwk.e}, alg, false, ['verify']);
    if (!await crypto.subtle.verify(alg, key, bytes(parts[2]), new TextEncoder().encode(parts[0] + '.' + parts[1]))) return denied();
  } catch { return denied(); }
  return { status: 200, job: [c.run_id,c.run_attempt,c.check_run_id].join(':') };
}

export const BUILD_PLATFORMS = ['android','windows','linux','linux-deb','mac','mac-intel','web'];
export const LEASE_MS = 125_000;
/* How old the document's own registry snapshot may be and still answer a page view. The document is
   regenerated on a thirty-minute schedule, so this is deliberately looser than that - what it must not
   do is serve a snapshot from before the last generation as if it were now. Beyond it the object is
   asked instead, which is the old behaviour and the honest fallback when the generation could not read
   the registry at all. */
const BUILD_SNAPSHOT_MAX_AGE_MS = 45 * 60_000;
const MAX_CUT_MS = 3 * 60 * 60_000;
const SESSION = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const VERSION = /^[0-9][a-zA-Z0-9.+-]{0,47}$/;
const NO_STORE = {'cache-control':'no-store', 'access-control-allow-origin':'*'};

// Only the Workers' private bindings reach this class. Public writes first verify GitHub's
// assertion and derive the job identity from it, never from a request body or a read URL.
export class BuildStatus {
  constructor(ctx) {
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS builds (
      id TEXT NOT NULL, product TEXT NOT NULL, platform TEXT NOT NULL, version TEXT NOT NULL,
      started INTEGER NOT NULL, expires INTEGER NOT NULL, finished INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY(id, platform))`);
  }
  async fetch(request) {
    const now = Date.now();
    if (request.method === 'GET') {
      const product = new URL(request.url).searchParams.get('product') || '';
      const rows = this.sql.exec(`SELECT product,platform,version,started,expires FROM builds
                                   WHERE finished=0 AND expires>? AND (?='' OR product=?)
                                   ORDER BY started DESC, version ASC`, now, product, product).toArray();
      return Response.json(rows);
    }
    const {op,id,product,version,platforms} = await request.json();
    this.sql.exec('DELETE FROM builds WHERE started <= ?', now - MAX_CUT_MS);
    // After a lease expires, a delayed heartbeat cannot resurrect it. A finish tombstone also
    // prevents an in-flight heartbeat getting to the store after the job's terminal step.
    for (const platform of platforms) {
      if (op === 'begin') {
        this.sql.exec(`INSERT OR IGNORE INTO builds(id,product,platform,version,started,expires) VALUES(?,?,?,?,?,?)`,
          id,product,platform,version,now,now+LEASE_MS);
      } else if (op === 'heartbeat') {
        this.sql.exec(`UPDATE builds SET expires=min(started+?,?) WHERE id=? AND product=? AND platform=? AND version=? AND finished=0 AND expires>?`,
          MAX_CUT_MS,now+LEASE_MS,id,product,platform,version,now);
      } else {
        this.sql.exec(`INSERT INTO builds(id,product,platform,version,started,expires,finished) VALUES(?,?,?,?,?,?,1)
          ON CONFLICT(id,platform) DO UPDATE SET finished=1,expires=0 WHERE product=excluded.product AND version=excluded.version`,
          id,product,platform,version,now,0);
      }
    }
    return new Response(null,{status:204});
  }
}

function statusStore(env) {
  return env?.BUILD_STATUS?.get(env.BUILD_STATUS.idFromName('primary-build-status-v1'));
}
export async function readBuildLeases(env, product = '') {
  try {
    const store = statusStore(env);
    if (!store) return {verified:false, rows:[]};
    const result = await store.fetch(`https://build-status.internal/?product=${encodeURIComponent(product)}`);
    if (!result.ok) return {verified:false, rows:[]};
    return {verified:true, rows:await result.json()};
  } catch { return {verified:false, rows:[]}; }
}

export async function writeBuildLease(request, env, knownProduct) {
  if (request.method !== 'POST') return new Response(null, {status:405,headers:{allow:'POST',...NO_STORE}});
  const writer = await verifyBuildWriter(request);
  if (writer.status !== 200) return Response.json({error:'build_writer_not_verified'}, {status:writer.status,headers:NO_STORE});
  let m;
  try {
    const raw = await request.text();
    if (raw.length > 1024) throw new Error('too long');
    m = JSON.parse(raw);
  } catch { return Response.json({error:'invalid_build_lease'},{status:400,headers:NO_STORE}); }
  if (!m || !['begin','heartbeat','finish'].includes(m.op) || !knownProduct(m.product) ||
      typeof m.version !== 'string' || !VERSION.test(m.version) || typeof m.session !== 'string' || !SESSION.test(m.session) ||
      !Array.isArray(m.platforms) || m.platforms.length < 1 || m.platforms.length > BUILD_PLATFORMS.length ||
      !m.platforms.every(p=>BUILD_PLATFORMS.includes(p)) || new Set(m.platforms).size !== m.platforms.length) {
    return Response.json({error:'invalid_build_lease'},{status:400,headers:NO_STORE});
  }
  try {
    const store = statusStore(env);
    if (store) return await store.fetch('https://build-status.internal/', {method:'POST', body:JSON.stringify({
      op:m.op, id:writer.job+':'+m.session, product:m.product, version:m.version, platforms:m.platforms,
    })});
  } catch { /* public downloads must stay up when reporting is down */ }
  return Response.json({error:'build_store_unavailable'},{status:503,headers:NO_STORE});
}

export function buildStates(doc, leases, product = '', now = Date.now()) {
  // Keep metadata additive: consumers of `platforms` expect that its entries are actual published artifacts.
  const products = Object.create(null);
  const put = (key, os) => ((products[key] ||= Object.create(null))[os] ||= {state:'absent', published:null, building:[]});
  for (const [key,d] of Object.entries(doc?.products || {})) {
    if (product && product !== key) continue;
    for (const os of BUILD_PLATFORMS) {
      const p = d?.platforms?.[os];
      const r = put(key,os);
      if (p?.state === 'retired') { r.state = 'retired'; continue; }
      if (p?.version && (!p.state || p.state === 'build')) {
        r.state = 'published'; r.published = p.version;
      }
    }
  }
  for (const x of leases.rows || []) {
    if ((!product || x.product === product) && BUILD_PLATFORMS.includes(x.platform) && VERSION.test(x.version) &&
        Number.isFinite(x.started) && Number.isFinite(x.expires) && x.started <= now && x.expires > now) {
      const r = put(x.product,x.platform);
      if (r.state === 'retired' || r.published === x.version || r.building.some(b=>b.version === x.version)) continue;
      r.building.push({version:x.version,startedAt:new Date(x.started).toISOString(),expiresAt:new Date(x.expires).toISOString()});
    }
  }
  for (const [alias,target] of Object.entries(ALIASES)) {
    if (!products[alias] || !products[target]) continue;
    for (const os of BUILD_PLATFORMS) {
      const row = products[alias][os];
      if (row?.state !== 'retired') row.building = (products[target][os]?.building || []).filter(b=>b.version !== row.published);
    }
  }
  return {schema:1, verified:leases.verified, observedAt:new Date(now).toISOString(), products};
}

// Pure browser entrypoint served by the door. Mark a spot beside an existing download with
// data-datum-build-product and data-datum-build-platform. Never touch its href, text or enabled state.
export const BUILD_STATUS_CLIENT_JS = String.raw`(function mountDatumBuildStatus() {
  const script = document.currentScript;
  const endpoint = new URL('/build-status.json', script.src);
  const selector = '[data-datum-build-product][data-datum-build-platform]';
  let at = 0, received = 0, wall = 0;
  let snapshot = null, currentRead = null, poll = null, expire = null;
  const painted = new WeakMap();
  function visible() { return document.visibilityState !== 'hidden'; }
  function paint() {
    clearTimeout(expire);
    let nextExpiry = Infinity;
    const now = at + Math.max(performance.now()-received, Date.now()-wall, 0);
    const arabic = /^ar(?:-|$)/i.test(document.documentElement.lang || '') ||
      (!document.documentElement.lang && document.documentElement.dir === 'rtl');
    document.querySelectorAll(selector).forEach(slot => {
      const {datumBuildProduct:p,datumBuildPlatform:os,datumBuildPublished:published} = slot.dataset;
      const builds = snapshot?.products?.[p]?.[os]?.building || [];
      const active = builds.filter(b => {
        const end = Date.parse(b.expiresAt);
        if (b.version === published || !Number.isFinite(end) || end <= now) return false;
        nextExpiry = Math.min(nextExpiry,end);
        return true;
      });
      const key = JSON.stringify([arabic,active.map(b=>[b.version,b.startedAt])]);
      if (key === painted.get(slot)) return;
      painted.set(slot,key);
      slot.hidden = !active.length;
      slot.setAttribute('aria-live','polite');
      slot.replaceChildren();
      for (const b of active) {
        const started = new Date(b.startedAt);
        if (!Number.isFinite(+started)) continue;
        const line = document.createElement('span');
        line.style.display = 'block';
        const version = document.createElement('bdi');
        version.textContent = b.version;
        const time = document.createElement('time');
        time.dateTime = b.startedAt;
        time.textContent = new Intl.DateTimeFormat(arabic ? 'ar-EG' : 'en', {
          month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short',
        }).format(started);
        line.append(arabic ? 'نسخة ' : 'Version ',version,
          arabic ? ' لسه بتتبني. بدأت ' : ' is still building. Started ',time);
        slot.appendChild(line);
      }
    });
    if (Number.isFinite(nextExpiry)) expire = setTimeout(paint,Math.max(0,nextExpiry-now)+5);
    return Number.isFinite(nextExpiry);
  }
  function refresh() {
    if (currentRead || !visible()) return;
    clearTimeout(poll);
    if (!document.querySelector(selector)) return;
    currentRead = fetch(endpoint,{cache:'no-store',signal:AbortSignal.timeout(4000)})
      .then(r=>r.ok ? r.json() : null)
      .then(s=>{
        at = Date.parse(s?.observedAt); received = performance.now(); wall = Date.now();
        snapshot = s?.verified === true && Number.isFinite(at) ? s : null;
      })
      .catch(()=>{ snapshot = null; })
      .finally(()=>{
        currentRead = null;
        /* POLLED AT THE LEASE'S OWN RESOLUTION. This was 35 seconds, four reads for every one that could
       differ: a lease cannot change state faster than LEASE_MS (125s), so a faster poll only spends the
       account's Durable Objects allowance on an answer that cannot have moved. With the registry served
       from the document a poll no longer reaches the object at all, and this keeps even that cheap read
       honest. */
    if (paint() && visible()) poll = setTimeout(refresh,125_000);
      });
  }
  let sawSlots = Boolean(document.querySelector(selector));
  const observer = new MutationObserver(()=>{
    const hasSlots = Boolean(document.querySelector(selector));
    const added = hasSlots && !sawSlots;
    sawSlots = hasSlots;
    paint();
    if (added) refresh();
  });
  observer.observe(document.documentElement,{
    childList:true,subtree:true,attributes:true,
    attributeFilter:['lang','dir','data-datum-build-product','data-datum-build-platform','data-datum-build-published'],
  });
  document.addEventListener('visibilitychange',()=>{ if (visible()) { paint(); refresh(); } else clearTimeout(poll); });
  refresh();
})();`;

var REPO_DEFAULT = "aethongroup/aethon-desktop";
var CACHE_VERSION = "v35";

/* How old a cached download document may be before the request that notices replaces it. The generator
   runs on every feed change and the document names its own generation time, so this is a bound on how long
   a location can serve a superseded copy - not a refresh schedule. Five minutes is shorter than any window
   in which a person is told about a release, and long enough that ordinary traffic still shares one read. */
var DOC_MAX_AGE_MS = 90 * 1000;

/* HOW OFTEN ONE LOCATION MAY GO BACK TO THE ORIGIN FOR A DOCUMENT IT ALREADY HOLDS.

   The bound above is a fact about the document's age, and the document states its own generation time.
   The generator runs when the feed changes, which is roughly hourly, so for most of every hour the
   document's `generated` stamp is older than doorMaxAgeSeconds - and until 2026-12-24 every single
   request that noticed that replaced the copy. Measured that day: 160,784 reads of /versions.json in
   13.7 hours against a document that changed at most once an hour, 1,613 of them inside one five-minute
   window, and 5,908 client 504s on /version/<product>/<os> while the origin was saturated. A 504 carries
   no body, so an update check learned nothing at all - the one answer it cannot use.

   So the rule keeps its first half and gains a floor taken from the same number the generator wrote:
   a copy whose stamp is past the bound is still replaced, but only once this location has held it for
   that long. One read per location per doorBound, revalidated with If-None-Match so the usual cost is a
   304 and no body. A copy taken before a generation is therefore replaced within doorBound of it (300 s
   as the document is written today) instead of within one request of it, which is inside the window the
   generator itself promises. */

/* THE ORIGIN READ HAS A CEILING. Without one a saturated origin holds the request open until the edge
   gives up on the worker and answers the caller with a bare 504. 2.5 s is several times the origin's warm
   latency (0.06-0.09 s measured, about 1.3 s under forty concurrent cold reads) and well inside the four
   seconds a version answer is allowed below. */
var DOC_FETCH_TIMEOUT_MS = 2500;

/* THE VERSION ANSWER HAS A CEILING OF ITS OWN. A route an updater calls must come back with something it
   can use, and "nothing" is not that. Four seconds is longer than any read on this path takes when the
   document is reachable and short enough that an app retries rather than giving up. */
var VERSION_ANSWER_BUDGET_MS = 4000;

var DOC_KEY = "https://dl.edge-cache/" + CACHE_VERSION + "/document/versions.json";
var DOC_META_KEY = "https://dl.edge-cache/" + CACHE_VERSION + "/document/versions.meta.json";

/* What this location last confirmed with the origin: when, and the etag that says whether the bytes it
   holds are still the bytes being served. Kept beside the document rather than in it, so a revalidation
   costs one small read and no body. */
function readDocMeta() {
  var c = edgeCache();
  if (!c) return Promise.resolve(null);
  return c.match(DOC_META_KEY).then(function (hit) { return hit ? hit.json() : null; }).catch(function () { return null; });
}
function writeDocMeta(cache, meta) {
  if (!cache) return Promise.resolve();
  return cache.put(DOC_META_KEY, new Response(JSON.stringify(meta), {
    headers: { "content-type": "application/json", "cache-control": "public, max-age=604800" }
  })).catch(function () {});
}
function readHeldDocument(key) {
  var c = edgeCache();
  if (!c) return Promise.resolve(null);
  return c.match(key).then(function (hit) { return hit ? hit.json().catch(function () { return null; }) : null; }).catch(function () { return null; });
}
/* Counted so the saving is a number from the account's own table rather than an argument: how many reads
   went to the origin, how many were answered with 304, and how many failed. */
function countDocumentRead(env, kind) {
  try {
    var a = env && env.DL_ANALYTICS;
    if (a && typeof a.writeDataPoint === "function") a.writeDataPoint({ indexes: ["/document"], blobs: ["/document", String(kind)] });
  } catch (e) {}
}
/* HOW LONG A HELD COPY MAY ANSWER WITHOUT BEING RE-READ, AND IT IS THE STRICTER OF THE TWO BOUNDS.
   Until 2026-12-25 this was Math.max(DOC_MAX_AGE_MS, doorMaxAgeSeconds) - the LOOSEST applicable bound won -
   so a document that declared it could be silent for ninety minutes licensed this worker to serve a copy for
   ninety minutes. Measured that day: the origin served a document generated 10:26:31Z naming
   lucid-android-v1.10.161 while /version/lucid/android answered 1.10.157 from a copy generated 09:53:34Z, and
   the answer carried stale:false, which was true by that contract and false about the world. A freshness bound
   is the tightest thing that applies, never the most generous: the door's own 90 seconds and the document's
   own promise are both promises, and a copy that satisfies only the weaker one is a copy nobody should serve.
   The six-hour ceiling stays, and it is a different question: how long a copy may be KEPT before it is
   evicted. Keeping is not answering. */
function documentDoorBound(doc) {
  var stated = Number(doc && doc.doorMaxAgeSeconds);
  if (isFinite(stated) && stated > 0) return Math.min(DOC_MAX_AGE_MS, stated * 1000);
  return DOC_MAX_AGE_MS;
}

/* The ceiling on how long a copy may be KEPT when the origin cannot be read: six hours, or the document's own
   statement if that is shorter. Used for eviction only - never to decide whether a copy may answer. */
function documentKeepCeiling(doc) {
  var stated = Number(doc && doc.doorMaxAgeSeconds);
  if (isFinite(stated) && stated > 0) return Math.min(6 * 60 * 60 * 1000, stated * 1000);
  return 6 * 60 * 60 * 1000;
}

/* AND THE REVALIDATION IS THE TIGHTER OF THE BOUND AND FIVE MINUTES. Even a document that declares a very
   short silence gets no more than five minutes here, because the cost of being wrong is an app telling a
   person they are up to date on a build they are not. The read is conditional, coalesced to one in flight per
   isolate, and bounded by DOC_FETCH_TIMEOUT_MS - the 504s recorded in this file came from GitHub reads on the
   request path, not from reading this document. */
var DOC_REVALIDATE_MS = 5 * 60 * 1000;
function documentRevalidateBound(doc) {
  return Math.min(documentDoorBound(doc), DOC_REVALIDATE_MS);
}
/* The one place this file talks to the document's origin. Conditional, bounded, and it reports why it
   failed instead of returning null: a document outage and a gap in the document are different answers. */
/* ONE ORIGIN READ AT A TIME PER ISOLATE.

   A cold location with traffic arriving in a burst has nothing to coalesce on: every request that finds no
   copy starts its own fetch of the same 152 KB document from the same origin, and they all wait on it. On
   2026-12-24 the walk put hundreds of distinct /version paths through single locations inside a minute, and
   a stampede is what that looks like from the origin's side even after the cache-bypass was fixed.

   So one in-flight read is shared by every concurrent request in this isolate, and the next request after it
   settles starts a new one. The gate is deliberately on the fetch and not on the cache read: requests that
   already hold a confirmed copy never reach here at all. */
var DOC_INFLIGHT = null;
function fetchDocument(env, key, cache, meta, held) {
  if (DOC_INFLIGHT) return DOC_INFLIGHT;
  var run = fetchDocumentOnce(env, key, cache, meta, held);
  DOC_INFLIGHT = run.then(
    function (r) { DOC_INFLIGHT = null; return r; },
    function (e) { DOC_INFLIGHT = null; throw e; }
  );
  return DOC_INFLIGHT;
}
function fetchDocumentOnce(env, key, cache, meta, held) {
  var headers = { "user-agent": "datum-dl-router" };
  if (meta && meta.etag) headers["if-none-match"] = meta.etag;
  return fetch(DOC_ORIGIN + "/versions.json", { headers: headers, signal: AbortSignal.timeout(DOC_FETCH_TIMEOUT_MS) }).then(function (r) {
    if (r.status === 304) {
      /* A 304 against a copy this location no longer holds would leave nothing to answer with, so the
         etag is dropped and the document asked for again in full. */
      if (!held) return fetchDocumentOnce(env, key, cache, {}, null);
      countDocumentRead(env, "not_modified");
      return writeDocMeta(cache, { fetched_at: Date.now(), etag: (meta && meta.etag) || null, door_bound_ms: documentDoorBound(held) }).then(function () {
        return { ok: true, doc: held, revalidated: true, confirmed_ms_ago: 0 };
      });
    }
    if (!r.ok) return { ok: false, error: "the download document answered " + r.status + " from " + DOC_ORIGIN, status: r.status };
    var next = r.headers.get("etag");
    countDocumentRead(env, "body");
    return r.json().then(function (doc) {
      var bound = documentDoorBound(doc);
      var body = new Response(JSON.stringify(doc), { headers: { "content-type": "application/json", "cache-control": "public, max-age=" + Math.max(1, Math.round(bound / 1000)) } });
      return Promise.all([
        cache ? cache.put(key, body).catch(function () {}) : null,
        writeDocMeta(cache, { fetched_at: Date.now(), etag: next || null, door_bound_ms: bound })
      ]).then(function () { return { ok: true, doc: doc, revalidated: false, confirmed_ms_ago: 0 }; });
    });
  }).catch(function (e) {
    countDocumentRead(env, "failed");
    return { ok: false, error: "the download document did not answer within " + DOC_FETCH_TIMEOUT_MS + "ms (" + String((e && e.message) || e) + ")" };
  });
}

/* The generated download document. The router answers a version question from this document instead of
   enumerating releases and tags on every request: that walk grew with the release feed until one read of
   /version/cortex/mac spent the invocation's whole subrequest budget and answered lookup_failed with
   Cloudflare's "Too many subrequests by single Worker invocation" (2026-12-12, 12:41:55Z, against a feed
   past a thousand releases). The same releases were also being resolved twice - once when the feed was
   generated, once per request - and two readers of one fact can disagree. One document, one answer, one
   subrequest. */
var DOC_ORIGIN = "https://datum-dl.pages.dev";

/* The read reports why it failed, and that is not tidiness. Until 2026-12-12 this returned null for a
   failed fetch and for a document that simply does not carry the product, so a document outage was
   indistinguishable from a gap in the document: the route fell through to the walk, the walk was
   rate-limited, and the last-good answered an update check with an older row. A caller cannot reason
   about a null that means two things. */
function documentRows(env, refresh) {
  var key = DOC_KEY;
  var cache = edgeCache();
  /* A CACHED COPY CAN BE SUPERSEDED WHILE ITS OWN staleAfter IS STILL IN THE FUTURE. staleAfter is the
     generator saying how long it may be silent, not how old this copy is, so a copy taken before a
     generation and never replaced answers with a version the document has already moved past - and the
     stale guard never fires, because by the document's own reckoning it is fresh.
     Measured 2026-12-20: /version/lucid/android answered 1.10.85 for over ten minutes after
     versions.json carried 1.10.86, while ?refresh=1 on the same route answered 1.10.86 at once.
     So the copy's age is read from the document's own `generated` stamp, and a copy older than the bound
     is replaced from the origin by the request that noticed. If the origin cannot be read at that moment
     the copy still answers, because a document the generator says is current beats no answer at all.
     AN ABSENT OR UNREADABLE STAMP IS STALE, NOT FRESH: a copy whose stamp cannot be parsed is replaced on
     the next request rather than trusted for as long as it stays cached.
     WHAT CHANGED 2026-12-24: "replaced by the request that noticed" was every request that noticed, and
     because the stamp is past the bound for most of every hour that was every request. The copy is now
     replaced at most once per doorBound per location, which is the window the generator itself states.
     Between replacements the held copy answers and says how long ago it was confirmed. */
  return Promise.all([readHeldDocument(key), readDocMeta()]).then(function (pair) {
    var held = pair[0];
    var meta = pair[1] || {};
    var gen = Date.parse(String((held && held.generated) || ""));
    var doorBound = documentRevalidateBound(held);
    var confirmed = Number(meta.fetched_at) || 0;
    var confirmedAgo = confirmed > 0 ? Date.now() - confirmed : Infinity;
    var stale = !isFinite(gen) || (Date.now() - gen) > doorBound;
    if (held && !refresh && confirmedAgo < doorBound) {
      return { ok: true, doc: held, confirmed_ms_ago: confirmedAgo, revalidated: false };
    }
    return fetchDocument(env, key, cache, meta, held).then(function (out) {
      if (out.ok) return out;
      if (held) {
        /* The origin could not be read and a copy is held. It answers, and says it is stale and why. */
        return { ok: true, doc: held, refresh_error: out.error, stale: true, confirmed_ms_ago: isFinite(confirmedAgo) ? confirmedAgo : null };
      }
      return out;
    });
  }).catch(function (e) {
    return { ok: false, error: String((e && e.message) || e), origin: DOC_ORIGIN };
  });
}

/* ONE FUNCTION DECIDES WHETHER THE DOCUMENT IS STALE. Every route that answers from the document asks it,
   and no route parses staleAfter for itself.

   Why this exists: until 2026-12-24 the question was asked twice, in two shapes. /version/<product> parsed
   staleAfter and refused with 503 document_stale when the document was past it; /version/<product>/<os>
   parsed nothing and answered the row as though the document were fresh. Measured on the served bundle
   that night: describeFromReleases mentioned staleAfter zero times and document_stale zero times, while
   handle() and compatibilitySelection() each carried their own copy of the check. Two places deciding one
   question is the defect, not either answer on its own - the same document was fresh to one route and
   expired to the other, and which one an app hit depended on the path it happened to call.

   documentRows() also has a `stale`, and it answers a DIFFERENT question: whether the copy this worker
   holds is older than the door bound and should be replaced from the origin. That is this worker's own
   cache hygiene. This one is the document's contract with its consumers - the generator saying how long it
   may be silent - and only the generator's staleAfter can answer it. Keep them apart.

   AN ABSENT OR UNPARSEABLE staleAfter IS NEITHER FRESH NOR STALE: staleAfter and stale both answer null,
   and the answer says it does not know. Absence is not freshness - false is a claim the document never
   made - and it is not staleness either, because the publish path has already dropped a field we rely on
   (doorMaxAgeSeconds is still missing from the document generated 2026-12-24T16:15:43Z) and "no deadline
   means stale" would turn that same defect into a 503 document_stale for every product and every updater
   at once. null is falsy, so a reader that asks `if (stale)` behaves exactly as it did when this answered
   false and nothing goes down; a reader that wants to tell unknown from fresh can. This is the rule
   applied all night to a missing gate_exit and a missing pack key: a missing value is missing, not
   passing. main's ruling, 2026-12-24 19:08. */
function documentStaleness(doc) {
  var generated = doc && doc.generated ? String(doc.generated) : null;
  var staleAfter = doc && doc.staleAfter ? String(doc.staleAfter) : null;
  /* THE BOUND IS PREFERRED AS A NUMBER AND FALLS BACK TO THE INSTANT. The generator writes max_age_seconds
     beside staleAfter from one constant, so the two agree; a document written before that field existed
     carries only staleAfter and must stay readable, which is why this is a preference and not a requirement.
     Why a number at all: an instant asks every reader to subtract, and on 2026-12-31 the reader that did not
     bother treated a three-hour-old document as current. A reader that is handed the bound cannot fail to do
     arithmetic it was never asked to do. main's ruling, 2027-01-02. */
  var maxAge = doc && Number.isFinite(Number(doc.max_age_seconds)) ? Number(doc.max_age_seconds) : null;
  var genAtMs = generated ? Date.parse(generated) : NaN;
  var at = maxAge !== null && Number.isFinite(genAtMs)
    ? genAtMs + maxAge * 1000
    : (staleAfter ? Date.parse(staleAfter) : NaN);
  /* THE DOCUMENT'S OWN AGE, IN SECONDS, BESIDE ITS ROWS. A reader was being asked to work this out by
     subtracting `generated` from its own clock, and on 2026-12-31 a reader that did not bother - or that
     trusted staleAfter, which sat a day out - treated a three-hour-old document as current. Age stated
     here cannot be got wrong by arithmetic nobody did: it is computed once, at the moment the row is
     answered, from the same `generated` the row already carries. A document with no readable generated
     stamp answers null, like stale: a missing value is missing, not zero.
     It is deliberately not a verdict. `stale` is the deadline question and stays separate; this is the
     measurement, and a row can be young and behind (the release list moved) or old and complete. */
  var genAt = genAtMs;
  return {
    generated: generated,
    staleAfter: staleAfter,
    maxAgeSeconds: maxAge,
    ageSeconds: Number.isFinite(genAt) ? Math.max(0, Math.floor((Date.now() - genAt) / 1000)) : null,
    stale: Number.isFinite(at) ? Date.now() > at : null
  };
}

/* The row this document states for one product and platform, in the shape this worker already answers.
   The link is rebuilt from the tag and the file rather than taken from the document: the document's url
   is the door's own address, and this route has always handed clients GitHub's release path so a download
   does not stream through our Worker. The facts come from the document; the address stays the same. */
/* The newest tag this family has, from one matching-refs read per prefix. This is the cheap second
   opinion that keeps the document honest: on 2026-12-12 versions.json said ORION's Windows build was
   0.5.3 while orion-desktop-v0.5.4 was published, and a route that trusted the document alone would have
   told every ORION install it was up to date. One call, no pagination - the walk it replaces reads every
   feed page and every candidate tag. */
/* Is the tag's version strictly newer than the other's? A rebuild suffix is not a version difference:
   cortex-desktop-v5.87.1-r35 and cortex-desktop-v5.87.1 are the same 5.87.1, and the rebuild carries no
   mac asset, so treating "the family's newest tag" as the truth for every platform sent every CORTEX mac
   read down the walk on 2026-12-12 - which then answered last-good while GitHub was rate-limiting. Only a
   strictly greater version means the document is behind. */
function versionIsNewer(a, b, pre) {
  var x = semverParts(a, pre), y = semverParts(b, pre);
  if (!x || !y) return false;
  var n = Math.max(x.length, y.length);
  for (var i = 0; i < n; i++) {
    var p = x[i] || 0, q = y[i] || 0;
    if (p !== q) return p > q;
  }
  return false;
}

/* The newest tag across EVERY family the route accepts, not the first family that happens to have tags.
   A route accepts two families when a product moved from a per-platform tag to the shared desktop one:
   `prefixesFor` returns both, newest release first. This used to stop at the first family with any tags
   ("if (best) return best"), which for a product that ever shipped a -mac- family is the RETIRED one -
   so the "is the document behind" test compared the document's desk tag against the retired family's
   newest tag, could not parse one with the other's prefix, and answered "not behind" for good.

   Measured 2026-12-12: lucid has 34 lucid-mac-v tags, newest lucid-mac-v1.9.97, while its dmgs publish
   on lucid-desktop-v. /version/lucid/mac therefore answered source "document" and served the 1.10.21
   row from a document generated at 13:39:53Z, while linux, windows and android on the same document
   answered "document_behind" and walked to 1.10.22. The platform with a retired family is the one that
   silently serves a stale build, and every product that ever shipped one inherits that.

   Two tags from different families cannot be compared with one prefix, so each is parsed with the
   prefix it actually carries. A tag that does not parse loses to one that does. */
function newestTagFor(env, repo, prefixes, refresh) {
  /* Held for the same minute the edge holds the answer, because this is the expensive part of a version
     check: it reads the release list. Measured 2026-12-16 22:37: two reads of /version/prism/android
     took about eight seconds each and the edge cached neither, so every phone checking for an update was
     paying a GitHub read. A cached miss is one request a minute per family rather than one per caller. */
  var newestKey = "https://dl.edge-cache/" + CACHE_VERSION + "/newest/" + repo + "/" + (prefixes || []).join(",");
  return cachedJson(newestKey, refresh, function () { return computeNewestTag(env, repo, prefixes, refresh); })
    .then(function (t) { return t || null; });
}

function computeNewestTag(env, repo, prefixes, refresh) {
  /* By PUBLICATION TIME, from the release list, which is already ordered by it.
     This used to sort tag names with cmpTagsDesc, which parses a version out of the name. That is right
     for a tag that carries one (eon-desktop-v1.2.3) and wrong for a tag that carries a commit-derived
     build id: PRISM's web tags are prism-web-v1a50dd0 tonight and prism-web-v4961798 from 2026-12-10,
     and the sort read "1a50dd0" as 1, so it named the ten-day-old release as the newest. Every /version
     answer for PRISM web then said document_behind against a tag older than the one it was serving - a
     flag that can never clear, about a release that is not newer at all.
     A tag name is not an ordering. The release list is (CREATED_AT DESC, one cached read that the walk
     already makes), so the newest tag is the first release on it whose tag belongs to the family.
     A list that cannot be read returns null rather than a guess: the caller then answers from the
     document, which is the row the feed serves, and does not claim anything is behind. */
  return releases(env, repo, refresh, 1).then(function (list) {
    /* Sorted here rather than trusting the order the list arrives in. The API asks for CREATED_AT
       descending and the stub in tests/dl-route-families.mjs answers in fixture order, which is not
       newest-first - so a "first match" would have been right in production and wrong in the gate, and a
       gate that is wrong about the thing it checks is worse than no gate. Publication time is the order
       this function is defined by, so it is the order it applies. */
    /* releases() hands back a normalised list - {tag, v, url, assets, digests, at} - not the raw GitHub
       shape. Reading tag_name here found nothing on any entry and the function answered null, which is
       "nothing is behind" for every row: the tests caught it, and the first version of this fix was
       reading fields the list does not carry. Both shapes are accepted so a caller holding raw releases
       cannot break it. */
    var tagOf = function (r) { return String((r && (r.tag || r.tag_name || r.tagName)) || ""); };
    var when = function (r) {
      var raw = r && r.at;
      var t = typeof raw === "number" && isFinite(raw) ? raw : Date.parse(String((r && (r.published_at || r.created_at)) || ""));
      return isFinite(t) ? t : 0;
    };
    var sorted = (list || []).slice().sort(function (a, b) { return when(b) - when(a); });
    var found = null;
    sorted.some(function (r) {
      var tag = tagOf(r);
      if (!tag) return false;
      if ((prefixes || []).some(function (pre) { return familyMatch(tag, pre); })) { found = tag; return true; }
      return false;
    });
    return found;
  }).catch(function () { return null; });
}

/* Is the row the document carries behind the newest tag this route has? Both tags are parsed with the
   prefix each one carries, because a document row can come from the retired family while the newest tag
   comes from the live one, and comparing that pair with one prefix made both unparsable and the answer
   "not behind" - the same fault as newestTagFor's, from the other side. Named so the test can call the
   thing that runs, not a copy of it. */
function documentIsBehind(newest, rowTag, prefixes) {
  if (!newest || !rowTag || newest === rowTag) return false;
  var newPre = prefixes.filter(function (x) { return familyMatch(newest, x); })[0] || prefixes[0];
  var rowPre = prefixes.filter(function (x) { return familyMatch(rowTag, x); })[0] || newPre;
  return newerAcross(newest, newPre, rowTag, rowPre);
}

/* Is tag a newer than tag b, when each carries its own family prefix? versionIsNewer takes one prefix
   for both, which is right inside a family and wrong across two. A tag that does not parse under its own
   prefix is not evidence of anything, so it never wins; if only one side parses, that side is the answer. */
function newerAcross(a, aPre, b, bPre) {
  var x = semverParts(a, aPre), y = semverParts(b, bPre);
  if (!x) return false;
  if (!y) return true;
  var n = Math.max(x.length, y.length);
  for (var i = 0; i < n; i++) {
    var p = x[i] || 0, q = y[i] || 0;
    if (p !== q) return p > q;
  }
  return false;
}

/* The row the document states for one platform, exactly as written, before this worker's own rules are
   applied. Kept apart from rowFromDocument so a refusal can quote the state the document gave rather
   than only saying that nothing was handed out. */
function rawRowFromDocument(doc, key, os) {
  var p = doc && doc.products && doc.products[key];
  return (p && p.platforms && p.platforms[os]) || null;
}

/* The state the document records for a cell it deliberately does not offer. Every product the generator
   serves has one of these for every platform it has no build for - a withheld row, a prerelease-only
   family, a platform the product left - so a route with no build row is not the same thing as a product
   that is gone. The refusal quotes what the document says instead of inventing a reason. */
function unavailableFromDocument(doc, key, os) {
  var p = doc && doc.products && doc.products[key];
  if (!p) return null;
  if (p.unavailable && p.unavailable[os]) return p.unavailable[os];
  var empty = !p.platforms || !Object.keys(p.platforms).length;
  if (p.no_builds && empty) {
    return { state: "withheld", status: "not_available", code: "no_builds", reason: p.no_builds.reason };
  }
  return null;
}

function rowFromDocument(doc, key, os, repo) {
  var row = rawRowFromDocument(doc, key, os);
  if (!row) return null;
  /* A row the generator marked as anything but a build is a platform it is deliberately not offering -
     a held macOS build, a route it withdrew - and this worker has its own rules for those. Those answers
     come from the walk, which applies them; the document is only trusted for a build it states. */
  /* A RETIRED ROW ANSWERS THE VERSION LAYER, AND ONLY THE VERSION LAYER. Read the paragraph above the
     RETIRED_REDIRECTS table: the download layer follows a retirement, the version layer does not, because
     /version answers an INSTALLED CLIENT about itself and the shipped 2.7.14 parses that answer and compares
     it to what it has - a shape it does not understand reads as a failed update prompt on a student's phone
     rather than as "nothing to do". main's decision, 2026-12-23 07:30, after this route answered 404 to six
     alhayat shapes once the feed's row stopped owning a file: the row now carries the retired family's own
     last file name and digest in version_file and version_sha256, named for this conversation and never a
     download, and the answer below is built from those. The tempting half of the story is "the row says
     retired, so answer retired"; both halves are here now. */
  if (row.state && row.state !== "build") {
    /* AND IT MUST NOT ASK THE ROW FOR A FILE IT NO LONGER OWNS. The condition here was
       `row.version_file && row.tag`, and the generator stopped writing version_file for a row with no file
       of its own - so from 2026-12-23 this route fell through and answered an installed client with a
       retired flag and no version at all: measured on /version/alhayat/linux-deb, which answered
       {state: retired, successor: ...} with no version and no tag while the feed's row stated 2.6.25, and
       route-watch then reported the pair as disagreeing for 3380 seconds - a red that could not clear,
       because nothing the route could answer would ever match. What the answer needs is the row's own
       version and tag; the file and its digest are carried only when the row still has them, which is the
       same rule the feed gate now uses. */
    if (row.state === "retired" && row.tag) {
      /* ONE SCHEMA, BUILT BY ONE RULE. main's decision, 2026-12-26 21:20: this branch answered
         retired/retired_of/a successor OBJECT while the pages host answered state/available/a successor
         PATH, so one route carried two shapes and no reader could hold both. The generator now writes this
         same union into the document (tools/release/route-answer.mjs); when the document carries it, this
         returns the document's own values, and when the document predates it, the rebuild is the identical
         shape. What this route adds is only what a request knows and a file cannot: source.
         AND NO FILE, NO URL, NO DIGEST: main's decision, 2026-12-23 15:30 - the row keeps version_file for
         the door's 302, but the answer about a retired product names only itself. */
      return {
        product: key,
        os: os,
        state: "retired",
        retired: true,
        available: false,
        retired_of: row.retired_of,
        successor: (row.successor && typeof row.successor === "object") ? row.successor : successorObject(row.retired_of, os),
        retired_message: row.retired_message || retiredMessage(row.retired_of),
        version: row.version,
        tag: row.tag,
        published: row.published,
        source: "document"
      };
    }
    return null;
  }
  if (!row.tag || !row.file) return null;
  var url = githubAssetUrl(repo, row.tag, row.file);
  if (!url) return null;
  return {
    product: key,
    os: os,
    version: row.version,
    tag: row.tag,
    file: row.file,
    url: url,
    size: row.size,
    sha256: row.sha256,
    published: row.published,
    /* The build id, when the document carries one. A web row's build is a commit-derived id that the tag
       and the zip's name carry and that the product's version does not: PRISM's web row is version 1.0.134,
       build v1a50dd0. The document file has carried .build since the generator started writing web rows,
       and this function rebuilt the answer field by field and dropped it - so the only way a consumer
       could learn the build was to parse the tag, which is what PRISM's ship ended up doing. Emitted when
       present and absent when not, so a document that does not carry it reads exactly as it did before. */
    ...(row.build === undefined || row.build === null ? {} : { build: row.build }),
    source: "document"
  };
}

/* What /latest answers, decided from the generated document and from nothing else.

   Returns {status: 200, row} when the document states a build for this route, and otherwise a refusal
   whose body says which of the three cases it is: the document could not be read, the document states
   the row as something other than a build, or the document has no row for the route at all. There is
   deliberately no fourth branch: no releases walk and no last-complete-answer replay, because both of
   those put a live GitHub call in the path of a download link and let an exhausted token hand a person
   an older build with a 302 that reads like success. The generation verifies and writes the row; this
   route reads it. */
function latestFromDocument(docRead, key, os, repo) {
  if (!docRead || !docRead.ok) {
    return {
      status: 503,
      body: {
        error: "document_unreadable",
        product: key,
        os: os,
        message: "The download document could not be read (" + ((docRead && docRead.error) || "no answer") + "), so /latest has no row to hand out. This route reads the row the generation wrote and makes no GitHub call of its own, so there is no older build to offer in its place."
      }
    };
  }
  var row = rowFromDocument(docRead.doc, key, os, repo);
  if (row) return { status: 200, row: row };
  var raw = rawRowFromDocument(docRead.doc, key, os);
  if (raw && raw.state && raw.state !== "build") {
    return {
      status: 404,
      body: {
        error: "row_withheld",
        product: key,
        os: os,
        state: raw.state,
        message: "The download document states " + key + "/" + os + " as '" + raw.state + "', not a build, so /latest has no file to hand out. The generation withheld the row on purpose and an older build is not offered in its place."
      }
    };
  }
  var un = unavailableFromDocument(docRead.doc, key, os);
  if (un) {
    return {
      status: 404,
      body: {
        error: un.status || "not_available",
        product: key,
        os: os,
        state: un.state,
        code: un.code,
        kind: un.kind,
        message: un.reason || ("The download document records " + key + "/" + os + " as not offered.")
      }
    };
  }
  return {
    status: 404,
    body: {
      error: "no_document_row",
      product: key,
      os: os,
      message: "The download document carries no build row for " + key + "/" + os + ", so /latest has no file to hand out. The row is written by the next generation; this route does not go looking at GitHub at request time and does not offer an older build in its place."
    }
  };
}

// Per product: which release tag prefixes carry each platform, and which repo they live in.
var PRODUCTS = {
  forge: { desk: ["forge-desktop-v"], mac: ["forge-mac-v"], android: ["forge-android-v", "forge-v"], web: ["forge-web-v"] },
  // EON's desktop tag carries the macOS image as well as the Linux and Windows ones, and no eon-mac-v
  // family was ever published, so without it the mac route answers "no build published" while a dmg sits
  // on the release.
  eon: { desk: ["eon-desktop-v"], mac: ["eon-mac-v", "eon-desktop-v"], android: ["eon-android-v"], web: ["eon-web-v"] },
  // LUCID also publishes a desktop tag scoped to one platform: lucid-desktop-linux-v1.10.48 carries the
  // AppImage and the .deb and no Windows or mac image. It is a third key rather than an entry in desk,
  // because the standing goal is a Linux build for every product, so a linux-only family will exist per
  // product rather than once here - and putting it in desk would teach the shared list a tag that answers
  // nothing for windows or mac.
  // The windows and mac legs publish their own scoped tags too - lucid-desktop-win-v1.10.49 and
  // lucid-desktop-mac-v1.10.44 - and neither family was claimed here, so the download lane stopped dead
  // each time one appeared: an unclaimed tag shape does not just fail to route itself, it takes the page
  // down for every product. The linux family was added the same way an hour earlier.
  lucid: { desk: ["lucid-desktop-v"], linux: ["lucid-desktop-linux-v"], win: ["lucid-desktop-win-v"], mac: ["lucid-mac-v", "lucid-desktop-mac-v"], android: ["lucid-android-v"], web: ["lucid-web-v"] },
  // Sentrix is IDENT now, and its Android tags are ident-android-v*. The sentrix-android-v* family
  // stays in the list so an install from before the rename is never orphaned; the newest of the two
  // families wins, so the route follows the rename without a second product.
  // The store build lives under ident-android-store-v* and is deliberately NOT listed: its in-app
  // updater is compiled off (AppGallery review guidelines 3.9), so offering it to an install as an
  // update would hand out a download that can never install.
  ident: { desk: ["ident-v", "sentrix-v"], mac: ["ident-mac-v", "sentrix-mac-v", "ident-v", "sentrix-v"], android: ["ident-android-v", "sentrix-android-v"], web: ["ident-web-v", "sentrix-web-v"] },
  prism: { desk: ["prism-v", "prism-desktop-v"], mac: ["prism-mac-v"], android: ["prism-android-v"], web: ["prism-web-v"] },
  // CORTEX's dmg publishes onto the same cortex-desktop-v<version> tag as the Linux and Windows
  // packages, so the desk prefix answers the mac route too. It read null until the mac job could
  // publish at all, which meant a dmg on a release would still have answered "no build published".
  cortex: { desk: ["cortex-desktop-v", "omniverse-v"], mac: ["cortex-desktop-v", "omniverse-v"], android: ["cortex-android-v"], web: null },
  /* REDLINE is moving off a bare "v" prefix, and the bare "v" stays until it can be removed safely. A
     prefix of one letter claims every tag in the repository that starts with v - the first tag anyone cuts
     for another purpose would be read as a REDLINE release. The new prefixes name the kind, so a tag says
     what it is. Both are listed while the old tags live: every release in aethongroup/redline-downloads is
     tagged v0.8.38 through v0.8.44, and dropping "v" before the last of them is superseded would take them
     out of the router - a download that works today would stop resolving.
     END CONDITION, written here so it is not a thing to remember: remove "v" from all three lists only once
     no bare-v tag is the newest in its family, i.e. once a release under redline-<kind>-v is published and
     nothing older is being served. Whoever ships REDLINE's next release owns that removal. */
  redline: { repo: "aethongroup/redline-downloads", desk: ["redline-desktop-v", "v"], mac: ["redline-mac-v", "v"], android: ["redline-android-v", "v"], web: null },
  // MAJLIS publishes from its own repository under a bare v-prefix (v1.1.0), which is why it needs the repo entry
  // the way redline does: a tag family claimed here without the repository would resolve against aethon-desktop,
  // where no such tag exists, and every MAJLIS route would answer "no build published" while the package sat on
  // a release. It is claimed here on 2026-12-21 because its deb is a package nothing could check while the router
  // did not know it - a row the feed cannot carry is a package the sandbox sweep cannot see.
  majlis: {
    // desktop from its own repository under a bare v-prefix; the Android APK from the repository that cuts it
    repo: { default: "aethongroup/majlis-desktop", android: "aethongroup/aethon-desktop" },
    desk: ["v"],
    // TWO PREFIXES BECAUSE THE ANDROID LANE RENAMED ITS TAGS AND A PUBLISHED TAG IS NEVER MOVED. The first APK
    // shipped under majlis-android-v1.1.0; the release workflow cuts majlis-rooms-v<version> now, and
    // majlis-rooms-v1.2.0 and -v1.2.1 carry the APK under that name. With only the old prefix the family resolved
    // nothing newer than 1.1.0, and the downloads page showed majlis Android as a family with no Android row while
    // a published APK sat on a release. Both prefixes stay: an old tag is still the right answer for an old route.
    android: ["majlis-android-v", "majlis-rooms-v"]
  },
  // Declared 2027-01-01: almahdy-desk-v1.0.48 was published with a Windows exe, a Linux AppImage and a deb, and this
  // table said the product had no desktop family, so the generator refused the whole feed on one unrouted release
  // (run 53122209704) and then again on the router deploy (53124740888). The family is the tag the lane publishes.
  almahdy: { desk: ["almahdy-desk-v"], mac: null, android: ["almahdy-android-v"], web: null },
  // STASH is Android only, and its 1.0.0 and 1.0.1 assets were deleted from their tags while 1.0.2
  // stayed. Two links in the user's chat point at the deleted ones, so the family gets a route and
  // the replacement we hand out is a route of ours rather than a raw github.com path.
  stash: { desk: null, mac: null, android: ["stash-android-v"], web: null },
  // Nur's Android route existed before its first release so that the moment nur-android-v1.0.0
  // published it answered instead of a 404. Its desktop package publishes as nur-desktop-v* from the
  // shared desktop workflow, which puts Linux, Windows and macOS assets on one tag, so the same
  // prefix answers both the desk and the mac route rather than a second family nobody has.
  nur: { desk: ["nur-desktop-v"], mac: ["nur-desktop-v"], android: ["nur-android-v"], web: null },
  // MAKTAB LIBRARY publishes one desktop tag carrying the Windows installer, the AppImage and the .deb, no mac
  // and no web package. It went missing from the feed rather than lagging in it: the release
  // maktab-library-desktop-v1.0.1 was published on 2026-12-27, no family here claimed its tag, so the
  // generation refused with "1 release(s) carry a desktop package that no product family in the download
  // router claims" and the downloads feed froze at its 15:37 generation for every product. A product missing
  // from the table is not a product with nothing to download; it is a route that cannot exist.
  //
  // ANDROID IS CLAIMED AS OF 2026-12-28, because a package exists: maktab-android-v1.0.1 published at
  // 11:33:28Z with app-release.apk, four minutes after the 11:29:43Z generation. With android: null the
  // generation wrote no android row for the product at all and /dl/maktab-library/android answered 404 -
  // the same shape as the desktop tag above, and the same reason: the tag family was unclaimed, not late.
  "maktab-library": { desk: ["maktab-library-desktop-v"], mac: null, android: ["maktab-android-v"], web: null },
  // ORBIT is the system's own shell - the thing a device boots into - and not a program a person installs from a
  // browser. Its browser surface at orion-2t5.pages.dev is a preview of the interface, and there is no separate web
  // package to download. This entry exists so the absence is a declaration rather than an omission: without it,
  // assert-required-rows.mjs could only say "orbit is not in the router's product table at all", which is a
  // sentence about this file and not about the product. /dl/orbit/<os> keeps answering through the orbit->orion
  // alias above; this entry declares no families of its own.
  orbit: { web: null },
  // Al-Hayat is the classroom app at alhayat-789.pages.dev. Its desktop package publishes Linux,
  // Windows and macOS assets on one tag from the shared desktop workflow, so the same prefix
  // answers the desk and the mac route; its Android build publishes separately because the APK is
  // built by its own gradle project rather than by the desktop workflow.
  alhayat: { desk: ["alhayat-desktop-v"], mac: ["alhayat-desktop-v"], android: ["alhayat-android-v"], web: null },
  // The hub publishes Linux, Windows and macOS packages on one tag from the shared desktop workflow, so one
  // prefix answers the desk and the mac route. It is claimed here because a release that exists and cannot be
  // routed is the worse problem: on 2026-12-16 hub-v1.0.0 carried datum-hub_1.0.0_amd64.deb,
  // DATUM-1.0.0-Setup.exe and DATUM-1.0.0.AppImage, no family claimed the tag, and the feed quarantined the
  // row as unrouted so /dl and /latest could not serve a package that was really published.
  // Whether the hub appears on the site is the user's decision and is not made by adding it here:
  // derive-downloads carries it as unlisted until he says otherwise.
  // The Android package rides the same tag: hub-v1.1.0 publishes DATUM-1.1.0.apk beside the desktop
  // assets, and hub-v1.0.0 does the same with DATUM-1.0.0.apk (read from the release list 2026-12-17).
  // A family that carries an .apk and is not named here answers "no build published" for android while
  // the file sits on the release, so the desktop family answers the android route too.
  hub: { desk: ["hub-v"], mac: ["hub-v"], android: ["hub-v"], web: null },
  // DATUM TV publishes one Android package per cut on its own tag family; it has no desktop or web payload
  // yet, so those stay null rather than naming a prefix that would match nothing.
  "datum-tv": { desk: null, mac: null, android: ["datum-tv-android-v"], web: null },
  // Al-Hayat Room is the live room at alhayat-room.aethongroup.workers.dev, a different app from alhayat above:
  // that one is the classroom page at alhayat-789.pages.dev and keeps its own routes, so an install from
  // before today is never orphaned. The desktop package publishes Linux, Windows and macOS on one tag from the
  // shared desktop workflow, so the same prefix answers the desk and the mac route; the APK is a Trusted Web
  // Activity and publishes separately on its own family.
  "alhayat-room": { desk: ["alhayat-room-desktop-v"], mac: ["alhayat-room-desktop-v"], android: ["alhayat-room-android-v"], web: null },
  // ORION builds an Android system and an ISO. It does not build a Windows app: the Simulator is
  // a separate program that runs ORION's installer on Windows, and it used to be listed here as
  // ORION's desktop family, so /version/orion/windows answered "0.3.4" with a file named
  // ORION-Simulator and a client asking "is there a newer ORION" could install a different product.
  // ORION's desktop package publishes from the shared desktop workflow, which puts the Linux, Windows
  // and macOS assets on one tag, so the same prefix answers both families.
  orion: { desk: ["orion-desktop-v"], mac: ["orion-desktop-v"], android: ["orion-android-v"], web: null },
  // Reachable and unadvertised, like cortex-full: the Simulator keeps a route of its own under its
  // own name, so it is never offered as ORION.
  "orion-sim": { desk: ["orion-sim-v"], mac: null, android: null, web: null, hidden: true },
  // CORTEX full is a published Android build that is not the default. It gets a route so the
  // file is reachable and its tag validates, and it is hidden so it never becomes a second
  // button on the download page: reachable and unadvertised.
  "cortex-full": { desk: null, mac: null, android: ["cortex-full-android-v"], web: null, hidden: true },
  // FERRY is the phone-to-phone transfer app, and it is not on the site: the owner's rule is that it
  // does not appear on the company site, so the route is hidden and reachable only by the app's own
  // update check. Two tag families because its first published release is ferry-v<content hash>
  // rather than ferry-android-v<semver>: FERRY versions are content hashes, not versions, and an
  // install in the wild asks with the family it was published under.
  // FERRY publishes an Android APK and a Linux AppImage on the same ferry-v<content hash> tag - read
  // from the tags themselves, not from a release list: ferry-v3ef9d64 and ferry-va456465 each carry
  // FERRY-<hash>-linux-x86_64.AppImage beside their APK. The desk route is therefore real, and the
  // table used to say it was not.
  // macOS IS PUBLISHED TOO, and this said it was not. Measured 2026-12-21 on ferry-v0.1.18, whose asset
  // list carries FERRY-0.1.18-arm64.dmg and FERRY-0.1.18-x64.dmg beside the APK, the AppImage and the
  // .exe: with mac: null, /dl/ferry/mac and /dl/ferry/mac-intel answered 404 while /version/ferry/mac
  // answered 200 from the feed - two surfaces disagreeing about whether a published, listed build is
  // downloadable. The rule is every product on every system, and a published file with no route
  // contradicts it, so mac is the same family as the desk tag.
  ferry: { desk: ["ferry-v"], mac: ["ferry-v"], android: ["ferry-android-v", "ferry-v"], web: null, hidden: true }
};


// SENTRIX tags belong to IDENT's historical family, not to a second updater feed. While old
// installs still ask with the old name, use the same currently published IDENT rows they can fetch.
// End earlier only with evidence no installed copy still asks; 30 June 2027 UTC is the long-stop.
const SENTRIX_COMPAT_UNTIL = Date.parse("2027-06-30T00:00:00Z");
const SENTRIX_COMPAT_ROUTE = /^\/(?:dl\/)?(?:version|sha256)\/sentrix(?=\/|$)|^\/(?:latest|dl)\/sentrix(?=\/|$)/;
const SENTRIX_COMPAT_REASON = "SENTRIX is the legacy updater name; this answer is from IDENT's compatibility feed";
// The Pages host must forward timed aliases without changing the product segment. A static redirect
// straight to IDENT's file or document hides provenance and survives the worker's cutoff.
// A PRODUCT THAT WAS RENAMED KEEPS ITS OLD NAME AS AN ALIAS, so a link already in someone's hands lands on
// the app that is shipping now rather than on the one it was sent for.
//   orbit -> orion. The product was renamed to ORBIT on 2026-12-17 and every /dl/orbit/* slug answered 404
//   while /dl/orion/* served 0.6.8, because the router never learned the new name. Both names now resolve to
//   the same releases; orion is the alias kept for the links already sent, not the other way round.
//   alhayat -> alhayat-room. He retired the old build himself, on 2026-12-19 at 01:15: "انت المفروض تعدل في
//   الجديدة بعد كدا" - after the update button had been fixed in old 2.7.14 instead of in the new app. All
//   Al-Hayat work goes into the new app only, so /dl/alhayat must not hand out 2.7.14. The classroom line
//   stopped on 2026-12-18 and Al-Hayat Room is the app now. The
//   route was kept pointing at the old builds "so links already sent keep working", which is the opposite of
//   what that phrase means: /dl/alhayat/android handed out 2.7.14, the app the owner stopped, while 1.5.27
//   was live at /dl/alhayat-room. It resolves to Al-Hayat Room now, so an old link installs the current app.
var ALIASES = { orbit: "orion" };

/* RETIREMENT IS NOT A RENAME, AND IT ANSWERS DIFFERENTLY IN EACH LAYER.
   An alias means "the same builds under an old name" and both layers follow it - right for ORBIT -> ORION.
   A retirement means the product stopped and another app took its place - alhayat (the classroom) stopped on
   2026-12-19, in his words "انت المفروض تعدل في الجديدة بعد كدا", and Al-Hayat Room is the app now. Following
   that in the version layer told an installed 2.7.14 that its version was 1.5.70: a different app, a different
   signing key, a number it cannot install. So:
     download layer  /dl/alhayat/<os> and /latest/alhayat/<os> land on the successor's build, because a person
                     following a link should get the app that exists;
     version layer   /version/alhayat/<os> answers the retired family's OWN last build, unchanged, with
                     retired:true and the successor beside it in fields the shipped client does not read.
   THE NO-OP IS THE POINT. The 2.7.14 client parses that answer and compares it to what it has. A shape it does
   not understand does not read as "nothing to do" - it reads as a failed update prompt on a phone belonging to
   a student at that centre. So every field it reads keeps the value it already has, and the retirement is a
   fact carried beside them. Anyone tempted to "fix" that stale-looking 2.7.14 should read this paragraph first. */
var RETIRED_REDIRECTS = {
  alhayat: {
    to: "alhayat-room",
    message: "Al-Hayat (the classroom app) is retired. The app is Al-Hayat Room - download it at /dl/alhayat-room/android."
  }
};
function retiredRedirect(product) {
  return RETIRED_REDIRECTS[String(product || "").toLowerCase()] || null;
}
/* The download layer resolves through a retirement; the version layer does not. */
function downloadKey(product) {
  var r = retiredRedirect(product);
  return r ? r.to : canonical(product);
}
// ALHAYAT IS NOT AN ALIAS, AND PUTTING IT HERE WAS WRONG FOR ONE DAY. An alias means "the same builds under an
// old name": both layers follow it, which is right for ORBIT -> ORION. Al-Hayat is not a rename - it is a
// retirement with a successor app. Following it in the version layer told an installed 2.7.14 that its version
// was 1.5.70, which is a different app under a different key: the update either fails or installs over nothing.
// What a retired app must hear is that it is retired, and where the new one is - not a version number it can
// compare. So the download layer sends the link to the successor and the version layer answers retirement, and
// those are two different mechanisms. Until the retirement marker lands, alhayat keeps answering for its own
// last build: a stale number is a smaller wrong than another app's number.
function sentrixPagesRules(origin) {
  return ["version", "sha256"].flatMap(function (family) {
    var p = "/" + family + "/sentrix";
    return [p + "/* " + origin + p + "/:splat 302", p + " " + origin + p + " 302"];
  });
}


function canonical(product) {
  var key = String(product || "").toLowerCase();
  return Object.prototype.hasOwnProperty.call(ALIASES, key) ? ALIASES[key] : key;
}

function productNames() {
  return Object.keys(PRODUCTS).concat(Object.keys(ALIASES), Date.now() < SENTRIX_COMPAT_UNTIL ? ["sentrix"] : []);
}

var PLATFORMS = ["windows", "linux", "linux-deb", "mac", "mac-intel", "android", "web"];

// Why a platform has no build, where "no build" would otherwise read like a gap in our work. A route
// that says "cortex has no web build" invites someone to go and build one; the truth is that the
// live site IS the web version of CORTEX, and a second package would pretend to be something it is
// not. Same for ORION on Windows: the Simulator is a different product with its own route.
var NO_BUILD_REASON = {
  /* ORION Simulator has shipped, four times, and none of it is offered. Re-measured 2026-12-30: the four
     releases orion-sim-v0.1.0, v0.2.0, v0.2.1 and v0.3.4 are all marked prerelease on the repository, each
     carries one Windows x64 .exe and nothing else, all four /latest/orion-sim/<platform> routes answer 404,
     the feed carries an orion-sim document with zero platforms and a prerelease_only reason on every cell,
     and neither the site root nor the install page mentions it. So the sentence is about a release policy
     working, not about a product that never shipped - the earlier version of this note said "nothing of it
     has shipped" and "no release of it exists", and both were false by 2026-12-30. It stays out of every
     download surface until a release is not a prerelease, rather than reading either as a defect or as a
     mystery to whoever opens this table next. */
  "orion-sim:desk": "prerelease - not offered: every ORION Simulator release so far is a prerelease (orion-sim-v0.1.0, v0.2.0, v0.2.1, v0.3.4, measured 2026-12-30), and prereleases are not offered as downloads.",
  "orion-sim:windows": "prerelease - not offered: every ORION Simulator release so far is a prerelease (orion-sim-v0.1.0, v0.2.0, v0.2.1, v0.3.4, measured 2026-12-30), and prereleases are not offered as downloads.",
  "orion-sim:mac": "prerelease - not offered: every ORION Simulator release so far is a prerelease (orion-sim-v0.1.0, v0.2.0, v0.2.1, v0.3.4, measured 2026-12-30), and prereleases are not offered as downloads. Its releases carry one Windows program each and no macOS asset, so there would be nothing to offer here past that rule.",
  "orion-sim:android": "prerelease - not offered: every ORION Simulator release so far is a prerelease (orion-sim-v0.1.0, v0.2.0, v0.2.1, v0.3.4, measured 2026-12-30), and prereleases are not offered as downloads. Its releases carry one Windows program each and no Android asset, so there would be nothing to offer here past that rule.",
  "cortex:web": "CORTEX's web version is the live site itself, which the desktop package mirrors at build time. There is no separate web package to download, on purpose."
};

function noBuildMessage(product, os) {
  var why = NO_BUILD_REASON[product + ":" + os];
  return product + " has no " + os + " build." + (why ? " " + why : "");
}

// Platforms a product has stopped building. Checked before resolution, so a new
// release can never silently bring a retired route back to life.
// A retirement is a claim about what a product builds today, and it rots the moment the
// product ships that platform again. REDLINE mac was retired on the strength of "does not
// build a macOS app" and 0.8.34 shipped both dmgs hours later, so the claim is only kept
// here while the feed agrees with it: ?debug=1 reports stranded_retired and sets ok false
// for any retired platform whose newest release carries a matching asset.
// Empty on purpose as of 2026-12-11: the one retirement it held, alhayat/android, was lifted the
// hour a build from source existed (alhayat-android-v2.6.13, signed with the key generated that day).
// The map stays because the rule it implements does: a retirement is checked before resolution, so a
// new release can never silently bring a retired route back to life.
var RETIRED = {};

// The retired tag families live in ./tag-families.js, not here. They were declared in this file and
// never read by the fetch handler - only by tools/release/derive-downloads.mjs through an export shim -
// so wrangler's bundler correctly dropped them from the deployed script, and the readback that compares
// the deployed bundle's string literals against this file's could never pass. Moving them out is the
// honest fix: the list is data for the generator, not part of the router's program.

function retiredFor(product, os) {
  var r = RETIRED[product];
  return (r && r[os]) || null;
}

// People and gates say "deb", "appimage", "apk", "exe". Accept those as the platform they mean.
/* THE ALIASES ARE A TABLE BECAUSE TWO SURFACES HAVE TO AGREE ON THEM, NOT ONE.
   normOs below is the router's own answer, and the download page has to give the same answer at the same
   paths. Measured 2027-01-01 against both hosts: /version/lucid/mac-x64 answered 200 on the router and 404
   on datum-dl.pages.dev, and nineteen other spellings were the same - deb, debian, ubuntu, appimage, tar,
   targz, apk, exe, win64, macos, osx, darwin, mac-arm64, mac-arm, macos-arm64, darwin-arm64, macos-x64 and
   darwin-x64 (win was answered by a hand-written rule of its own). A person who learned the route from the
   router gets a 404 from the page. A chain of ifs can be read by exactly one function and by no generator,
   so the page could only ever have been written from a second, hand-kept copy of this list - which is the
   drift the page exists to avoid. The table is data: the router reads it here, and derive-downloads.mjs
   reads the same export to write one rule per alias, so a spelling added here is answered on both surfaces
   in the next generation instead of being remembered on one of them. */
export const OS_ALIASES = {
  deb: "linux-deb", debian: "linux-deb", ubuntu: "linux-deb",
  appimage: "linux", tar: "linux", targz: "linux", "tar.gz": "linux",
  apk: "android",
  exe: "windows", win: "windows", win64: "windows",
  macos: "mac", osx: "mac", darwin: "mac",
  // The feed names the two mac builds by architecture, and they are two different files: a single "mac"
  // row cannot serve both. Until this mapping existed the Worker answered 404 for /dl/<p>/mac-arm64 and
  // mac-x64 while its own asset route served those files perfectly, and the publisher refused 22 rows
  // for it - so the feed could not rebuild and no installed desktop app could see a new release.
  // Android gets the same treatment the mac builds got, and for the same reason: one row cannot serve
  // two different files. An x86_64 APK exists for emulators, Chromebooks and the Windows Android layer,
  // and the generic android route must never hand it to a phone - so the file needs a route of its own
  // or it has no door at all. Measured 2026-12-15: /latest/stash/android-x86_64 answered 404 while the
  // file sat on the release, so "served on its explicit route" was only half true.
  "android-x86_64": "android-x86_64", "android-x64": "android-x86_64",
  "android-emulator": "android-x86_64", "android-x86": "android-x86_64",
  "mac-arm64": "mac", "mac-arm": "mac", "macos-arm64": "mac", "darwin-arm64": "mac",
  "mac-x64": "mac-intel", "mac-intel": "mac-intel", "macos-x64": "mac-intel", "darwin-x64": "mac-intel",
};

function normOs(os) {
  var v = String(os || "").toLowerCase();
  return OS_ALIASES[v] || v;
}

// A tag belongs to a family only when the family's name is followed by a version, not by another
// word. "orion-sim-v0.3.4" is not a version of "orion": it is a different product whose name
// happens to start the same way, and a string prefix match cannot tell the two apart.
function familyMatch(tag, prefix) {
  var t = String(tag || ""), p = String(prefix || "");
  if (!p || t.indexOf(p) !== 0) return false;
  var next = t.charAt(p.length);
  if (!next) return true;
  /* A content-addressed build id (lucid-web-v6a2df01) starts with a letter, not a digit, so the digit
     test below ignored every LUCID web release made since the id became a hash of the tree: the router
     answered with the last numeric tag and called a correct publish a failure. An id is hex and at
     least six characters; a word like "-desktop" is not. */
  var rest = t.slice(p.length);
  /* A web release tag can carry a suffix naming the site build it was cut beside:
     lucid-web-vf1764be-s72227a6, and -snone when there was no site build. The bare id was matched
     above and the suffixed form was not, so a release published tonight resolved to nothing and the
     route answered with the build before it. The suffix is hex or the word none, and nothing else:
     -szz is not a build and must not be claimed. */
  if (/^[0-9a-f]{6,}(-s([0-9a-f]{6,}|none))?$/.test(rest)) return true;
  if (/[0-9]/.test(next)) return true;
  if ((next === "-" || next === ".") && /[0-9]/.test(t.charAt(p.length + 1))) return true;
  return false;
}

function prefixesFor(p, os) {
  if (os === "android") return p.android;
  if (os === "mac" || os === "mac-intel") {
    // A mac route used to resolve from the -mac- tags alone. The pipelines now put the dmgs
    // in the desktop release, so a product whose newest desktop tag is newer than its newest
    // -mac- tag was serving a build two releases old while the route looked healthy. Both
    // prefix families are candidates, newest release first, and each architecture still has
    // to find an asset that fits it (scoreAsset keeps arm64 and x64 apart). A -mac- tag that
    // is the newer of the two still wins, because the list is date-ordered.
    return (p.mac || []).concat(p.desk || []);
  }
  if (os === "linux" || os === "linux-deb") {
    // Same shape as mac above: the per-platform family is a candidate beside the shared desktop one, so
    // a product that publishes a linux-only desktop tag routes from it while one that does not still
    // resolves from -desktop-. Date order decides when both exist.
    return (p.linux || []).concat(p.desk);
  }
  if (os === "windows") {
    // LUCID's windows leg publishes its own scoped tag (lucid-desktop-win-v1.10.49), and before this line
    // existed windows fell through to p.desk alone: the tag was claimed in PRODUCTS and still unreadable,
    // because a key nothing consults is not a route. Same shape as linux and mac above - the scoped family
    // is a candidate beside the shared desktop one, and date order decides when both exist.
    return (p.win || []).concat(p.desk);
  }
  if (os === "web") return p.web;
  return p.desk;
}

// Score an asset name for a platform. 0 = does not fit, higher = better fit.
function scoreAsset(name, os) {
  var n = String(name || "");
  if (/\.sha256$|\.sha256sum$|\.sig$|\.txt$|\.json$|\.yml$|\.blockmap$/i.test(n)) return 0;
  if (os === "windows") {
    if (/\.exe$/i.test(n)) {
      if (/setup/i.test(n)) return 3;
      if (/x64|x86_64|win/i.test(n)) return 2;
      return 1;
    }
    // A Windows build can ship as a zip. Al-Hayat publishes Windows that way from 2.5.0, and before
    // this the route answered 404 no_asset for a build that existed. It ranks below every exe, so a
    // release carrying both still hands out the installer; the name has to say Windows, because a
    // bare .zip on a desktop release is as likely to be a web payload.
    if (/\.zip$/i.test(n) && /win|windows|x64/i.test(n)) return 1;
    return 0;
  }
  if (os === "linux") return /\.AppImage$/i.test(n) ? 3 : 0;
  if (os === "linux-deb") return /\.deb$/i.test(n) ? 3 : 0;
  if (os === "android") return /\.apk$/i.test(n) ? 3 : 0;
  // The explicit x86_64 route scores only x86_64 files, so it can never answer with the build a phone
  // wants - the two routes are separate answers to separate questions, not one answer with a preference.
  if (os === "android-x86_64") return /\.apk$/i.test(n) && isEmulatorOnlyName(n) ? 3 : 0;
  if (os === "web") return /\.zip$/i.test(n) ? 3 : 0;
  // Mac ships .dmg today and .zip in some releases. Matching the exact format froze a platform on the
  // newest release that still used the old one, so both are candidates and a dmg still outranks a zip.
  if (os === "mac" || os === "mac-intel") {
    // A Windows zip is not a mac build. Without this, the moment a desktop release carried a Windows
    // zip the mac route would start handing it out as the macOS download - a 404 is better than that.
    if (/win|windows/i.test(n)) return 0;
    var dmg = /\.dmg$/i.test(n), zip = /\.zip$/i.test(n);
    if (!dmg && !zip) return 0;
    var base = dmg ? 2 : 1;
    var arm = /arm64|aarch64/i.test(n), x64 = /x64|intel|amd64|x86_64/i.test(n);
    if (os === "mac") return arm ? base + 1 : x64 ? 0 : base;
    return x64 ? base + 1 : arm ? 0 : base;
  }
  return 0;
}

/* Does the name carry its own version? A published desktop name that says 1.0.54 cannot be mistaken for
   last week's file; one that says only "Setup" can. The desktop lanes started publishing the versioned
   shape on 2026-12-12 and the older releases keep the old shape, so one release can carry both - a lane
   that re-uploads to its own tag lands the new name beside the old one. Both score the same, and this
   pick used to keep whichever the API listed first, which is upload order deciding what a person
   downloads. */
function carriesVersion(name) {
  return /\d+\.\d+(\.\d+)*/.test(String(name || ""));
}

/* A name that says "universal" is a fallback file: it carries more than one ABI so a device the split
   build cannot serve still has something to install. The door serves the split. On 2026-12-14 it did not:
   STASH published stash.apk (arm64 only, 55,696,383 bytes) beside stash-universal.apk (both ABIs,
   99,184,065 bytes), both scored the same for android, the provider listed the universal first, and
   /latest/stash/android answered with the 99 MB file - so the one link a person opens handed them the
   fallback and twice the bytes. Upload order decided it, which is the same coin toss this function
   already refuses for versioned names. */
function isFallbackName(name) {
  /* On 2026-12-14 the both-ABI file was renamed from stash-universal.apk to stash-arm.apk, because
     "universal" was a lie: it carries the two ARM ABIs and an x86_64 device cannot install it. The rule
     below kept matching only the old word, so the renamed file stopped being recognised as a fallback and
     the door went back to upload order - measured 2026-12-15, /latest/stash/android still answered with
     the 99 MB file while stash.apk was 55 MB. A name rule that only knows the old name of a thing is a
     rule that silently stops working the day the thing is renamed.
     -arm matches the both-ABI file; arm64 does not, because the word boundary after "arm" is what the
     expression requires and "arm64" has a digit there. */
  var n = String(name || "");
  return /(^|[-_.])universal([-_.]|$)/i.test(n) || /(^|[-_.])arm([-_.]|$)/i.test(n);
}

/* THE RULE, in one line: for android, the file a phone gets is chosen by what a phone can install, never
   by the order the provider lists the assets in. A name that carries a version wins a tie; a fallback or
   an emulator-only file loses one; anything else is decided by those rules and not by upload order. Any
   new file that lands under a new name must be one of those three, or it becomes the coin toss again.
   The two failures behind this paragraph were both "a rule that only knew the old name of a thing":
   stash-universal.apk renamed to stash-arm.apk (2026-12-14) and stash-x86_64.apk arriving beside it
   (2026-12-15), each of which handed phones a file they could not use.

   A file built for emulators and x86 tablets is not the file a phone wants. Measured 2026-12-15: the
   moment STASH published stash-x86_64.apk beside stash.apk, /latest/stash/android answered with the
   x86_64 file - every .apk scores the same for android, nothing carried a version, and the tie fell to
   whatever order the provider listed them in. A phone that installs that file cannot run it. So an
   emulator-only name is demoted the same way a fallback is: it is served when it is the only candidate,
   or on the explicit per-ABI route, never in place of the build the platform actually wants. */
function isEmulatorOnlyName(name) {
  return /(^|[-_.])(x86_64|x86|amd64|intel)([-_.]|$)/i.test(String(name || ""));
}

/* A release row carries its assets as names in some paths and as {name, digest} or {name, size} objects in
   others - the GraphQL list keeps the digest, a document row keeps the size, the REST list keeps names.
   The matcher reads a NAME, so it takes one from either shape instead of scoring "[object Object]" as
   zero. Measured 2026-12-15: two harnesses answered "carries no android asset" about a release that
   plainly listed CORTEX-Android-5.85.0-release.apk, because the row reached this function as objects. */
function assetName(a) {
  return (a && typeof a === "object") ? String(a.name || "") : String(a || "");
}

function bestAsset(assets, os) {
  var best = null, bestScore = 0, bestVersioned = false, bestFallback = false;
  for (var i = 0; i < assets.length; i++) {
    var name = assetName(assets[i]);
    var s = scoreAsset(name, os);
    if (!s) continue;
    var v = carriesVersion(name);
    var f = isFallbackName(name);
    // For android, an x86_64 file is a demotion on top of the fallback rule: a phone cannot install it.
    if (os === "android" && isEmulatorOnlyName(name)) f = true;
    /* Both name rules are tie-breaks, not scores. Adding either to the score would let a versioned x64
       build tie an unversioned arm64 one on mac, and hand the platform choice back to upload order. The
       fallback rule outranks the version rule: a fallback that carries its version is still a fallback. */
    if (s > bestScore
        || (s === bestScore && bestFallback && !f)
        || (s === bestScore && f === bestFallback && v && !bestVersioned)) {
      bestScore = s; best = assets[i]; bestVersioned = v; bestFallback = f;
    }
  }
  return best;
}

// WHICH REPOSITORY A PRODUCT'S PACKAGES LIVE IN, PER PLATFORM.
// A product's packages can live in one repository (the common case: the string form, which is what every entry
// used until now) or in different ones. MAJLIS is the case that forced this: its desktop packages publish from
// aethongroup/majlis-desktop under a bare v-prefix, and its Android APK is cut and published by aethon-desktop.
// One repository per product cannot name both, and declaring only the android prefix there would have sent the
// route looking for a majlis-android-v tag in the desktop repository, where no such tag exists - a 404 that looks
// exactly like a row that has not generated yet. So repo may be a string, or an object keyed by platform with a
// `default` for everything not named. This is the same shape PRODUCTS already uses for tag families, not a
// special case for one product.
function repoFor(product, os) {
  var p = PRODUCTS[canonical(product)];
  if (!p) return REPO_DEFAULT;
  var r = p.repo;
  if (r && typeof r === "object") {
    if (os && r[os]) return r[os];
    return r["default"] || REPO_DEFAULT;
  }
  return r || REPO_DEFAULT;
}

// The one URL a client is sent to for an asset: GitHub's own release download path. It is stable -
// unlike the signed objects.githubusercontent.com URL it redirects to, which expires in about an
// hour - and GitHub answers ranges on it, so a paused download resumes without asking us again.
// An asset is only ever selected with all three parts resolved: the repo it lives in, the tag that
// carries it, and the file name. A name alone is not a selection. stash-android-v1.0.12 and
// stash-android-v1.0.13 both ship stash.apk with different bytes, so a URL built without its tag can
// only be answered later by matching a file name - which is the guess this rule exists to refuse.
function boundAsset(repo, tag, asset) {
  if (!repo || !tag || !asset) return null;
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(String(repo))) return null;
  if (/^[.]+$/.test(String(tag)) || String(tag).indexOf("/") > -1) return null;
  if (/^[.]+$/.test(String(asset)) || String(asset).indexOf("/") > -1) return null;
  return { repo: String(repo), tag: String(tag), asset: String(asset) };
}

/* A retired row's successor is an object on BOTH hosts, with absolute urls, so the two answers are the
   same fact addressed the same way. The generator (tools/release/route-answer.mjs) writes the same object
   and the same sentence; route-answer-equal.test.mjs asserts the two are identical. */
/* THE SUCCESSOR URLS NAME A HOST THAT ANSWERS, AND IT IS THIS ONE. Measured 2026-12-27 19:54 EET:
   aethon-dl.aethongroup.workers.dev resolves (104.21.66.22, 172.67.155.81), answers /version 200 and /dl 302.
   An earlier note in this file claimed the host had no DNS and moved the base to datum-dl.pages.dev; that was
   a confusion with aethon-dl.PAGES.dev, a different host that does not resolve, and the claim was wrong. The
   base stays here. What is true and worth knowing: /versions.json on this host answers 500 "error code: 1101"
   and /build-status.json answers 503, so the ROUTES on it are unwell even though the host answers - the
   document route is retired on the Worker hosts (see handle()) and the build-status source is its own red.
   The generator writes the same object (tools/release/route-answer.mjs) and route-answer-equal.test.mjs
   asserts the two are identical, so the base lives in both files and moves in one commit or not at all. */
var PUBLIC_BASE = "https://aethon-dl.aethongroup.workers.dev";
function successorObject(retiredOf, os) {
  return {
    product: retiredOf,
    download: PUBLIC_BASE + "/dl/" + retiredOf + "/" + os,
    version: PUBLIC_BASE + "/version/" + retiredOf + "/" + os
  };
}
function retiredMessage(retiredOf) {
  return "This product is retired and offers no download; " + (retiredOf || "its successor") + " is the app that replaced it.";
}

function githubAssetUrl(repo, tag, asset) {
  var b = boundAsset(repo, tag, asset);
  if (!b) return null;
  var enc = function (x) { return String(x).split("/").map(encodeURIComponent).join("/"); };
  return "https://github.com/" + b.repo + "/releases/download/" + encodeURIComponent(b.tag) + "/" + enc(b.asset);
}

// /version used to hand every client our own /gh path, on the argument that what answers a published
// string can change without moving the string. The cost of that indirection turned out to be the whole
// file: /gh streams the bytes through this Worker, so one in-app update of an 87 MB desktop build was
// 87 MB of Worker traffic, on the path that runs without anyone awake. The row now names the GitHub
// release asset itself, which redirects to the asset host and supports range requests there, so the
// bytes never touch this Worker. Al-Hayat's updater already accepts exactly this shape
// (github.com/<owner>/<repo>/releases/download/<tag>/<file>) and the other updaters take the url as
// given, so no client needed a header this route was adding.
//
// Kept, not deleted: tools/release/derive-downloads.mjs imports this to build the feed's own rows, and
// that file belongs to another lane. /version no longer calls it.
function routerUrl(origin, repo, tag, asset) {
  var b = boundAsset(repo, tag, asset);
  if (!b) return null;
  var enc = function (x) { return String(x).split("/").map(encodeURIComponent).join("/"); };
  return origin + "/gh/" + b.repo + "/" + encodeURIComponent(b.tag) + "/" + enc(b.asset);
}

// Every release that carries a given file name, for the repos this worker owns. This is the duplicate
// index: it answers "which releases would a bare name be choosing between", and a caller that cannot
// read it is told so rather than handed the newest match.
function nameIndex(env, repo, refresh) {
  return releases(env, repo, refresh).then(function (list) {
    if (!Array.isArray(list)) throw new Error("the release list was not a list");
    var idx = {};
    list.forEach(function (r) {
      (r.assets || []).forEach(function (a) {
        (idx[a] = idx[a] || []).push(r.tag);
      });
    });
    return idx;
  });
}

// Any download URL in a cached answer that does not name its release. A stored row without its tag is
// where a name-only URL survives a fix, so it is looked for rather than trusted.
function unboundUrlIn(v) {
  if (typeof v === "string") {
    var m = v.match(/\/gh\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/(.*)$/);
    if (m) {
      var rest = m[3].split("/");
      if (!rest[0] || rest.length < 2) return v;
    }
    if (/^https:\/\/github\.com\/[^/]+\/[^/]+\/releases\/download\//.test(v)) {
      var tail = v.replace(/^https:\/\/github\.com\/[^/]+\/[^/]+\/releases\/download\//, "").split("/");
      if (!tail[0] || tail.length < 2) return v;
    }
    return null;
  }
  if (Array.isArray(v)) {
    for (var i = 0; i < v.length; i++) {
      var hit = unboundUrlIn(v[i]);
      if (hit) return hit;
    }
    return null;
  }
  if (v && typeof v === "object") {
    for (var k in v) {
      if (!Object.prototype.hasOwnProperty.call(v, k)) continue;
      var got = unboundUrlIn(v[k]);
      if (got) return got;
    }
  }
  return null;
}

// Repos whose bytes this worker will carry. Anything else still gets a 302 to GitHub, so /gh cannot
// be used as an open proxy for arbitrary files.
function ownRepo(repo) {
  if (repo === REPO_DEFAULT) return true;
  return Object.keys(PRODUCTS).some(function (k) { return PRODUCTS[k] && PRODUCTS[k].repo === repo; });
}

// Stream a release asset. The Range header passes through untouched, so a paused download resumes at
// the byte it stopped at instead of starting again. No Authorization header goes to GitHub: the asset
// path ends at a signed S3 URL, and an Authorization header on that hop is an error. The repos this
// route carries are public, which is what makes that safe.
//
// IF ONE OF THESE REPOS EVER GOES PRIVATE, the fix is not an Authorization header on the hop above.
// The asset path ends at a signed S3 URL and an Authorization header on that hop is an error, which is
// exactly why there is none - adding one turns a working download into a broken one. The route that
// works is the API's own asset endpoint: /repos/<owner>/<repo>/releases/assets/<id> with
// Accept: application/octet-stream and the token, which answers bytes to a caller the token vouches
// for. Until that exists, a private repo takes every link behind this door with it - the proxy fetch
// fails, and the fallback 302 names the same URL, which fails the same way. Masking a URL we cannot
// serve is a promise we do not keep; the honest state is that this door survives GitHub being slow,
// not GitHub being private.
async function streamAsset(request, repo, tag, asset) {
  var headers = { "user-agent": "datum-dl-stream" };
  var range = request.headers.get("range");
  if (range) headers.range = range;
  // A HEAD asks for the headers only, and it has to stay a HEAD upstream: answering one with a GET
  // would pull a 124 MB installer through the worker to report its size. derive-downloads --check-links
  // asks exactly this way about every link it is about to publish.
  var method = request.method === "HEAD" ? "HEAD" : "GET";
  var target = githubAssetUrl(repo, tag, asset);
  var res;
  try {
    res = await fetch(target, { method: method, headers: headers, redirect: "follow" });
  } catch (e) {
    return fallback(target, "fetch: " + String((e && e.message) || e), true);
  }
  if (res.status !== 200 && res.status !== 206) {
    return fallback(target, "upstream " + res.status, true);
  }
  var out = new Headers();
  ["content-type", "content-length", "content-range", "accept-ranges", "etag", "last-modified", "content-disposition"].forEach(function (k) {
    var v = res.headers.get(k);
    if (v) out.set(k, v);
  });
  out.set("cache-control", "public, max-age=300");
  out.set("x-dl-proxy", "1");
  return new Response(method === "HEAD" ? null : res.body, { status: res.status, headers: out });
}

// If this worker cannot carry the bytes, send the client to the same file on GitHub instead of
// failing the download. /gh is the only path a published link has now, and the second path (R2)
// needs billing the account does not have, so a worker fault would otherwise be a download fault.
// The fallback answers a 302 to exactly the URL /gh would have proxied, and a client that follows it
// gets the file from GitHub - what it got before the router carried bytes at all. A genuinely
// missing asset lands on GitHub's own 404 from here rather than our JSON 404; the route that answers
// "nothing published" is /version, and that still answers JSON.
/* A redirect is a hop a browser checks CORS on, and the check happens on the 302 itself rather than on
   the response it points at. On 2026-12-12 the ORION lane found that datum-dl's /version/* 302 carried
   no access-control-allow-origin while the Worker's JSON at the other end carried *, so a cross-origin
   fetch died at the hop - and every check here said the route was fine, because curl follows a redirect
   and reads the final header. curl is the tool that hid it.

   So every redirect this Worker emits carries the same allowance as the response it leads to. The static
   /latest rules are answered by the edge before this code runs and cannot carry a header at all; the
   Pages-level /version hop is the site's _redirects, fixed in that tree. What is here is what this file
   answers itself. */
const REDIRECT_CORS = { "access-control-allow-origin": "*" };

function fallback(target, why, immutableTarget) {
  /* A /gh path names a TAG and a FILE, and a published release's bytes never change: the redirect target
     for that pair is immutable by construction, which is what the whole release discipline rests on. So the
     /gh fallback is cached for a year and marked immutable, and the edge answers it without running this
     script at all - which is the point, because /gh is the only door here that runs code and the script's
     invocation budget is the resource that runs out. Measured 2026-12-22: 16,502 requests to /gh in a day
     from the anonymous walker alone, and every one of them was asking about a tag that had not changed.
     Everywhere else this fallback answers a Worker fault on a path whose meaning can move, and sixty
     seconds is right there. The flag is passed by the caller that knows which one it is, never guessed
     from the URL here: a widening nobody can see at the call site is how a cache outlives its truth. */
  var cache = immutableTarget ? "public, max-age=31536000, immutable" : "public, max-age=60";
  return new Response(null, {
    status: 302,
    headers: { ...REDIRECT_CORS, location: target, "cache-control": cache, "x-dl-fallback": String(why).slice(0, 80) }
  });
}

/* The dotted version a release states about itself, or "" when it states none. Only a dotted number
   counts: a content id and a server id are not versions, and a reader that treats them as one compares
   two different kinds of thing. */
function statedVersion(body) {
  var m = /\bversion[:\s]+v?(\d+(?:\.\d+)+)/i.exec(String(body || ""));
  return m ? m[1] : "";
}

/* The version this row states. The tag answers it for every platform whose tag ends in a number; for a
   web build the tag carries a content id, and the release's own stated version answers it instead. When
   neither does, the tag's remainder is returned unchanged - the content id is the honest answer, and the
   site's reader refuses a row whose route states no dotted version rather than trusting a label. */
/* A rebuild suffix says which build of a version, not a different version: cortex-desktop-v5.87.1-r35 is
   5.87.1 built again. Returning "5.87.1-r35" as the version hands every caller a string that will never
   equal the 5.87.1 it is already running, and the site's reader compares these. */
function versionOf(rel, prefix) {
  var fromTag = String(rel.tag || "").slice(String(prefix || "").length);
  var plain = fromTag.replace(/-r\d+$/, "");
  if (/\d+\.\d+/.test(plain)) return plain;
  if (rel.v && /\d+\.\d+/.test(rel.v)) return rel.v;
  return fromTag;
}

/* Which build of that version, for ordering only. Absent is 0, so the plain build sorts below a rebuild. */
function rebuildOf(tag) {
  var m = /-r(\d+)$/.exec(String(tag || ""));
  return m ? Number(m[1]) : 0;
}

function releases(env, repo, refresh, maxPages) {
  var key = "https://dl.edge-cache/" + CACHE_VERSION + "/" + repo + "/releases";
  /* THE WALK LEAVES ITS PAGES BEHIND. Measured 2026-12-23 from the account's own request table: 44,015
     GraphQL requests in a day with 42,210 of them ending 499 - the client closing the connection - and
     36,998 504s on this cache key. Each page carries an 8-second ceiling and the put happens once, after
     the whole walk, so a walk that dies on page 40 cached nothing at all and the next request started
     again from page 1. The failures fed themselves: the cache was cold because the walk failed, and the
     walk failed because it was cold.

     So each page is written to a partial key as it arrives, carrying the cursor it reached and everything
     read so far, and the next walk resumes from that cursor instead of from the beginning. A walk that
     dies on page 40 now leaves 39 pages behind and the attempt after it starts at 40, which is the
     difference between a loop and a slow success. The partial expires in two minutes, so a burst of
     retries shares one walk while a fresh read two minutes later still sees what GitHub carries today. */
  var partialKey = key + "/partial";
  var cache = (typeof caches !== "undefined" && caches.default) ? caches.default : null;
  return Promise.resolve(refresh || !cache ? null : cache.match(key)).then(function (hit) {
    if (hit) return hit.json();
    var headers = { accept: "application/vnd.github+json", "user-agent": "datum-dl-latest" };
    if (env && env.GH_TOKEN) headers.authorization = "Bearer " + env.GH_TOKEN;
    var all = [];
    /* Read by cursor, not by page number. The REST releases list stops at GitHub's 1,000-result
       ceiling, and this repository has passed it: measured 2026-12-15, this read answered 950
       releases with no error at all, so the window was already clipping. A product whose newest
       release had fallen out of it simply had no rows, and the site then said nothing had been
       published about a product with a published APK. GraphQL pages by cursor with no ceiling and
       answers the same fields, so what this returns is the whole list. The page cap stays: it is
       what keeps a single request inside Cloudflare's subrequest budget.
       What is refused rather than half-read: a release whose asset list is itself truncated at 100. */
    var pair = String(repo).split("/");
    var q = "query($owner:String!,$name:String!,$cursor:String){repository(owner:$owner,name:$name){releases(first:100,after:$cursor,orderBy:{field:CREATED_AT,direction:DESC}){pageInfo{hasNextPage endCursor}nodes{tagName isDraft isPrerelease publishedAt createdAt description url releaseAssets(first:100){pageInfo{hasNextPage}nodes{name digest}}}}}}";
    /* The loop ends when the cursor says there is nothing after this page - not on a count. A count is
       a window, and a window that silently truncates is the same defect as the 1,000-result ceiling this
       read replaced, one layer down: measured 2026-12-15, this worker held 952 releases under a ten-page
       cap while the repository carried more, so a product whose newest release fell outside it had no
       rows and the site said nothing had been published about it. The number below is a runaway guard,
       not a window: 6,000 releases, and reaching it stops the read instead of answering from part of it.
       maxPages is accepted and ignored for that reason - a caller cannot ask for a short list by accident. */
    var RUNAWAY_PAGES = 60;
    function page(cursor, n) {
      return fetch("https://api.github.com/graphql", {
        method: "POST",
        headers: Object.assign({ "content-type": "application/json" }, headers),
        body: JSON.stringify({ query: q, variables: { owner: pair[0], name: pair[1], cursor: cursor || null } }),
        signal: AbortSignal.timeout(8000)
      })
        .then(function (res) {
          if (!res.ok) throw new Error("release feed answered " + res.status);
          return res.json();
        })
        .then(function (ans) {
          if (ans && ans.errors && ans.errors.length) throw new Error("release feed answered " + String((ans.errors[0] && ans.errors[0].message) || "errors"));
          var conn = ans && ans.data && ans.data.repository && ans.data.repository.releases;
          if (!conn || !conn.nodes) throw new Error("release feed answered without a releases connection");
          for (var i = 0; i < conn.nodes.length; i++) {
            var nd = conn.nodes[i];
            if (nd.releaseAssets && nd.releaseAssets.pageInfo && nd.releaseAssets.pageInfo.hasNextPage) throw new Error("release " + nd.tagName + " carries more than 100 assets, so its file list would be read in part");
            all.push({
              tag_name: nd.tagName,
              draft: !!nd.isDraft,
              prerelease: !!nd.isPrerelease,
              published_at: nd.publishedAt || null,
              created_at: nd.createdAt || null,
              body: nd.description || "",
              html_url: nd.url || ("https://github.com/" + repo + "/releases/tag/" + encodeURIComponent(nd.tagName)),
              assets: (nd.releaseAssets && nd.releaseAssets.nodes ? nd.releaseAssets.nodes : []).map(function (a) { return { name: a.name, digest: a.digest || null }; })
            });
          }
          if (conn.pageInfo && conn.pageInfo.hasNextPage) {
            if (n >= RUNAWAY_PAGES) throw new Error("the release list for " + repo + " did not end after " + RUNAWAY_PAGES + " pages (" + (RUNAWAY_PAGES * 100) + " releases), so this read stopped short of the whole list rather than answering from part of it");
            if (cache) {
              /* Fire and forget: a partial write that fails must not fail the page that produced it, and the
                 write is not on the path of the answer. */
              try {
                cache.put(partialKey, new Response(JSON.stringify({ cursor: conn.pageInfo.endCursor, pages: n, all: all }), { headers: { "content-type": "application/json", "cache-control": "public, max-age=120" } })).catch(function () {});
              } catch (e) {}
            }
            return page(conn.pageInfo.endCursor, n + 1);
          }
          return null;
        });
    }
    return Promise.resolve(refresh || !cache ? null : cache.match(partialKey).then(function (h) { return h ? h.json() : null; }).catch(function () { return null; })).then(function (part) {
      var resumeCursor = null, resumePage = 1;
      if (part && part.cursor && Array.isArray(part.all) && part.all.length) {
        all = part.all;
        resumeCursor = part.cursor;
        resumePage = (Number(part.pages) || 0) + 1;
      }
      return page(resumeCursor, resumePage).then(function () {
      if (cache) { try { cache.delete(partialKey).catch(function () {}); } catch (e) {} }
      var list = all
        .filter(function (r) { return !r.draft && !r.prerelease; })
        .map(function (r) {
          var digs = {};
          (r.assets || []).forEach(function (a) {
            if (a && a.name && a.digest && /^sha256:/i.test(a.digest)) digs[a.name] = String(a.digest).split(":")[1].toLowerCase();
          });
          return {
            tag: r.tag_name,
            /* A web build's tag is a content id and a server id - lucid-web-vd13408c-s8d9f8da - so the
               tag states no version for any reader to find. The release itself does state one, in its own
               body ("lucid web build vd13408c, server v8d9f8da, version 1.10.19"), so the version is read
               there when the list is built and kept as one short field. Keeping the parsed version rather
               than the body is deliberate: this list is cached at the edge and carries up to a thousand
               releases, and a body each would multiply it. Empty when the body states no dotted version,
               and then the answer stays the content id - a release that never had a version does not get
               one invented for it. */
            v: statedVersion(r.body),
            url: r.html_url,
            assets: (r.assets || []).map(function (a) { return a.name; }),
            digests: digs,
            at: Date.parse(r.published_at || r.created_at) || 0
          };
        })
        .sort(function (a, b) { return b.at - a.at; });
      var body = new Response(JSON.stringify(list), { headers: { "content-type": "application/json", "cache-control": "public, max-age=60" } });
      if (cache) return cache.put(key, body.clone()).catch(function () {}).then(function () { return list; });
      return list;
      });
    });
  });
}

// ---- tag lookup -------------------------------------------------------------------
// The release feed is a moving window: a product built rarely falls out of it and then
// looks like it was never built. matching-refs asks GitHub for that product's tags
// directly, so the newest tag is found no matter how fast the repo grows.

function semverParts(tag, prefix) {
  var m = String(tag).slice(String(prefix).length).match(/\d+(?:\.\d+)*/);
  return m ? m[0].split(".").map(Number) : null;
}

function cmpTagsDesc(a, b, prefix) {
  var x = semverParts(a, prefix), y = semverParts(b, prefix);
  if (x && y) {
    var n = Math.max(x.length, y.length);
    for (var i = 0; i < n; i++) {
      var p1 = x[i] || 0, q1 = y[i] || 0;
      if (p1 !== q1) return q1 - p1;
    }
    /* Same version: the rebuild is that version built again, so it is the newer of the two. Without this
       the two tags compared equal and the winner was whichever the release list happened to list first. */
    return rebuildOf(b) - rebuildOf(a);
  }
  return a < b ? 1 : a > b ? -1 : 0;
}

function ghHeaders(env) {
  var h = { accept: "application/vnd.github+json", "user-agent": "datum-dl-latest" };
  if (env && env.GH_TOKEN) h.authorization = "Bearer " + env.GH_TOKEN;
  return h;
}

function edgeCache() {
  return (typeof caches !== "undefined" && caches.default) ? caches.default : null;
}

/* HOW LONG A COPY MAY LIVE, AND WHAT A FAILED WRITE MEANS.
   Measured 2026-12-22 from the account's own request table: the document was fetched from Pages 55,020 times in
   a day and the release list 22,405 times, while the cache was asked 98,526 times. A 60-second lifetime against a
   request rate of a few per second means every request in a new minute is a miss, and a put that fails was
   swallowed by `.catch(function () {})` - so a cache that looked warm could be empty and nothing said so. Two
   changes: the lifetime comes from the caller, and a failed put is counted and logged rather than discarded.
   A put failure is not fatal - the answer is still returned - but it is a fact, and a cache whose failures are
   invisible is the reason this was found by an analytics query instead of by the door. */
var CACHE_PUT_FAILURES = 0;
var CACHE_PUT_LAST = null;
function cachedJson(key, refresh, produce, maxAgeSeconds) {
  var cache = edgeCache();
  var maxAge = Number(maxAgeSeconds) > 0 ? Math.floor(Number(maxAgeSeconds)) : 60;
  return Promise.resolve(refresh || !cache ? null : cache.match(key)).then(function (hit) {
    if (hit) return hit.json();
    return produce().then(function (out) {
      var body = new Response(JSON.stringify(out), { headers: { "content-type": "application/json", "cache-control": "public, max-age=" + maxAge } });
      if (!cache) return out;
      return cache.put(key, body.clone()).then(function () { return out; }, function (e) {
        CACHE_PUT_FAILURES += 1;
        CACHE_PUT_LAST = { key: key, at: new Date().toISOString(), error: String((e && e.message) || e).slice(0, 200) };
        try { console.warn("cache put failed for " + key + ": " + CACHE_PUT_LAST.error); } catch (_) {}
        return out;
      });
    });
  });
}

// A prefix whose newest tag lacks the platform's asset must fall through to the next older tag of the
// same prefix instead of ending the search. Without this, publishing one platform at a time silently
// took every other platform's download down: the newest tag answered no_asset and the older release
// that still carried the file was never looked at.
function fillChain(env, repo, prefixes, want, list, known, budget, refresh, unpublished) {
  if (!want || !want.length) return Promise.resolve();
  var used = 0;
  var have = function (pre) {
    return want.every(function (os) {
      for (var i = 0; i < list.length; i++) {
        if (familyMatch(list[i].tag, pre) && bestAsset(list[i].assets, os)) return true;
      }
      return false;
    });
  };
  var chain = Promise.resolve();
  prefixes.forEach(function (pre) {
    chain = chain.then(function () {
      if (have(pre)) return null;
      return tagsFor(env, repo, pre, refresh).then(function (t) {
        if (!t || !t.ok) return null;
        var seq = Promise.resolve();
        (t.tags || []).forEach(function (tag) {
          seq = seq.then(function () {
            if (have(pre) || used >= budget) return null;
            if (known[tag]) return null;
            used++;
            return releaseByTag(env, repo, tag, refresh).then(function (g) {
              if (g && g.ok && g.rel.unpublished) {
                if (unpublished) unpublished.push({ tag: g.rel.tag, kind: g.rel.unpublished });
              } else if (g && g.ok && !known[g.rel.tag]) { known[g.rel.tag] = true; list.push(g.rel); }
              return null;
            });
          });
        });
        return seq;
      });
    });
  });
  return chain.then(function () { list.sort(function (a, b) { return b.at - a.at; }); });
}

// {ok:true, tags:[newest first]} | {ok:false, message}
function tagsFor(env, repo, prefix, refresh) {
  var key = "https://dl.edge-cache/" + CACHE_VERSION + "/tags/" + repo + "/" + prefix;
  return cachedJson(key, refresh, function () {
    return fetch("https://api.github.com/repos/" + repo + "/git/matching-refs/tags/" + encodeURIComponent(prefix), { headers: ghHeaders(env), signal: AbortSignal.timeout(8000) })
      .then(function (res) {
        if (!res.ok) throw new Error("matching-refs " + prefix + " answered " + res.status);
        return res.json();
      })
      .then(function (refs) {
        var tags = (refs || [])
          .map(function (r) { return String((r && r.ref) || "").replace("refs/tags/", ""); })
          .filter(function (t) { return familyMatch(t, prefix); });
        tags.sort(function (a, b) { return cmpTagsDesc(a, b, prefix); });
        return { ok: true, tags: tags };
      })
      .catch(function (e) { return { ok: false, message: String((e && e.message) || e) }; });
  });
}

// {ok:true, rel:{tag,url,assets,at}} | {ok:false, message}
function releaseByTag(env, repo, tag, refresh) {
  var key = "https://dl.edge-cache/" + CACHE_VERSION + "/rel/" + repo + "/" + tag;
  return cachedJson(key, refresh, function () {
    return fetch("https://api.github.com/repos/" + repo + "/releases/tags/" + encodeURIComponent(tag), { headers: ghHeaders(env), signal: AbortSignal.timeout(8000) })
      .then(function (res) {
        if (!res.ok) throw new Error("release " + tag + " answered " + res.status);
        return res.json();
      })
      .then(function (r) {
        var digs = {};
        (r.assets || []).forEach(function (a) {
          if (a && a.name && a.digest && /^sha256:/i.test(a.digest)) digs[a.name] = String(a.digest).split(":")[1].toLowerCase();
        });
        // A tag lookup answers with the release the tag points at, whatever state that release is in.
        // The list path filters drafts and prereleases out, and the feed publishes neither; this path
        // did not look at all, so a product whose only release was a prerelease was served here while
        // the feed carried no row for it at all (orion-sim 0.3.4, 10 Dec). The state travels with the
        // row and every caller skips it, so the route and the feed agree about what was published.
        var state = r.draft ? "draft" : (r.prerelease ? "prerelease" : null);
        return { ok: true, rel: { tag: r.tag_name, url: r.html_url, assets: (r.assets || []).map(function (a) { return a.name; }), digests: digs, at: Date.parse(r.published_at || r.created_at) || 0, unpublished: state } };
      })
      .catch(function (e) { return { ok: false, message: String((e && e.message) || e) }; });
  });
}

// Feed plus the newest tag of every prefix the feed cannot reach, so nothing is invisible.
// A prefix with any release inside the feed needs no tag lookup at all: the feed is
// date-ordered, so what is inside it is newer than what fell out of it. Only prefixes the
// feed never reaches cost a call, which keeps a single invocation inside the subrequest cap.
function candidateList(env, repo, prefixes, refresh, memo, want) {
  var uniq = [];
  (prefixes || []).forEach(function (x) { if (uniq.indexOf(x) === -1) uniq.push(x); });
  var BUDGET = 12;
  var feedP;
  if (memo && memo[repo]) {
    feedP = memo[repo];
  } else {
    feedP = releases(env, repo, refresh).then(
      function (l) { return { ok: true, list: l }; },
      function (e) { return { ok: false, message: String((e && e.message) || e) }; }
    );
    if (memo) memo[repo] = feedP;
  }
  return feedP.then(function (feed) {
    var list = feed.ok ? feed.list.slice() : [];
    var known = {}, counts = {}, present = {};
    list.forEach(function (r) { known[r.tag] = true; });
    uniq.forEach(function (pre) {
      for (var i = 0; i < list.length; i++) {
        if (familyMatch(list[i].tag, pre)) { present[pre] = true; counts[pre] = 1; break; }
      }
    });
    var needRefs = uniq.filter(function (pre) { return !present[pre]; });
    return Promise.all(needRefs.map(function (pre) {
      return tagsFor(env, repo, pre, refresh).then(function (r) { return { prefix: pre, r: r }; });
    })).then(function (refs) {
      var failures = [], unpublished = [], tagCount = 0, need = [];
      refs.forEach(function (x) {
        if (!x.r || !x.r.ok) { failures.push({ prefix: x.prefix, message: (x.r && x.r.message) || "lookup failed" }); return; }
        counts[x.prefix] = x.r.tags.length;
        tagCount += x.r.tags.length;
        var newest = x.r.tags[0];
        if (!newest || known[newest]) return;
        if (need.length >= BUDGET) { failures.push({ prefix: x.prefix, tag: newest, message: "lookup budget exhausted" }); return; }
        need.push(newest);
      });
      return Promise.all(need.map(function (t) { return releaseByTag(env, repo, t, refresh); })).then(function (got) {
        got.forEach(function (g) {
          if (g && g.ok && g.rel.unpublished) {
            if (!unpublished.some(function (u) { return u.tag === g.rel.tag; })) unpublished.push({ tag: g.rel.tag, kind: g.rel.unpublished });
          }
          else if (g && g.ok && !known[g.rel.tag]) { known[g.rel.tag] = true; list.push(g.rel); }
          else if (g && !g.ok) failures.push({ tag: "", message: g.message });
        });
        list.sort(function (a, b) { return b.at - a.at; });
        return fillChain(env, repo, uniq, want, list, known, BUDGET - need.length, refresh, unpublished).then(function () {
          return { list: list, feedError: feed.ok ? null : feed.message, failures: failures, unpublished: unpublished, tagCount: tagCount, counts: counts, prefixes: uniq };
        });
      });
    });
  });
}

// Newest published release whose tag carries one of the prefixes AND really contains an asset for this OS.
/* The newest release of the family decides, and the only look-back allowed is the one the generated
   document asks for.

   This used to return the newest release that happened to CARRY the platform's asset, which meant paging
   back through history on every request. Measured on 2026-12-13: /version/cortex/<os> cost 52 upstream
   calls because 5.87.2 carries none of the Linux or macOS assets and the walk went looking for a release
   that did. Paging back is also how a missing asset becomes an old download instead of a visible gap: a
   person asking "is there a newer build for me" is told about a build that is not the newest one.

   So: the newest release of the family is the answer if it carries the asset. If it does not, the only
   other release this route will look at is the tag the document names for this row - the generation
   already walked back when it resolved that row, and a per-request search is not how that is repeated.
   Anything else is a gap, reported as a gap with the version that was checked. */
/* The newest release of a family, from the FIRST page of the feed and nothing more.

   /version used to enumerate candidates across up to ten pages because the answer could be any release
   that carried the platform's asset. Now the newest release decides and the only look-back is the tag
   the document names, so ten pages of history answer a question nobody asked: measured on 2026-12-13,
   one /version/cortex/mac request made 52 upstream calls, half of them reading the feed twice to the
   bottom. This reads one page, once per request (memo), and says what it found. */
function newestRelease(env, repo, prefixes, refresh, memo) {
  var feedP;
  if (memo && memo[repo]) feedP = memo[repo];
  else {
    feedP = releases(env, repo, refresh, 1).then(
      function (l) { return { ok: true, list: l }; },
      function (e) { return { ok: false, message: String((e && e.message) || e) }; }
    );
    if (memo) memo[repo] = feedP;
  }
  return feedP.then(function (feed) {
    var list = feed.ok ? feed.list : [];
    var failures = feed.ok ? [] : [{ prefix: (prefixes || []).join(","), message: feed.message }];
    var counts = {};
    (prefixes || []).forEach(function (pre) {
      counts[pre] = list.filter(function (r) { return familyMatch(r.tag, pre); }).length;
    });
    var onPage = Object.keys(counts).some(function (k) { return counts[k] > 0; });
    if (!feed.ok || onPage) {
      return { ok: feed.ok, list: list, failures: failures, unpublished: [], counts: counts,
        tagCount: Object.keys(counts).reduce(function (n, k) { return n + counts[k]; }, 0),
        feedError: feed.ok ? null : feed.message };
    }
    /* The family is not on the first page. That is not the same as "no release exists": its newest
       release may be older than the hundred the page carries. So the tags are asked, cheaply, and what
       they say decides - a refusal stays a refusal, and a family with tags answers as a gap rather than
       as a product that was never published. This is the one place the route reads past the page, and it
       reads tag names, not release bodies. */
    return Promise.all((prefixes || []).map(function (pre) {
      return tagsFor(env, repo, pre, refresh).then(function (r) { return { prefix: pre, r: r }; });
    })).then(function (refs) {
      var bad = [];
      var tags = 0;
      refs.forEach(function (x) {
        if (!x.r || !x.r.ok) { bad.push({ prefix: x.prefix, message: (x.r && x.r.message) || "lookup failed" }); return; }
        counts[x.prefix] = x.r.tags.length;
        tags += x.r.tags.length;
      });
      var withTags = refs.filter(function (x) { return x.r && x.r.ok && x.r.tags.length; })[0];
      var newest = withTags ? withTags.r.tags[0] : null;
      /* One tag body, when the family has tags but no published release on the page: that is how a
         prerelease-only family is told apart from a family with nothing at all, and the answer quotes the
         tag and its kind rather than saying "no release" about a tag that exists. */
      return (newest ? releaseByTag(env, repo, newest, refresh) : Promise.resolve(null)).then(function (got) {
        var unpublished = got && got.ok && got.rel && got.rel.unpublished ? [{ tag: got.rel.tag, kind: got.rel.unpublished }] : [];
        return { ok: true, list: list, failures: bad, unpublished: unpublished, counts: counts, tagCount: tags,
          feedError: null };
      });
    });
  });
}

function resolve(list, prefixes, os, lookBackTag) {
  var newest = null, newestPrefix = null;
  for (var i = 0; i < list.length && !newest; i++) {
    for (var j = 0; j < prefixes.length; j++) {
      if (familyMatch(list[i].tag, prefixes[j])) { newest = list[i]; newestPrefix = prefixes[j]; break; }
    }
  }
  if (!newest) return { rel: null, prefix: null, asset: null, sawTag: null };
  var asset = bestAsset(newest.assets, os);
  if (asset) return { rel: newest, prefix: newestPrefix, asset: asset };
  if (lookBackTag && lookBackTag !== newest.tag) {
    for (var k = 0; k < list.length; k++) {
      if (list[k].tag !== lookBackTag) continue;
      var back = bestAsset(list[k].assets, os);
      if (back) {
        var backPrefix = prefixes.filter(function (p) { return familyMatch(list[k].tag, p); })[0] || newestPrefix;
        return { rel: list[k], prefix: backPrefix, asset: back, lookedBack: true };
      }
      break;
    }
  }
  return { rel: null, prefix: null, asset: null, sawTag: { rel: newest, prefix: newestPrefix } };
}

// Which file in the release carries the hash for this asset, and in what shape.
// kind: "sidecar" = a .sha256 file (possibly covering several assets),
//       "sums" = a combined SHA256SUMS.txt. null = the release publishes no hash.
function hashSource(assets, asset, os, digests) {
  var src = hashSourceFile(assets, asset, os);
  if (src) return src;
  var d = digests && digests[asset];
  return d ? { name: "github asset digest", kind: "digest", hash: d } : null;
}

function hashSourceFile(assets, asset, os) {
  var lower = function (s) { return String(s).toLowerCase(); };
  var exact = assets.find(function (n) { return lower(n) === lower(asset) + ".sha256"; });
  if (exact) return { name: exact, kind: "sidecar" };
  var stem = lower(asset).replace(/\.[^.]+$/, "");
  var near = assets.find(function (n) { return /\.sha256$/i.test(n) && lower(n).indexOf(stem) === 0; });
  if (near) return { name: near, kind: "sidecar" };
  // An os-specific sidecar before the combined sums file: PRISM's desktop release ships
  // PRISM-macOS.sha256 (both dmgs) next to a SHA256SUMS.txt that lists only the .zip mac
  // builds, so preferring the sums file left the dmg route with no hash at all.
  var hint = os === "windows" ? /win/i : os === "mac" || os === "mac-intel" ? /mac/i : os === "android" ? /android/i : os === "linux" || os === "linux-deb" ? /linux/i : null;
  if (hint) {
    var hinted = assets.find(function (n) { return /\.sha256$/i.test(n) && hint.test(n); });
    if (hinted) return { name: hinted, kind: "sidecar" };
  }
  var sums = assets.find(function (n) { return /^(sha256sums?\.txt|sha256sums|checksums\.txt)$/i.test(n); });
  if (sums) return { name: sums, kind: "sums" };
  var any = assets.find(function (n) { return /\.sha256$/i.test(n); });
  return any ? { name: any, kind: "sidecar" } : null;
}

function sidecarFor(assets, asset, os) {
  var s = hashSourceFile(assets, asset, os);
  return s ? s.name : null;
}

// Pull the line for one exact file out of a sidecar or a combined checksum file.
// A single-line file is that file's hash even when the name written inside it is wrong.
function pickLine(text, asset) {
  var want = String(asset).toLowerCase();
  var lines = String(text).split(/\r?\n/).map(function (l) { return l.trim(); }).filter(function (l) { return l && !/^#/.test(l); });
  for (var i = 0; i < lines.length; i++) {
    var m = lines[i].match(/^([0-9a-fA-F]{64})\s+\*?(.+)$/);
    if (!m) continue;
    var name = m[2].trim().split("/").pop();
    if (name.toLowerCase() === want) return m[1].toLowerCase();
  }
  if (lines.length === 1) {
    var one = lines[0].match(/^([0-9a-fA-F]{64})/);
    if (one) return one[1].toLowerCase();
  }
  return null;
}

function textOut(body, status) {
  return new Response(body, {
    status: status || 200,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=300",
      "access-control-allow-origin": "*"
    }
  });
}

// The newest release under any of these prefixes that actually carries a file for this platform.
// The list is date-ordered newest first, so the first release with a usable asset is the answer, and
// the asset test is the same bestAsset() resolve() uses - one rule, two entry points, no second
// opinion about which file a platform's build is.
function newestWithAsset(list, prefixes, os) {
  for (var i = 0; i < (list || []).length; i++) {
    var rel = list[i];
    var under = false;
    for (var j = 0; j < prefixes.length; j++) {
      if (familyMatch(rel.tag, prefixes[j])) { under = true; break; }
    }
    if (!under) continue;
    var asset = bestAsset(rel.assets, os);
    if (asset) return { rel: rel, prefix: prefixes[0], asset: asset, lookedBack: true };
  }
  return null;
}

// One line that is true for the exact file being downloaded, or a loud JSON 404.
// The digest GitHub computed over the bytes it actually holds for an asset, as hex, or null.
// It is the answer of last resort for /sha256: a sidecar is written by the build and names the file the
// build made, while GitHub renames an upload - "Al-Hayat Room-1.5.29-x64.exe" is stored as
// "Al-Hayat.Room-1.5.29-x64.exe" - so a sidecar can be present and still have no line for the asset that
// is published. Before this, that answered 404 and the download page's gate read it as a broken row on
// every run from 2026-12-19 18:00 while the page itself was correct. A gate that is red on a good page
// teaches everyone to ignore it, which is worse than the naming defect behind it.
function assetDigest(rel, asset) {
  try {
    var d = rel && rel.digests && asset ? rel.digests[asset] : null;
    return d ? String(d).replace(/^sha256:/i, "").toLowerCase() : null;
  } catch (e) { return null; }
}

async function hashLine(env, product, os, refresh) {
  var key = canonical(product);
  var p = PRODUCTS[key];
  if (!p) return jsonOut({ error: "unknown_product", product: product, products: productNames() }, 404);
  var retired = retiredFor(key, os);
  if (retired) return jsonOut({ error: "no_asset", product: product, os: os, retired: true, message: retired }, 404);
  var prefixes = prefixesFor(p, os);
  if (!prefixes) return jsonOut({ error: "not_available", product: product, os: os, message: noBuildMessage(key, os) }, 404);
  var repo = repoFor(product, os);
  /* THE DIGEST IS ALREADY IN THE DOCUMENT, AND RE-DERIVING IT COST SIXTEEN SECONDS. Measured 2026-12-20:
     /sha256/orion/windows took 16.7 s cold and 0.22 s once the edge cache was warm, while
     /version/orion/windows took 0.098 s - because this route called candidateList, which pages through
     GitHub's releases, to learn a digest the feed row was already carrying. A person clicking a digest link
     waits those sixteen seconds and concludes the site is broken.
     So the document answers when its row is a build, carries a 64-hex digest, and names the newest tag the
     family has - the same guard /version uses, because a digest that is behind is worse than one that is
     slow: an updater verifies the bytes it downloaded against this number. Anything else falls through to
     the walk exactly as before, so a platform the document does not cover still gets its answer. */
  if (!refresh) {
    try {
      var docRead = await documentRows(env, refresh);
      var docRow = docRead && docRead.ok ? rowFromDocument(docRead.doc, key, os, repo) : null;
      /* A RETIRED ROW OWNS NO DOWNLOAD, SO THIS ROUTE REFUSES IT. main's decision, 2026-12-23 08:40:
         /sha256 is a download-layer route, and the version layer's digest belongs on the version route only.
         The document row carries sha256 now that a retired row answers the version layer, so without this
         check this route answered 200 with "29a5040a... AlHayat-2.7.14.apk" for a product that offers no
         download - the same lie /dl would have told, in the one place a person goes to verify bytes. The
         retiredFor() test above reads the older static table, which no longer carries a product retired
         through RETIRED_REDIRECTS, so the row itself is the fact this check has to read. */
      if (docRow && docRow.retired) {
        return jsonOut({
          error: "no_asset",
          product: product,
          os: os,
          retired: true,
          retired_of: docRow.retired_of,
          successor: docRow.successor,
          message: "This product is retired and offers no download; " + (docRow.retired_of || "its successor") + " is the app that replaced it."
        }, 404);
      }
      if (docRow && /^[a-f0-9]{64}$/i.test(docRow.sha256 || "")) {
        /* THE CROSS-CHECK MUST NOT BE ABLE TO SPEND THE ANSWER. The first version of this waited on the release
           list before answering, and the release list is the slow read: /version/ferry/windows reports
           cross_check "not_answered" because that read outlived its 400 ms budget, and the digest route went
           on paying sixteen seconds for it. A fresh document row is the answer; the release list can only say
           whether that row is behind. So the check is bounded like /version's, and a check that does not
           answer in time leaves the document's digest standing rather than sending the caller down the walk. */
        var tagRead = bounded(newestTagFor(env, repo, prefixes, refresh), CROSS_CHECK_BUDGET_MS);
        var newestTag = await tagRead.catch(function () { return null; });
        if (newestTag === BOUNDED_TIMEOUT) newestTag = null;
        var docBehind = !!(newestTag && newestTag !== docRow.tag && documentIsBehind(newestTag, docRow.tag, prefixes));
        if (!docBehind) return textOut(String(docRow.sha256).toLowerCase() + "  " + docRow.file + "\n", 200);
      }
    } catch (e) {
      /* A document that cannot be read is not an answer. Fall through to the walk, which is what this route
         did for every request before today. */
    }
  }
  // The os hint matters: without it fillChain() returns immediately and the walk back through older
  // releases never happens, so a platform whose newest tag has no build for it (linux sits at 5.83.0
  // while the newest tag is 5.84.0) resolved to no_asset here while /version/<product>/<os> resolved it
  // fine. Same call describe() makes, for the same reason.
  var c = await candidateList(env, repo, prefixes, refresh, null, [os]);
  // A feed that could not be read is not a feed with nothing in it. This route has no last-known-good
  // of its own, so the honest answer is that the hash could not be read - not no_asset, which tells an
  // updater that nothing is published and is a claim this request never established.
  if (c.failures.length && !c.list.length) {
    return jsonOut({
      error: "feed_unreadable",
      product: product,
      os: os,
      message: "the release feed could not be read just now (" + c.failures.map(function (f) { return f.message; }).join("; ") + "), so there is no hash to answer with. This is not a statement that nothing is published."
    }, 503);
  }
  var r = resolve(c.list, prefixes, os);
  // The newest release under the prefix is not always the newest release that carries this platform.
  // Measured 2026-12-16: REDLINE v0.8.44 publishes windows, linux and mac and no APK, so this route
  // answered 404 no_asset for redline/android - tag null, no statement about which release it had
  // looked at - while /version/redline/android named v0.8.43 and datum-dl.pages.dev/sha256 served that
  // release's digest. One product, two answers, and the hash is the one an updater trusts. /version
  // already walks back to the newest release that carries the platform; this route now does the same,
  // over the same list and with the same asset test, so the two cannot disagree about which release a
  // platform's build comes from. A platform with no build in ANY release still answers no_asset.
  if (!r.rel || !r.asset) {
    var back = newestWithAsset(c.list, prefixes, os);
    if (back) r = back;
  }
  if (!r.rel || !r.asset) return jsonOut({ error: "no_asset", product: product, os: os, tag: r.rel ? r.rel.tag : null }, 404);
  var hs = hashSource(r.rel.assets, r.asset, os, r.rel.digests);
  if (!hs) {
    var onlyDigest = assetDigest(r.rel, r.asset);
    if (onlyDigest) return textOut(onlyDigest + "  " + r.asset + "\n", 200);
    return jsonOut({ error: "no_hash", product: product, os: os, tag: r.rel.tag, file: r.asset, message: "this release publishes no hash file at all, and carries no digest for this file either" }, 404);
  }
  if (hs.kind === "digest") return textOut(hs.hash + "  " + r.asset + "\n", 200);
  var upstream = "https://github.com/" + repo + "/releases/download/" + encodeURIComponent(r.rel.tag) + "/" + hs.name.split("/").map(encodeURIComponent).join("/");
  var res;
  try {
    res = await fetch(upstream, { headers: { "user-agent": "datum-dl-hash" }, redirect: "follow" });
  } catch (e) {
    return jsonOut({ error: "hash_fetch_failed", tag: r.rel.tag, source: hs.name, message: String((e && e.message) || e) }, 502);
  }
  if (!res.ok) return jsonOut({ error: "hash_fetch_failed", tag: r.rel.tag, source: hs.name, status: res.status }, 502);
  var text = await res.text();
  var hash = pickLine(text, r.asset);
  if (!hash) {
    // The sidecar is present but names the file as the build made it, not as GitHub stored it. The
    // release's own digest covers exactly the bytes on the release, so it answers instead of a 404.
    var dg = assetDigest(r.rel, r.asset);
    if (dg) return textOut(dg + "  " + r.asset + "\n", 200);
    return jsonOut({ error: "no_hash_line", product: product, os: os, tag: r.rel.tag, file: r.asset, source: hs.name, message: "the hash file has no line for this file, and the release carries no digest for it either" }, 404);
  }
  return textOut(hash + "  " + r.asset + "\n", 200);
}

// The 64-character digest for one row, or null. /version answers with the digest itself, because a
// field named sha256 that carries a URL is a field a consumer compares to a hash and never matches.
// Until 2026-12-11 this route put the /sha256 address in .sha256 while the static /version files put
// the hex there: one field name, two shapes, depending which host you asked.
async function hashHex(env, product, os, refresh) {
  var r = await hashLine(env, product, os, refresh);
  if (!r || r.status !== 200) return null;
  var t = await r.text();
  var m = String(t).match(/^([0-9a-fA-F]{64})\b/);
  return m ? m[1].toLowerCase() : null;
}

function jsonOut(obj, status, cacheControl) {
  /* A REFUSAL MUST NOT BE CACHEABLE. main's decision, 2026-12-23 16:16: the edge kept serving a 200 for
     /sha256/alhayat/windows for 56 hours after the product was retired and the origin had begun refusing it.
     Whatever the edge's reason - a stale copy of an object that no longer exists, held because nothing told it
     the answer had changed - a refusal that arrives with a lifetime is an answer the edge is invited to keep.
     Every 4xx and 5xx from this Worker now says no-store, whatever the caller passed. */
  const refusal = (status || 200) >= 400;
  return new Response(JSON.stringify(obj, null, 2), {
    status: status || 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      /* Build metadata: which version a product offers, which assets a release carries. Five minutes of
         edge cache is what made the router lag a published build, so it ages out in a minute.
         s-maxage is the part that makes the EDGE cache it rather than every caller coming through: a
         plain max-age is a directive to the client, and the free plan's daily request budget is spent on
         the floor of apps asking the same question. Measured 2026-12-16: aethon-dl took 28,599 of the
         account's 33,220 Worker requests, at a flat ~1,400 an hour right through the night, which is
         steady polling and not our CI. A hundred apps asking one question in a minute should cost one
         request, not a hundred. A caller that must see its own write passes ?refresh=1 and gets no-store,
         which is stated at each of those call sites rather than guessed here.
         RAISED TO 900 SECONDS on 2026-12-19, on a measurement rather than a hunch: 19 Dec carried 50,102
         Worker requests by 13:08Z against a 100,000 daily ceiling, aethon-dl took 95.3% of them, and the
         free plan was exhausted on 8 Dec at 17:05. Sixty seconds of edge cache on a document that changes
         a few times a day leaves almost every poll reaching this Worker. Fifteen minutes does not: the
         feed regenerates on a thirty-minute schedule, so the lag it adds is inside a window that already
         exists. A read that must not come from the cache passes ?refresh=1 - and note that a ?cb= random
         query parameter does NOT bypass this cache, because the cache key is the origin and pathname. */
      "cache-control": refusal ? "no-store" : (cacheControl || "public, max-age=30, s-maxage=900"),
      "access-control-allow-origin": "*"
    }
  });
}

// no_release = the product has no tag at all. lookup_failed = we could not ask GitHub.
// no_asset = a release exists but carries no build for this OS. Three different facts.
function missingOut(product, os, repo, prefixes, c, r) {
  if (c.failures.length && !c.list.length) {
    return jsonOut({ error: "lookup_failed", product: product, os: os, repo: repo, prefixes: prefixes, failures: c.failures }, 502);
  }
  // A tag exists and carries this platform, and the only reason it is not served is that it was never
  // published. That is a fact about the product, not a failed lookup: 404 with the tag and its state.
  // The list is every published release in the repo, so "no row for this product" is a fact about the
  // prefixes, not about list.length: 13 other products' releases sit in the same list.
  var listed = function () {
    return prefixes.some(function (pre) {
      return c.list.some(function (r) { return familyMatch(r.tag, pre); });
    });
  };
  if (c.unpublished && c.unpublished.length && !listed()) {
    var u = c.unpublished[0];
    return jsonOut({ error: "not_available", product: product, os: os, repo: repo, prefixes: prefixes, unpublished: c.unpublished,
      message: product + " has no published " + os + " build: its newest tag " + u.tag + " is a " + u.kind + ", and this route publishes neither drafts nor prereleases" }, 404);
  }
  // A read that failed is not a read that found nothing. c.feedError means the release list could not
  // be read at all - a 403, a 500, a refusal - and without this the route answered "no tag with these
  // prefixes exists" for a product whose tags nobody had managed to look at. That sentence is a
  // verdict about the product, and on 2026-12-11 it was the sentence that made a duplicate draft.
  if (c.feedError) {
    return jsonOut({ error: "lookup_failed", product: product, os: os, repo: repo, prefixes: prefixes,
      failures: c.failures, feed_error: c.feedError }, 502);
  }
  var anyTags = (c.tagCount > 0) || prefixes.some(function (pre) { return (c.counts && c.counts[pre]) > 0; });
  if (!c.failures.length && !anyTags) {
    return jsonOut({ error: "no_release", product: product, os: os, repo: repo, prefixes: prefixes, message: "no tag with these prefixes exists in " + repo }, 404);
  }
  if (r && r.sawTag) {
    /* The newest release is the one that was checked, and it has no file for this platform. That is a
       gap to report, with the version it was checked at - not a reason to go looking through older
       releases for something to hand out, which is what this route used to do at 52 upstream calls a
       request. */
    var checked = r.sawTag.rel;
    var checkedVersion = versionOf(checked, r.sawTag.prefix) || checked.tag;
    return jsonOut({ error: "no_asset", product: product, os: os, repo: repo, tag: checked.tag, version: checkedVersion,
      assets: checked.assets,
      message: product + " " + checkedVersion + " carries no " + os + " asset: the newest release of the family (" + checked.tag + ") has none, and this route does not page back through older releases to find one. A release that carries it fills this row." }, 404);
  }
  /* Nothing resolved and nothing failed, which used to leave this route answering lookup_failed with
     an empty failures list and a null feed_error - a sentence that says "we could not ask GitHub" when
     the truth was one of two other things. Measured 2026-12-15: alhayat-room answered exactly that,
     the site read it as "no build has been published yet", and a product with a published APK was
     described to its own users as unpublished.
     So say which one it is. A family whose tags the matching-refs lookup saw, but whose releases were
     not in the list this read returned, is a read that did not reach them - and it says so, with the
     families and the length of the list. A product with no tags at all was already answered above. */
  var seenFamilies = prefixes.filter(function (pre) { return (c.counts && c.counts[pre]) > 0; });
  if (seenFamilies.length) {
    return jsonOut({
      error: "lookup_failed",
      product: product,
      os: os,
      repo: repo,
      prefixes: prefixes,
      families_seen: seenFamilies,
      list_length: (c.list || []).length,
      failures: c.failures,
      feed_error: c.feedError,
      message: "the tag families " + seenFamilies.join(", ") + " exist in " + repo + ", and no release carrying them was in the " + (c.list || []).length + " release(s) this route read. So this is a read that did not reach them, not a product without a build: retry, or ask again with ?refresh=1."
    }, 502);
  }
  return jsonOut({ error: "lookup_failed", product: product, os: os, repo: repo, prefixes: prefixes, failures: c.failures, feed_error: c.feedError }, 502);
}

function rowFor(origin, repo, prod, pl, c) {
  var retired = retiredFor(prod, pl);
  if (retired) return { error: "no_asset", retired: true, message: retired };
  var prefixes = prefixesFor(PRODUCTS[prod], pl);
  if (!prefixes) return null;
  // A refusal is not a verdict. If any part of this product's read failed, the row may not answer
  // "no_release": the release it is looking for may be on the page that could not be fetched, and a
  // 403 rendered as "no release" is how a duplicate draft gets made (2026-12-11). The whole-list case
  // was already refused; a partly-read list was not, and it is the same lie with better manners.
  if (c.feedError || c.failures.length) {
    return { error: "lookup_failed", failures: c.failures, feed_error: c.feedError || null };
  }
  // counts[pre] counts every tag the prefix has, published or not, so it cannot answer "is there a
  // published row for this product". The published list can.
  var haveTag = prefixes.some(function (pre) {
    return c.list.some(function (r) { return familyMatch(r.tag, pre); });
  });
  if (!haveTag && c.unpublished && c.unpublished.length) {
    return { error: "not_available", unpublished: c.unpublished,
      message: prod + " has no published " + pl + " build: its newest tag " + c.unpublished[0].tag + " is a " + c.unpublished[0].kind };
  }
  if (!haveTag) return { error: "no_release" };
  var r = resolve(c.list, prefixes, pl);
  if (!r.rel) return { error: "no_asset", tag: r.sawTag ? r.sawTag.rel.tag : null };
  if (!r.asset) return { error: "no_asset", tag: r.rel.tag };
  var url = githubAssetUrl(repo, r.rel.tag, r.asset);
  // The release the asset was chosen in has a tag, so this cannot happen today. If it ever does, the
  // row says so instead of publishing a link that names a file and no release.
  if (!url) return { error: "unbound_asset", tag: r.rel.tag || null, file: r.asset || null, message: "the release this file was chosen in has no tag, so there is no link to publish" };
  return {
    version: versionOf(r.rel, r.prefix),
    tag: r.rel.tag,
    file: r.asset,
    url: url
  };
}

// memo: one release-feed read shared by every platform in the same request. /version/<product> asks
// about all seven platforms at once, and without a shared memo each one read the feed itself, ten
// pages deep, which put the request over Cloudflare's subrequest ceiling and left holes in a 200.
// Last known good -------------------------------------------------------------------
// An upstream allowance running out is not a reason for every download on every product to stop.
// On 8 Dec it did: the worker's GitHub calls were anonymous, the hourly allowance went to zero, tag
// lookups answered 403, and /latest/<product>/<os> answered 502 for every product at once. So each
// route keeps its last complete answer in the edge cache for a week. When the feed or a tag lookup
// fails, that answer is served with a 30-second TTL and a stale flag naming what could not be read.
// A 5xx is kept for the one case where nothing was ever cached, where "unknown" is the truth.
function lgKey(scope, id) {
  return "https://dl.edge-cache/" + CACHE_VERSION + "/lastgood/" + scope + "/" + encodeURIComponent(id);
}
function writeLastGood(env, scope, id, body) {
  var c = edgeCache();
  if (!c) { noteLastGoodMiss(env, scope, id, "no cache binding"); return Promise.resolve(); }
  var copy = Object.assign({}, body, { saved_at: new Date().toISOString() });
  return c.put(lgKey(scope, id), new Response(JSON.stringify(copy), { headers: { "content-type": "application/json", "cache-control": "public, max-age=604800" } }))
    .catch(function (e) { noteLastGoodMiss(env, scope, id, String((e && e.message) || e)); });
}

// A write that fails used to be swallowed, which meant a route could answer for a week with nothing
// behind it and nobody knew until the day the feed went down and the fallback was not there. The
// failure is now a log line and a data point, so "how many answers today had no last-known-good
// behind them" is a question the dataset can answer instead of a silence.
function noteLastGoodMiss(env, scope, id, why) {
  try { console.warn("last-known-good write failed: scope=" + scope + " id=" + id + " why=" + String(why).slice(0, 120)); } catch (e) {}
  try {
    var a = env && env.DL_ANALYTICS;
    if (a && typeof a.writeDataPoint === "function") {
      a.writeDataPoint({ indexes: ["/lastgood"], blobs: ["/lastgood", scope, String(id).slice(0, 60), String(why).slice(0, 120)] });
    }
  } catch (e) {}
}
function readLastGood(scope, id) {
  var c = edgeCache();
  if (!c) return Promise.resolve(null);
  return c.match(lgKey(scope, id)).then(function (hit) { return hit ? hit.json() : null; }).catch(function () { return null; });
}
function staleJson(body, why) {
  // A cached answer is only served if every download it names still names its release. A name alone is
  // not a selection, and the cache is where such a URL would outlive the fix that stopped writing it.
  var unbound = unboundUrlIn(body);
  if (unbound) {
    return jsonOut({
      error: "ambiguous_asset_name",
      url: unbound,
      message: "The last complete answer names a file without the release that carries it (" + unbound + "), and a file name is not a selection: two releases can carry the same name with different bytes. This worker will not guess which one was meant, so this answer is refused rather than served stale. Name the tag."
    }, 409);
  }
  var out = Object.assign({}, body, { stale: true, stale_reason: why });
  var r = jsonOut(out, 200);
  r.headers.set("cache-control", "public, max-age=30");
  r.headers.set("x-dl-stale", "1");
  return r;
}

/* The newest-tag cross-check gets a bounded wait, because it is a cross-check and the answer is not.
   Measured 2026-12-19: a cold /version spent 14.63s in TTFB while the same route answered in 0.077s warm -
   the cold invocation paying the release-list read, whose own ceiling is 8000ms. A person's first click is
   the one reading that matters, and it was the one paying for a check that cannot change the answer: the
   document states the version this route serves, and the cross-check only decides whether to ADD
   document_behind. So the row is served on the document's word, and the check gets 400ms to say otherwise;
   past that the answer goes out marked cross_check "not_answered" - the same version, with the absence said
   out loud instead of a document_behind:false nobody verified - and the read keeps running so the next
   caller in this location finds it cached. */
var CROSS_CHECK_BUDGET_MS = 400;
var BOUNDED_TIMEOUT = { bounded_timeout: true };
function bounded(p, ms) {
  var t;
  var timer = new Promise(function (resolve) {
    t = setTimeout(function () { resolve(BOUNDED_TIMEOUT); }, ms);
  });
  return Promise.race([p, timer]).then(
    function (v) { try { clearTimeout(t); } catch (e) {} return v; },
    function (e) { try { clearTimeout(t); } catch (e) {} throw e; }
  );
}

/* Timing for one read, only when a caller asked for it with ?trace=1.
   Written because two numbers that sum to an observed wait are still a coincidence until the log says
   which read spent them: 14.63s of TTFB on a cold /version fitted two 8-second ceilings exactly, and a
   fit is not a cause. The array lives on env for the one invocation and rides back on the response body,
   so a cold invocation names each read, its duration and whether it answered, failed or threw. It costs
   nothing when nobody asks: no trace array, no wrapper. */
function traced(env, name, p) {
  if (!env || !env.__trace) return p;
  var t0 = Date.now();
  return p.then(
    function (v) {
      env.__trace.push({ read: name, ms: Date.now() - t0, outcome: v && v.ok === false ? "failed" : "ok" });
      return v;
    },
    function (e) {
      env.__trace.push({ read: name, ms: Date.now() - t0, outcome: "threw: " + String((e && e.message) || e) });
      throw e;
    }
  );
}

/* A PLATFORM THIS PRODUCT DOES NOT BUILD, EXPLAINED BY THE DOCUMENT INSTEAD OF BY A SENTENCE IN THIS FILE.

   /version and /latest answer a withheld row with the generation's own words - the state, the code, the
   kind and the reason - because the generation is where "this platform is a decision, not a gap" is
   recorded. /dl answered the same route with a sentence assembled here ("almahdy has no web build."),
   which is a second, poorer account of the same fact: it drops the reason and it reads like work we have
   not done. Measured 2026-12-21: the /latest/<product>/<os> splat on the static host lands on /dl, so a
   person following a withheld platform's link got this file's sentence and the generation's reason was
   thrown away one hop before it reached them.

   It repeats the document; it never invents a reason. A row the document does not carry still gets the
   sentence below, unchanged, because "no row" and "we do not offer this, and here is why" are different
   answers and only the generation can tell them apart. */
function withheldFromRead(docRead, key, os, repo) {
  try {
    var r = latestFromDocument(docRead, key, os, repo);
    if (r && r.status === 404 && r.body && (r.body.state || r.body.unavailable)) return r.body;
    return null;
  } catch (e) { return null; }
}
async function withheldFromDocument(env, key, os, repo) {
  try {
    return withheldFromRead(await documentRows(env, false), key, os, repo);
  } catch (e) { return null; }
}

/* A CELL THE GENERATION WITHHELD IS NOT OFFERED, WHATEVER RELEASES SIT BEHIND IT.

   Measured 2026-12-21, the hour after DATUM TV Android was withdrawn: versions.json carried the withheld
   reason, the page carried it and the static /version/<p>/<os> document carried it - and
   /dl/datum-tv/android still answered 302 to DATUM-TV-1.0.6.apk, because this route only asked the
   document when the product had no tag family at all. A tag family is what the releases walk needs; the
   document is what says whether the thing is offered. A withdrawal that exists only in a document is not
   a withdrawal, and the person it fails to protect is the one who already has the link.

   So the document is asked first, for every cell, and a withheld answer is returned as it stands. A cell
   the document carries a build for falls through to the releases walk unchanged, so nothing else moves.
   The document read is the same edge-cached copy the other routes use, not an extra request per call. */
/* A MISS IN THE DOCUMENT IS RECORDED, NOT PAGINATED.

   Measured 2026-12-23 from the account's own request table: 44,015 GitHub GraphQL requests in a day, 42,210
   of them abandoned at the eight-second ceiling, and 36,998 504s on one cache key. The caller was this
   worker, and the route that paid was /version: when the document did not carry a row, or could not be
   read, the request walked the release list - up to sixty pages, each with its own eight-second ceiling -
   inside a request that wanted one row. The edge gave up before the walk did, so the caller got a 504 and
   GitHub got a closed connection.

   The document carries the tag for every product and platform; that is what it is for, and the job that
   writes it is the one that reads the release list. So a row the document does not answer is a fact to
   report, not work to do here.

   WHICH CALLERS MAY BE ANSWERED STALE IS THE 2026-12-15 RULE, and it splits them. A download route that
   answers with an old link is honest - the link still works and the person still gets the file - so it
   serves the last complete answer this location holds with its age on it. An update check may not: a stale
   "you are current" is a lie with a cost, because the person stops looking for an update they needed, so
   /version refuses with the reason named (document_missing, and which of the two happened) rather than
   answering from an old row. serveStale is that distinction, and it is the caller's to state. */
function documentMiss(env, product, os, repo, why, serveStale) {
  var refusal = {
    error: "document_missing",
    product: product,
    os: os,
    repo: repo,
    reason: why,
    message: "The generated document does not answer this row (" + why + "), and this route answers from the document. A miss is recorded rather than filled by walking the release list inside a request: the walk belongs to the job that writes the document. This is not a statement that nothing is published."
  };
  if (!serveStale) return Promise.resolve(jsonOut(refusal, 404));
  return readLastGood("os", product + "/" + os).then(function (lg) {
    if (lg) {
      var ageS = lg.saved_at ? Math.max(0, Math.round((Date.now() - Date.parse(lg.saved_at)) / 1000)) : null;
      var body = Object.assign({}, lg, {
        age_seconds: ageS,
        document_miss: why,
        document_miss_note: "the generated document does not answer this row (" + why + "), so this is the last complete answer this location holds" + (ageS === null ? "" : ", " + ageS + " seconds old") + ". It is served stale and says so rather than spending the request walking the release list."
      });
      return staleJson(body, "the document does not answer this row (" + why + "); serving the last complete answer");
    }
    return jsonOut(refusal, 404);
  });
}

async function describe(product, os, env, origin, refresh, memo, light, updateCheck) {
  var key = canonical(product);
  /* ONE READ OF THE DOCUMENT PER REQUEST. This used to read it here and again inside
     describeFromReleases: two reads of the same cache key, and on a location whose copy had just expired
     two reads of the origin for one answer. The read is taken once and handed down. */
  var preRead = null;
  if (PRODUCTS[key] && !retiredFor(key, os)) {
    preRead = await documentRows(env, false);
    var withheld = withheldFromRead(preRead, key, os, repoFor(key, os));
    if (withheld) return jsonOut(withheld, 404);
  }
  return describeFromReleases(product, os, env, origin, refresh, memo, light, updateCheck, preRead);
}

function describeFromReleases(product, os, env, origin, refresh, memo, light, updateCheck, preRead) {
  var key = canonical(product);
  var p = PRODUCTS[key];
  if (!p) return Promise.resolve(jsonOut({ error: "unknown_product", product: product, products: productNames() }, 404));
  var retired = retiredFor(key, os);
  if (retired) {
    return Promise.resolve(jsonOut({ error: "no_asset", product: product, os: os, retired: true, message: retired }, 404));
  }
  var prefixes = prefixesFor(p, os);
  /* No usable prefix means this product does not build this platform: the table carries null for a desk or
     linux route it has no tag family for, and an array of them for a route it does. `!prefixes.some(Boolean)`
     is the same question asked of both shapes - before it, only a missing entry reached this branch and a
     null one fell into the releases walk, which is why /dl/almahdy/windows answered 502 on a cold cache
     instead of the reason the generation had already recorded for it. */
  if (!prefixes || !prefixes.some(Boolean)) {
    return withheldFromDocument(env, key, os, repoFor(key, os)).then(function (body) {
      return jsonOut(body || { error: "not_available", product: product, os: os, message: noBuildMessage(key, os) }, 404);
    });
  }
  var repo = repoFor(key, os);
  // light: resolve from the feed alone, without the per-platform walk that follows a tag out of the
  // feed. The aggregate route asks about seven platforms in one request and the walk is what pushed
  // it past the subrequest ceiling.
  /* The document first, and an answer that cannot disagree with /versions.json because it is the same
     data. Measured 2026-12-12: the document carries all fifteen products it lists, including every one
     this worker knows, so the walk below is not covering a gap today - it covers a product the document
     stops listing, and a row the document is behind on.

     Why the guard below is not redundant: this route is an update check, and a stale answer here is the
     one kind of lag that does real damage, because it is silent and the person acts on it. Anywhere else
     ninety minutes behind is ninety minutes behind; here it tells someone they are current while a newer
     build is published, and nothing about the answer looks wrong. That is why the document is trusted
     only while it names the newest tag the family has, and why a fallback that reads the tags themselves
     is kept rather than deleted as an optimisation nobody needed. */
  if (light) {
    return traced(env, "document", preRead ? Promise.resolve(preRead) : documentRows(env, refresh)).then(function (read) {
      var row = read.ok ? rowFromDocument(read.doc, key, os, repo) : null;
      if (row) return jsonOut(Object.assign({}, row, documentStaleness(read.doc), { cross_check: "not_run", cross_check_note: "this route answers the row the feed serves; the release list is read by the generator that writes the document, not by a request" }), 200);
      return documentMiss(env, product, os, repo, read.ok ? "walk_document_missing" : "walk_document_unreadable", !updateCheck);
    });
  }
  return traced(env, "document", preRead ? Promise.resolve(preRead) : documentRows(env, refresh)).then(function (read) {
    var row = read.ok ? rowFromDocument(read.doc, key, os, repo) : null;
    if (!row) {
      /* Which of the two happened is in the answer, because they are different problems: a document that
         cannot be read is an outage to fix, and a document that does not carry the product is a gap to
         fill. Both used to look like the same silence. */
      var why = read.ok ? "walk_document_missing" : "walk_document_unreadable";
      return documentMiss(env, product, os, repo, why, !updateCheck);
    }
    /* THE SECOND OPINION IS NOT TAKEN ON THE REQUEST PATH ANY MORE. This route used to ask GitHub for the
       family's newest tag on every /version request, bounded at 400 ms, to annotate whether the document was
       behind. It never changed the version served - the answer was always the feed's row - and it cost a
       GitHub read per request that outlived the response, because the bound ends the waiting and not the
       fetch. Measured 2026-12-23 from the account's own request table: 9,217 requests to
       /version/<product>[/<os>] answered 504 at the edge in 14.8 hours while named callers got 302s and 200s
       from the same paths, and that read is the only unbounded work in the route. The generator already
       reads the release list when it writes this document, and its disagreement machinery is what closes a
       lag; the door's job is to answer the row the feed serves, fast.
       What is lost is the annotation, not an answer: document_behind, observed_tag and observed_version are
       absent rather than false, and cross_check says which copy answered and why the check was not run. An
       updater is never told about a build the feed does not serve, before or after this change. */
    /* The freshness of the document travels ON the row, from the same function the aggregate asks, so the
       two answers cannot disagree about what stale means. This route does NOT refuse on a stale document:
       an updater needs a row to act on, and a 503 here is indistinguishable from a broken route - which is
       exactly how door-retry was written to read it. The row says stale: true and the client decides. */
    row = Object.assign({}, row, documentStaleness(read.doc), {
      cross_check: "not_run",
      cross_check_note: "the newest-tag cross-check is not taken on this route: the generator reads the release list when it writes the document, and a GitHub read on the request path is what turned a cache hit into an edge 504 whenever GitHub was slow. This is the row the feed serves - the same row this route answered before - with the document_behind annotation absent rather than false."
    });
    var tagRead = Promise.resolve(null);
    return bounded(tagRead, CROSS_CHECK_BUDGET_MS).then(function (newest) {
      if (newest === BOUNDED_TIMEOUT) {
        /* The fallback serves the same row the document states, not a lesser one: the cross-check cannot
           change the version this route serves, it only adds the document_behind flag, so what is missing
           here is an annotation and never an answer. Saying that in the body is the difference between a
           fast answer and a silent one - an update check that guessed "you are current" would be the one
           lie this route must never tell, and cross_check "not_answered" is not that guess. */
        try {
          if (env && env.__ctx && env.__ctx.waitUntil) env.__ctx.waitUntil(Promise.resolve(tagRead).catch(function () {}));
        } catch (e) {}
        try {
          if (env && env.__trace) env.__trace.push({ read: "newest-tag", ms: CROSS_CHECK_BUDGET_MS, outcome: "not_answered" });
        } catch (e) {}
        return jsonOut(Object.assign({}, row, {
          cross_check: "not_answered",
          cross_check_note: "the release list did not answer within " + CROSS_CHECK_BUDGET_MS + "ms, so this is the row the feed serves, answered without the newest-tag cross-check. That check cannot change the version served here - it only reports whether the document is behind - so the version is unchanged; document_behind is absent rather than false."
        }), 200, refresh ? "no-store" : null);
      }
      var behind = !!(newest && newest !== row.tag && documentIsBehind(newest, row.tag, prefixes));
      if (!behind) return jsonOut(row, 200, refresh ? "no-store" : null);
      /* The document is behind the release list. This route answers the document anyway, and names the
         newer tag as OBSERVED rather than serving it.

         It used to walk the release list and answer the newer tag, on the argument that an update check
         must never tell someone they are current when they are not. That argument is right about the
         danger and wrong about the cure: an updater told about a tag the feed does not serve yet is being
         pointed at a build whose download link does not exist, or at one the door will refuse. Measured
         2026-12-13: the document said 5.87.1 for four CORTEX rows for ten minutes after 5.87.2 published,
         and /version answered 5.87.2 while /latest - which reads the document - answered 5.87.1. Two
         endpoints, two answers, and the router's own readback refused the deploy for it.

         So there is one surface of truth: the row the feed serves. The lag is a fact ON the answer
         (document_behind, observed_tag, observed_version) instead of a disagreement between endpoints, and
         the generator's disagreement machinery is what closes it - the next generation serves the newer
         row and this field disappears. */
      var observedPrefix = prefixes.filter(function (pre) { return familyMatch(newest, pre); })[0] || prefixes[0];
      var out = Object.assign({}, row, {
        document_behind: true,
        observed_tag: newest,
        observed_version: versionOf({ tag: newest }, observedPrefix) || null,
        observed_note: "the release list carries " + newest + ", which this feed does not serve yet. An updater is only told about builds it can download, so this answer is the row the feed serves; the newer tag is named as observed, not served."
      });
      return jsonOut(out, 200, refresh ? "no-store" : null);
    });
  });
}

/* The walk: enumerate the release feed and follow a tag until the platform has an asset. It costs one
   subrequest per page and per tag, so it grows with the feed, and it is now the fallback for a product
   the generated document does not carry rather than the way every answer is computed. */
function walkAnswer(env, repo, product, os, prefixes, refresh, memo, light, origin, why, lookBackTag) {
  return newestRelease(env, repo, prefixes, refresh, memo || null).then(async function (c) {
    var r = resolve(c.list, prefixes, os, lookBackTag || null);
    if (!r.rel) return missingOut(product, os, repo, prefixes, c, r);
    if (!r.asset) return jsonOut({ error: "no_asset", product: product, os: os, tag: r.rel.tag, repo: repo, assets: r.rel.assets }, 404);
    var hs = hashSource(r.rel.assets, r.asset, os, r.rel.digests);
    // The digest itself, not the address of the route that serves it. The aggregate answer stays free
    // of the fetch: it asks about seven platforms in one request and the extra subrequests are what
    // pushed it past the ceiling before, so there it carries only the address.
    var hex = hs ? (hs.kind === "digest" ? hs.hash : (light ? null : await hashHex(env, product, os, refresh))) : null;
    return jsonOut({
      product: product,
      os: os,
      version: versionOf(r.rel, r.prefix),
      tag: r.rel.tag,
      repo: repo,
      file: r.asset,
      // The tag and file come from the releases API through releases(), cached at the edge for 60s;
      // ?refresh=1 bypasses that cache and re-reads the list. What this row adds is the address of the
      // bytes, which is the release asset, so the download costs GitHub's bandwidth and not this
      // Worker's.
      url: githubAssetUrl(repo, r.rel.tag, r.asset),
      sha256: hex,
      /* THE ADDRESS CARRIES THE DIGEST, AND IT NAMES THE HOST THAT ACTUALLY HOLDS THE DOCUMENT. main's ruling,
         2026-12-24: a stable key (/sha256/<product>/<os>) can be answered by any node that still holds it, for as
         long as it holds it, and no deploy evicts it - measured 2026-12-23, /sha256/alhayat/android answered 200
         from the edge with an Age of 32,208 s against a max-age of 60 while the origin answered 404. A key that
         carries the digest cannot do that.

         The document is a STATIC OBJECT ON THE PAGES HOST (derive-downloads.mjs writes it at
         downloads/sha256/<product>/<os>/<digest>), so the address is built from DOC_ORIGIN rather than from this
         request's own origin. Naming the Worker's host here would be a document pointing at a path this Worker
         does not serve - and a client that followed it would get a 404 from the very answer that named it.
         Where the digest is not known (the light/aggregate path deliberately skips the hash) the field is null:
         a document that says it does not know is better than one that names a key nobody serves. */
      sha256_url: hs && hex ? DOC_ORIGIN + "/sha256/" + product + "/" + os + "/" + hex : null,
      sha256_source: hs ? hs.kind : "none",
      sha256_asset: hs ? hs.name : null,
      published_at: new Date(r.rel.at).toISOString(),
      assets: r.rel.assets,
      source: why || "walk"
    }, 200);
  }).catch(function (e) {
    return jsonOut({ error: "lookup_failed", product: product, os: os, repo: repo, message: String((e && e.message) || e) }, 502);
  });
}

// A filename alone does not identify an asset across releases. Never use an opaque URL in
// place of the release tag and filename, even for a cached answer.
function hasTaggedAsset(row) {
  return !!(row && typeof row.tag === "string" && row.tag.trim() &&
    typeof row.file === "string" && row.file.trim());
}

function sniffOs(request) {
  var ua = request.headers.get("user-agent") || "";
  if (/android/i.test(ua)) return "android";
  if (/iphone|ipad|ipod/i.test(ua)) return "ios";
  if (/windows/i.test(ua)) return "windows";
  if (/macintosh|mac os/i.test(ua)) return "mac";
  if (/linux|cros/i.test(ua)) return "linux";
  return "";
}


/* ---- artifacts: build outputs on our own host ------------------------------------------------
 * Why: the fleet was spending GitHub's API allowance pulling intermediate build artifacts out of
 * runs, and one shared installation limit killed runs all day. A build publishes its APK here once,
 * every consumer fetches a static URL, checks the hash, and never touches api.github.com.
 *
 * Read is public and streams like /dl does. Write needs a bearer token from repo secrets: without it
 * the answer is 401 and nothing is stored, which is the first thing the test proves.
 *
 * Keys are immutable. A run's path is never overwritten by a later run - an upload to an existing key
 * is refused with 409 rather than replaced, because "the artifact at this URL changed" is the one
 * property every consumer's hash check depends on. R2 enforces it atomically with onlyIf, so two
 * simultaneous uploads cannot both win.
 */
async function artifacts(request, env, runId, file) {
  if (!env || !env.ARTIFACTS) {
    return new Response("no artifact store is bound to this worker\n", {
      status: 503, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
    });
  }
  const key = runId + "/" + file;
  const isSha = /\.sha256$/.test(file);

  if (request.method === "GET" || request.method === "HEAD") {
    const head = await env.ARTIFACTS.head(key);
    if (!head) return new Response("no artifact at " + key + "\n", {
      status: 404, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
    });
    const h = new Headers();
    h.set("content-type", isSha ? "text/plain; charset=utf-8" : (head.httpMetadata && head.httpMetadata.contentType) || "application/octet-stream");
    if (head.size) h.set("content-length", String(head.size));
    h.set("accept-ranges", "bytes");
    h.set("etag", head.etag);
    h.set("content-disposition", "attachment; filename=\"" + file.replace(/[^A-Za-z0-9._+-]/g, "") + "\"");
    /* Immutable keys are safe to cache forever; that is the point of refusing overwrites. */
    h.set("cache-control", "public, max-age=31536000, immutable");
    if (request.method === "HEAD") return new Response(null, { status: 200, headers: h });
    const range = request.headers.get("range");
    const obj = await env.ARTIFACTS.get(key, range ? { range } : undefined);
    if (!obj) return new Response("no artifact at " + key + "\n", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
    if (range && obj.range) {
      const off = obj.range.offset || 0;
      const len = (obj.range.length != null ? obj.range.length : head.size - off);
      h.set("content-length", String(len));
      h.set("content-range", "bytes " + off + "-" + (off + len - 1) + "/" + head.size);
      return new Response(obj.body, { status: 206, headers: h });
    }
    return new Response(obj.body, { status: 200, headers: h });
  }

  if (request.method === "PUT") {
    const auth = request.headers.get("authorization") || "";
    const want = "Bearer " + String(env.ARTIFACT_TOKEN || "");
    if (!env.ARTIFACT_TOKEN || auth !== want) {
      /* No token, or a token that is not the one this worker was given: refuse, and say nothing about
         which of the two it was. */
      return new Response("an upload needs a bearer token\n", {
        status: 401, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
      });
    }
    const body = await request.arrayBuffer();
    if (!body || !body.byteLength) return new Response("an upload carries no bytes\n", { status: 400, headers: { "content-type": "text/plain; charset=utf-8" } });
    /* onlyIf makes the create-or-refuse atomic: if the key exists the put returns null and nothing is
       replaced. A later run that wants to publish different bytes must use its own run id. */
    const put = await env.ARTIFACTS.put(key, body, {
      onlyIf: { etagDoesNotMatch: "*" },
      httpMetadata: { contentType: isSha ? "text/plain; charset=utf-8" : (request.headers.get("content-type") || "application/octet-stream") },
    });
    if (!put) return new Response("an artifact already exists at " + key + ", and keys are immutable\n", {
      status: 409, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
    });
    return new Response(JSON.stringify({ key: key, size: body.byteLength, etag: put.etag }) + "\n", {
      status: 201, headers: { "content-type": "application/json", "cache-control": "no-store" },
    });
  }

  return new Response("use GET, HEAD or PUT\n", {
    status: 405, headers: { "content-type": "text/plain; charset=utf-8", allow: "GET, HEAD, PUT" },
  });
}

/* ---- the page a person gets ----------------------------------------------------------------
 *
 * /dl/<product> is the link that goes into a message: "here, take the app". Until 2026-12-15 it
 * answered that link the way it answers a client - it sniffed the user agent and redirected to a file.
 * Measured that day: a browser on Linux asking for /dl/alhayat was handed a 108 MB AppImage with no
 * page and no question, and a request that named no platform got 400 os_required, which is a JSON
 * error in the face of a person who tapped a link.
 *
 * So: a request that says it will render HTML gets this page, and a request that does not - curl, an
 * updater, a plain * / * - keeps exactly the behaviour it had. The page never starts a download by
 * itself. It names every platform the product is built for, states the version each one resolves to,
 * and puts the build for the device it is being read on at the top as a button a person taps.
 *
 * Every fact on it comes from the generated download document, through the same latestFromDocument()
 * the /latest route reads, and every link points at /latest/<product>/<os> rather than at a file this
 * page resolved. That is deliberate and it is the whole rule: this page owns markup, layout and copy,
 * the routes own what a platform resolves to. A page that worked out its own answer could disagree
 * with the button next to it, and there would be nothing to say which of the two was right.
 */
var PAGE_PLATFORMS = [
  { os: "android", label: "Android", note: "APK" },
  { os: "windows", label: "Windows", note: "installer" },
  { os: "linux", label: "Linux", note: "AppImage" },
  { os: "linux-deb", label: "Linux", note: "Debian package" },
  { os: "mac", label: "macOS", note: "Apple silicon" },
  { os: "mac-intel", label: "macOS", note: "Intel" },
  { os: "web", label: "Web", note: "browser" }
];

/* The name a person reads. The document carries a label per product, and three of them are the route
   name in lower case (nur, alhayat, ferry), so those three are named here rather than shown as they
   are filed. A product added later falls back to the document's label, then to its own name. */
/* The name and the one-line description come from the generated document, not from this file. They were
   here for a day - two products whose names a person could not tell apart needed a line each - and a copy
   of a fact inside the page is a second place for it to go wrong. The feed carries label and description
   now; this reads them and nothing else. A product with no description gets no line rather than an
   invented one, and pageLabel falls back to the product's own name so a new product still has a title. */
function pageLabel(doc, key) {
  var p = doc && doc.products && doc.products[key];
  if (p && p.label) return p.label;
  return String(key).toUpperCase();
}

function escHtml(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}

function humanSize(n) {
  var b = Number(n);
  if (!Number.isFinite(b) || b <= 0) return "";
  if (b >= 1048576) return (b / 1048576).toFixed(b >= 10485760 ? 0 : 1) + " MB";
  return Math.max(1, Math.round(b / 1024)) + " KB";
}

var PAGE_CSS = [
  ':root{color-scheme:dark}',
  '*{box-sizing:border-box}',
  'body{margin:0;background:#0b0d10;color:#e9edf3;font:16px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;-webkit-text-size-adjust:100%}',
  'main{max-width:34rem;margin:0 auto;padding:1.6rem 1.2rem 3rem}',
  'h1{font-size:1.55rem;line-height:1.2;margin:.4rem 0 .3rem;letter-spacing:-.01em}',
  '.sub{color:#98a2b0;margin:0 0 1.4rem;font-size:.95rem}',
  'a.primary{display:block;text-align:center;padding:1rem;border-radius:.8rem;background:#2f6df6;color:#fff;text-decoration:none;font-weight:600;font-size:1.05rem}',
  'a.primary small{display:block;font-weight:400;font-size:.82rem;opacity:.9;margin-top:.25rem}',
  'h2{font-size:.78rem;text-transform:uppercase;letter-spacing:.09em;color:#8b95a3;margin:2rem 0 .2rem;font-weight:600}',
  'ul{list-style:none;padding:0;margin:0}',
  'li{border-top:1px solid #1c222a}',
  'li:first-child{border-top:0}',
  'li>a.row,li>span.row{display:flex;justify-content:space-between;align-items:baseline;gap:1rem;width:100%;padding:.9rem 0;text-decoration:none}',
  'li>a.row{color:inherit}',
  'li b{font-weight:600}',
  'li em{font-style:normal;color:#8b95a3;font-size:.83rem;margin-left:.4rem}',
  'li .ver{color:#7fb0ff;white-space:nowrap}',
  'li>span.row .ver{color:#6d7885;font-size:.83rem;text-align:right;white-space:normal;max-width:62%}',
  '.note{color:#6d7885;font-size:.83rem;margin:.9rem 0 0}',
  '.what{color:#c3ccd8;margin:-.1rem 0 .6rem;font-size:.98rem}',
  '.build-status{display:block;color:#a8b6cd;padding:0 0 .55rem;font-size:.83rem}.build-status[hidden]{display:none}'
].join("\n");

function pageOut(html, status) {
  /* A page that names a version ages with the row it was built from, not longer - and a page that says "there
     is nothing here" is a refusal, so it is not aged at all. Same decision as jsonOut above, 2026-12-23 16:16. */
  const refusal = (status || 200) >= 400;
  return new Response(html, {
    status: status || 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": refusal ? "no-store" : "public, max-age=60"
    }
  });
}

function pageShell(title, body) {
  return "<!doctype html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n" +
    "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n" +
    "<title>" + escHtml(title) + "</title>\n<style>\n" + PAGE_CSS + "\n</style>\n</head>\n<body>\n<main>\n" +
    body + "\n</main>\n</body>\n</html>\n";
}

/* Why a platform has no button, in the document's own words when it has any. A row the generator
   withheld carries its reason, and a product with no builds at all carries one reason for the whole
   product; only when neither exists does this fall back to the router's own sentence. */
function whyNoBuild(doc, key, os) {
  var un = unavailableFromDocument(doc, key, os);
  if (un && un.reason) return un.reason;
  var p = doc && doc.products && doc.products[key];
  if (p && p.no_builds && p.no_builds.reason && (!p.platforms || !Object.keys(p.platforms).length)) return p.no_builds.reason;
  return noBuildMessage(key, os);
}

/* Who gets the page. The first version of this asked for Accept: text/html, which is what a browser sends
   and is not what a bare request sends: curl with no headers sends nothing, and a plain request for
   /dl/alhayat was answered 400 os_required in JSON - measured 2026-12-15 by main, opening the page as a
   stranger would. A downloads page a person cannot open is worse than no page, because the direct links
   still work and nobody notices.
   So the page is the default, and the one thing that still gets JSON is a client that says it wants JSON
   and does not say it wants HTML - a contract an updater can rely on and a browser never sends. */
function prefersJson(request) {
  var a = request.headers.get("accept") || "";
  return /application\/json/i.test(a) && !/text\/html/i.test(a);
}

async function productPage(request, env, product, refresh) {
  var key = canonical(product);
  var read = await documentRows(env, refresh);
  if (!read.ok) {
    return pageOut(pageShell("Downloads", "<h1>Downloads</h1><p class=\"sub\">The download document could not be read (" + escHtml(read.error) + "), so this page cannot say which builds are current. Try again in a minute.</p>"), 503);
  }
  if (!PRODUCTS[key]) {
    var known = Object.keys(PRODUCTS).map(function (n) {
      return "<li><a href=\"/dl/" + escHtml(n) + "\">" + escHtml(pageLabel(read.doc, n)) + "</a></li>";
    }).join("");
    return pageOut(pageShell("No such product", "<h1>No such product</h1><p class=\"sub\">Nothing here is called \"" + escHtml(product) + "\". These are the products this door serves:</p><ul>" + known + "</ul>"), 404);
  }

  var label = pageLabel(read.doc, key);
  /* A RETIRED ROW IS NOT A BUILD THIS DOOR HANDS OUT, AND IT IS NOT A MISSING BUILD EITHER.
     Measured 2026-12-23 on the live worker and on this source: /dl/alhayat printed "Android APK 2.7.14"
     and linked /latest/alhayat/android, which the same worker redirects to com.alhayat.room - a different
     program under a different package id, so a person who read the version and tapped got something else
     with no way to tell. The feed had said state: retired, retired_of: alhayat-room, door: /dl/alhayat-room/
     android the whole time. So the page reads those three fields and says where the product went, and it
     never prints the version of a build it will not serve. */
  function retiredRow(os) {
    var raw = rawRowFromDocument(read.doc, key, os);
    if (!raw || !raw.state || raw.state === "build") return null;
    var to = raw.retired_of || "";
    return {
      to: to ? pageLabel(read.doc, to) : "",
      door: raw.door || (to ? "/dl/" + to + "/" + os : "")
    };
  }

  /* A PLATFORM THE PRODUCT DOES NOT CLAIM IS NOT A ROW HERE EITHER.
     The generated page and this one are the same product shown two ways, and they disagreed: the
     generated page shows ALMAHDY as one row while this page printed seven, six of them "Not offered".
     Neither number was wrong and the pair was, so both now use one rule - a platform is a row when it
     resolves, or when the product claims it and the newest release does not carry it, which is a real
     gap and says so. A product with nothing at all keeps every row, because its reason for having
     nothing is the one thing that page has to say. */
  var rows = PAGE_PLATFORMS.map(function (pp) {
    var r = latestFromDocument(read, key, pp.os, repoFor(key, pp.os));
    var gone = retiredRow(pp.os);
    if (gone) return { pp: pp, row: null, moved: gone, why: "" };
    var row = r.status === 200 ? r.row : null;
    /* The list the generator publishes, when it published one: the same rows, in the same order, as
       the page that product's own card shows. Falling back to this Worker's release table would be a
       second opinion about which platforms a product claims, and a second opinion is how the two
       pages came to disagree in the first place. */
    var shown = read.doc.products && read.doc.products[key] && read.doc.products[key].shown_platforms;
    var claimed = Array.isArray(shown) ? shown.indexOf(pp.os) !== -1
                                       : (prefixesFor(PRODUCTS[key], pp.os) || []).length > 0;
    if (!row && !claimed) return null;
    return { pp: pp, row: row, why: row ? "" : whyNoBuild(read.doc, key, pp.os) };
  }).filter(Boolean);
  if (!rows.length) {
    rows = PAGE_PLATFORMS.map(function (pp) {
      var r = latestFromDocument(read, key, pp.os, repoFor(key, pp.os));
      var gone = retiredRow(pp.os);
      if (gone) return { pp: pp, row: null, moved: gone, why: "" };
      return { pp: pp, row: r.status === 200 ? r.row : null, why: r.status === 200 ? "" : whyNoBuild(read.doc, key, pp.os) };
    });
  }

  /* What the device reading this page is, in this worker's own words. iOS is named rather than sniffed
     away: no product here has an iOS build, and a page that shows an iPhone the Android button without
     saying so is a page that lies to the person holding it. */
  var mine = normOs(sniffOs(request));
  var primary = null;
  for (var i = 0; i < rows.length; i++) if (rows[i].pp.os === mine) primary = rows[i];

  var moved = rows.filter(function (x) { return !!x.moved; });
  var movedTo = moved.length && moved[0].moved.to ? moved[0].moved.to : "";
  var allMoved = rows.every(function (x) { return !!x.moved; });
  var anyBuild = rows.some(function (x) { return !!x.row; });
  var sub = anyBuild ? "The newest build we publish, per platform. Pick yours below."
                     : "Nothing of " + label + " is published for download yet.";
  if (movedTo) {
    sub = label + " has moved to " + movedTo + ". " + (allMoved
      ? "Nothing of " + label + " is offered for download here any more; the link below opens " + movedTo + "."
      : "The platforms below open " + movedTo + ".");
  } else if (moved.length) {
    sub = label + " is no longer offered for download here.";
  }
  if (mine === "ios") sub = label + " has no iOS build. The platforms it does build are listed below.";
  var body = "<h1>" + escHtml(label) + "</h1>";
  var described = read.doc.products && read.doc.products[key] && read.doc.products[key].description;
  if (described) body += "<p class=\"what\">" + escHtml(described) + "</p>";
  body += "<p class=\"sub\">" + escHtml(sub) + "</p>";

  if (primary && primary.row) {
    var small = [primary.row.version, humanSize(primary.row.size), primary.pp.note].filter(Boolean).join(" · ");
    body += "<a class=\"primary\" href=\"/latest/" + escHtml(key) + "/" + escHtml(primary.pp.os) + "\">Download for " +
      escHtml(primary.pp.label) + "<small>" + escHtml(small) + "</small></a>";
  }

  /* One reason, printed once. A product that builds for one platform and nothing else (STASH, Al-Mahdy)
     and a product with no release to offer at all (ORION Simulator) both end up with the same sentence on
     six or seven rows, which reads as six problems instead of one fact. When every platform that has no
     build shares one reason, that reason is stated once below the list and the rows stay plain. When the
     reasons differ, each row carries its own. */
  var distinct = [];
  rows.forEach(function (x) {
    if (x.row) return;
    var w = x.why || "Not offered";
    if (distinct.indexOf(w) === -1) distinct.push(w);
  });
  var sharedWhy = distinct.length === 1 ? distinct[0] : "";

  function statusSlot(x) {
    return '<small hidden class="build-status" data-datum-build-product="' + escHtml(key) +
      '" data-datum-build-platform="' + escHtml(x.pp.os) + '" data-datum-build-published="' +
      escHtml(x.row && x.row.version || '') + '"></small>';
  }
  var items = rows.map(function (x) {
    var name = "<b>" + escHtml(x.pp.label) + "</b>" + (x.pp.note ? "<em>" + escHtml(x.pp.note) + "</em>" : "");
    if (x.moved) {
      var said = x.moved.to ? "Moved to " + x.moved.to : "No longer offered";
      if (!x.moved.door) return "<li><span class=\"row\"><span>" + name + "</span><span class=\"ver\">" + escHtml(said) + "</span></span></li>";
      return "<li><a class=\"row\" href=\"" + escHtml(x.moved.door) + "\"><span>" + name + "</span><span class=\"ver\">" + escHtml(said) + "</span></a></li>";
    }
    if (!x.row) {
      return "<li><span class=\"row\"><span>" + name + "</span><span class=\"ver\">" +
        escHtml(sharedWhy ? "Not offered" : (x.why || "Not offered")) + "</span></span>" + statusSlot(x) + "</li>";
    }
    var tail = escHtml(x.row.version || "download") + (x === primary ? " · your device" : "");
    return "<li><a class=\"row\" href=\"/latest/" + escHtml(key) + "/" + escHtml(x.pp.os) + "\"><span>" + name + "</span><span class=\"ver\">" + tail + "</span></a>" + statusSlot(x) + "</li>";
  }).join("");

  body += "<h2>All platforms</h2><ul>" + items + "</ul>";
  if (sharedWhy) body += "<p class=\"note\">" + escHtml(sharedWhy) + "</p>";
  if (anyBuild) body += "<p class=\"sub\" style=\"margin-top:2rem\">Every link here is a direct download; nothing starts until you tap it. Files are served from our own download door.</p>";
  body += '<script defer src="/build-status.js?v=1"></script>';
  return pageOut(pageShell(label + " downloads", body));
}

// Use only a published, bound IDENT row for old updaters. The download, version and digest all
// name that same file, even if an old SENTRIX row still exists or the upstream release list moves.
async function compatibilitySelection(env, os, refresh) {
  var read = await documentRows(env, refresh);
  var st = documentStaleness(read.ok ? read.doc : null);
  if (st.stale) {
    return { status: 503, body: { error: "document_stale", product: "ident", os: os,
      generated: st.generated, staleAfter: st.staleAfter, ageSeconds: st.ageSeconds, stale: st.stale,
      message: "The IDENT download document is past its own staleAfter; no compatibility build is offered." } };
  }
  var selected = latestFromDocument(read, "ident", os, repoFor("ident", os));
  if (selected.row && !hasTaggedAsset(selected.row)) {
    return { status: 502, body: { error: "unbound_asset", product: "ident", os: os,
      message: "The IDENT compatibility row does not bind a release tag and filename." } };
  }
  return selected;
}

async function compatibilityResponse(request, env) {
  if (Date.now() >= SENTRIX_COMPAT_UNTIL) {
    return jsonOut({ error: "unknown_product", product: "sentrix", products: productNames(),
      message: "The SENTRIX compatibility route has ended. Use the IDENT route." }, 404, "no-store");
  }
  var u = new URL(request.url);
  u.pathname = u.pathname.replace(/\/sentrix(?=\/|$)/, "/ident");
  if (/^\/(?:dl\/)?version\//.test(u.pathname)) u.pathname = u.pathname.replace(/\.json$/, "");
  if (/^\/(?:dl\/)?sha256\//.test(u.pathname)) u.pathname = u.pathname.replace(/\.txt$/, "");
  var answer = await handle(new Request(u.toString(), request), env, true);
  var headers = new Headers(answer.headers);
  headers.set("x-dl-fallback-of", "ident");
  headers.set("x-dl-requested-product", "sentrix");
  headers.set("access-control-expose-headers", [headers.get("access-control-expose-headers"), "x-dl-fallback-of, x-dl-requested-product"].filter(Boolean).join(", "));
  // An edge hit under the old name could ignore the sunset or replay the previous alias response.
  headers.set("cache-control", "no-store");
  var body = answer.body;
  if ((headers.get("content-type") || "").indexOf("application/json") === 0 && body) {
    var json = await answer.json();
    body = JSON.stringify(Object.assign({}, json, { requested_product: "sentrix", fallback_of: "ident", fallback_reason: SENTRIX_COMPAT_REASON }), null, 2);
    headers.delete("content-length");
  }
  return new Response(body, { status: answer.status, statusText: answer.statusText, headers: headers });
}

async function handle(request, env, sentrixCompat) {
    var url = new URL(request.url);
    var refresh = url.searchParams.get("refresh") === "1";
    var origin = url.origin;
    // /dl/version/... and /dl/sha256/... mean the same as /version/... and /sha256/...
    var path = url.pathname.replace(/^\/dl\/(?=(?:version|sha256)\/)/, "/");

    /* /versions.json IS RETIRED ON THE WORKER'S OWN HOST. Measured 2026-12-27 19:47 EET: it answered 500
       "error code: 1101" - a Worker exception - on datum-dl.aethongroup.workers.dev while every other route on
       the same host answered (/version 200, /latest 302, /dl 302, / 302). Nothing in this repository reads the
       document from that host: all seven consumers - ask-feed-rebuild.sh, deploy-prism.sh, latest-freshness.mjs,
       page-version-check.py, publish-web-release.mjs, served-bytes.mjs and shortlink/index.html - read
       https://datum-dl.pages.dev/versions.json. A 500 on a route nobody calls reads as an outage to anyone who
       probes it; a 410 that names the document reads as a decision. main's call, 2026-12-27 19:49: retire it.
       The canonical document is untouched and still served by the pages host. */
    if (/^\/(?:document\/)?versions\.json$/.test(path) && /\.workers\.dev$/.test(url.hostname)) {
      return jsonOut({
        retired: true,
        why: "/versions.json is served by the pages host, not by the Worker's own host",
        document: "https://datum-dl.pages.dev/versions.json",
        since: "2026-12-27"
      }, 410, "no-store");
    }

    if (path === '/build-status.js' && (request.method === 'GET' || request.method === 'HEAD')) {
      return new Response(request.method === 'HEAD' ? null : BUILD_STATUS_CLIENT_JS, {
        headers: {'content-type':'application/javascript; charset=utf-8', 'cache-control':'public, max-age=300'},
      });
    }
    if (path === '/build-status/write') {
      return writeBuildLease(request, env, p => typeof p === 'string' && Object.hasOwn(PRODUCTS,p) && canonical(p) === p);
    }
    const compactBuildState = path === '/build-status.json';
    const expandedBuildState = /^\/(?:document\/)?versions\.json$/.test(path) && url.searchParams.get('include') === 'build-status';
    if (compactBuildState || expandedBuildState) {
      if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null,{status:405,headers:{allow:'GET, HEAD'}});
      const releaseDoc = await documentRows(env,refresh);
      if (!releaseDoc.ok) return jsonOut({error:'document_unreadable'},503,'no-store');
      /* THE DOCUMENT FIRST, THE OBJECT ONLY WHEN THE DOCUMENT CANNOT ANSWER.
         Measured 2026-12-27: the account's Durable Objects daily free limit was reached at 16:36Z and every
         DO-backed read answered 503 - while the download page's client polls this route every 35 seconds per
         visible tab, so the allowance was spent by attention rather than by builds. The generation now reads
         the registry once and writes it into versions.json (derive-downloads.mjs); this route serves that
         snapshot while it is fresh, and falls back to the object when the document carries none, or one older
         than the lease bound can explain. A page view then costs no Durable Object read at all, and the
         answer says which side it came from in x-build-status-source so the difference is measurable rather
         than argued. */
      const snap = releaseDoc.doc && releaseDoc.doc.build_status;
      const snapAge = snap && snap.verified === true && snap.observedAt ? Date.now() - Date.parse(snap.observedAt) : Infinity;
      const fromDocument = Number.isFinite(snapAge) && snapAge <= BUILD_SNAPSHOT_MAX_AGE_MS;
      const status = fromDocument
        ? { schema: 1, verified: true, observedAt: snap.observedAt, products: snap.products || {} }
        : buildStates(releaseDoc.doc, await readBuildLeases(env));
      const source = fromDocument ? 'document' : 'object';
      if (expandedBuildState) return jsonOut({...releaseDoc.doc, buildStatus:status},200,'no-store');
      const out = jsonOut(status, status.verified ? 200 : 503, 'no-store');
      const h = new Headers(out.headers);
      h.set('x-build-status-source', source);
      return new Response(out.body, {status: out.status, statusText: out.statusText, headers: h});
    }

    /* Build artifacts, published once by a run and read by whoever needs them. Before the router,
       because /artifacts is not a product route and must never be resolved as one. */
    var am = url.pathname.match(/^\/artifacts\/([A-Za-z0-9._-]{1,80})\/([A-Za-z0-9._+-]{1,160})$/);
    if (am) return artifacts(request, env, am[1], am[2]);

    var vm = path.match(/^\/version\/([a-z0-9-]+)\/?([a-z0-9-]*)$/);
    if (vm) {
      var product = vm[1].toLowerCase();
      var os = normOs(vm[2]);
      // An os this worker does not route is not a platform that happens to have no build. Left to
      // describe(), "banana" came back as no_asset with a real tag and a list of its assets, which
      // reads as "there is a 1.9.48 release, it just carries nothing for banana" - a fact about the
      // release when the truth is that the request named nothing this worker serves. /latest and
      // /sha256 already refuse this way, and naming the platforms that do exist is the useful half
      // of the answer: /version/lucid/banana answered a question nobody could act on.
      if (os && PLATFORMS.indexOf(os) === -1) {
        return jsonOut({ error: "unknown_os", product: product, os: os, platforms: PLATFORMS, message: "There is no " + os + " build. The platforms this worker answers for are " + PLATFORMS.join(", ") + "." }, 404);
      }
      if (!os) {
        var p = PRODUCTS[product];
        if (!p) return jsonOut({ error: "unknown_product", product, products: productNames() }, 404);
        /* Answer from the same document the per-platform route answers from.

           The aggregate used to walk the release feed with light=true, which reads the FIRST page and
           nothing else, so any product whose newest release had fallen off that page came back
           lookup_failed - and lookup_failed says the feed could not be read, which was false. Measured
           2026-12-13: /version/forge listed all seven platforms as failed while /version/forge/<os>
           answered 200 with the right version for every one of them, and the 503 made a healthy fleet
           look like an outage to anyone reading it.

           One document read, one answer, and the answer cannot disagree with the site because the
           document is what the site shows. `generated` travels with it so a caller can see how old the
           answer is; `absent` names the platforms this product does not offer, which is a fact about the
           product rather than a failure; and past the document's own staleAfter this refuses instead of
           answering, because an update check told it is current on a document the generator says is too
           old is the one lie this route must never tell. */
        var read = await documentRows(env, refresh);
        if (!read.ok) {
          return jsonOut({
            error: "document_unreadable",
            product: product,
            /* THE PRODUCT'S DEFAULT REPOSITORY, ON PURPOSE. This field describes the product, not a
               platform: the per-platform rows below are built with repoFor(product, pl). A product whose
               packages live in two repositories has no single repo, and naming the default here says
               "this is where the product lives", which is what the field means. */
            repo: repoFor(product),
            message: "the download document could not be read (" + read.error + "), so this is not an answer about what " + product + " has. Retry."
          }, 503);
        }
        var docOut = {}, absent = [];
        PLATFORMS.forEach(function (pl) {
          var row = rowFromDocument(read.doc, product, pl, repoFor(product, pl));
          if (row && (!sentrixCompat || hasTaggedAsset(row))) docOut[pl] = row; else absent.push(pl);
        });
        var st = documentStaleness(read.doc);
        if (st.stale) {
          return jsonOut({
            error: "document_stale",
            product: product,
            repo: repoFor(product),
            generated: st.generated,
            staleAfter: st.staleAfter,
            ageSeconds: st.ageSeconds,
            stale: st.stale,
            platforms: docOut,
            message: "the download document was generated at " + (st.generated || "an unknown time") + " and is past its own staleAfter, so it is not an answer about the newest build. Retry."
          }, 503);
        }
        var docBody = {
          product: product,
          repo: repoFor(product),
          generated: st.generated,
          staleAfter: st.staleAfter,
          ageSeconds: st.ageSeconds,
          stale: st.stale,
          platforms: docOut,
          absent: absent,
          source: "versions.json"
        };
        await writeLastGood(env, "product", product, docBody);
        return jsonOut(docBody, 200);
      }
      if (sentrixCompat) {
        var selection = await compatibilitySelection(env, os, refresh);
        return jsonOut(selection.row || selection.body, selection.status);
      }
      var one = await bounded(describe(product, os, env, origin, refresh, undefined, false, true), VERSION_ANSWER_BUDGET_MS);
      if (one === BOUNDED_TIMEOUT) {
        /* AN UPDATE CHECK THAT COULD NOT BE MADE SAYS SO. It is not answered from the last complete copy:
           that rule is 2026-12-15 and it is written a few lines below, and a stale "you are current" is
           the one wrong answer this route may not give. What it may not do either is hang until the edge
           returns a bare 504 with no body, which is what happened 5,908 times on 2026-12-24 while the
           origin was saturated. So it answers 503 with the reason named. */
        return jsonOut({
          error: "could_not_check",
          product: product,
          os: os,
          repo: repoFor(product, os),
          answer_deadline_ms: VERSION_ANSWER_BUDGET_MS,
          message: "the download feed could not be read within " + VERSION_ANSWER_BUDGET_MS + "ms, so this is not an answer about what " + product + " has for " + os + ". An update check that guessed here would tell an app it is current when it may not be; retry."
        }, 503);
      }
      var oneJson = null;
      try { oneJson = await one.clone().json(); } catch (e) { oneJson = null; }
      if (oneJson && oneJson.error === "lookup_failed") {
        /* An update check is the one route where a stale answer is a lie with a cost: told "you are on
           the newest" from a week-old copy, an app never offers the fix and the person never gets it. So
           this route refuses rather than serving the last complete answer it holds - the download page
           and /dl/versions, where a person can read a timestamp and judge for themselves, are the routes
           that serve last-good stale. The refusal is a state of its own and not a verdict about the
           product: could_not_check says the read failed, and no_cached_copy says whether a copy existed
           and was withheld, so a reader is never left guessing which of the two happened.
           Measured 2026-12-15: three router deploys in thirty minutes answered 500 - from a test stub
           that had no answer for the endpoint the worker had started calling - and the page read the
           resulting refusal as "nothing has been published" about a product with a published APK. */
        var held = await readLastGood("os", product + "/" + os);
        return jsonOut({
          error: "could_not_check",
          product: product,
          os: os,
          repo: repoFor(product, os),
          no_cached_copy: !(held && held.version),
          message: (oneJson.message && String(oneJson.message)) || ("the release feed could not be read, so this is not an answer about what " + product + " has for " + os + ". An update check that guessed here would tell an app it is current when it may not be; retry."),
          detail: oneJson
        }, 503);
      }
      if (one.ok && oneJson && oneJson.version) await writeLastGood(env, "os", product + "/" + os, oneJson);
      /* The retired product answers as itself, and says so beside the fields its installed copies read. */
      var rr = retiredRedirect(product);
      if (rr && one.ok && oneJson) {
        /* ONE SCHEMA FOR A RETIRED ROW, AND THIS IS THE THIRD PLACE IT WAS SPELLED. main's decision,
           2026-12-26 21:20: the pages host answered state/available/a successor PATH, rowFromDocument
           answered retired/retired_of/a successor OBJECT, and this branch decorated the pages answer with
           its own hand-written sentence and a successor built from the request origin - three shapes for one
           row. The document now carries the union (tools/release/route-answer.mjs) and this branch adds only
           what an installed client reads, taking the sentence and the successor from the document whenever
           it has them, so the two hosts answer the same object. The constants are the document's own, not
           the request's origin, for the same reason. */
        oneJson.state = oneJson.state || "retired";
        oneJson.retired = true;
        oneJson.available = false;
        oneJson.retired_of = oneJson.retired_of || rr.to;
        oneJson.retired_message = oneJson.retired_message || rr.message;
        oneJson.successor = (oneJson.successor && typeof oneJson.successor === "object") ? oneJson.successor : {
          product: rr.to,
          download: PUBLIC_BASE + "/dl/" + rr.to + (os ? "/" + os : ""),
          version: PUBLIC_BASE + "/version/" + rr.to + (os ? "/" + os : "")
        };
        return jsonOut(oneJson, 200);
      }
      return one;
    }

    /* THE DOCUMENT'S OWN ADDRESS, WHICH THIS SOURCE DID NOT ANSWER. Measured 2026-12-23 by asking both
       programs the same 593 paths: the live worker answers /versions.json and /document/versions.json with
       200, and this source answered both with bad_path - so a deploy of this source would have removed the
       route every updater and the page read the document from, while the literal comparison between the two
       programs reported no route-shaped literal missing on either side. PARITY.md lists these two among the
       routes "the readable source does not have"; it was right, and nothing had measured it. The table built
       below IS that document, so the route answers with the same bytes it already produces. */
    var dvm = path.match(/^\/dl\/versions(?:\.json)?\/?$/) || path.match(/^\/(?:document\/)?versions\.json$/);
    if (dvm) {
      var allProducts = Object.keys(PRODUCTS);
      var table = {};
      var lists = {};
      var problems = [];
      var diag = [];
      var feedMemo = {};
      for (var pi = 0; pi < allProducts.length; pi++) {
        var prod = allProducts[pi];
        var cfg = PRODUCTS[prod];
        if (cfg.hidden) continue;
        var allPre = [];
        ["desk", "mac", "android", "web"].forEach(function (k) {
          (cfg[k] || []).forEach(function (x) { if (allPre.indexOf(x) === -1) allPre.push(x); });
        });
        if (!allPre.length) { table[prod] = null; continue; }
        // No fillChain here, on purpose, and do not add one back: the table is a snapshot built from
        // the feed, and asking every product to chase a missing platform through tag lookups is what
        // pushed this route past the fifty-subrequest ceiling and made it answer 500 to every client
        // that asked, ORION's shipped update check included. A platform with no build in the feed is
        // reported as such; the per-platform routes (/version/<product>/<os>) still do the thorough
        // walk for that one answer. tests/dl-subrequest-budget.mjs asserts the count stays under 30.
        /* ONE CANDIDATE LIST PER REPOSITORY THE PRODUCT'S PLATFORMS LIVE IN, not one per product. The list
           was built from repoFor(prod) - the product's default repository - and every platform's row was
           then judged against it, so a platform whose packages live in a second repository was resolved
           against a list that cannot name its tags. Measured 2027-01-01: MAJLIS's Android APK publishes
           from aethon-desktop while the default is majlis-desktop, so this route could not see
           majlis-rooms-v1.2.3 at all. A product with one repository still builds exactly one list, which
           is why the subrequest budget is unchanged for every product but MAJLIS. */
        var prodRepos = [];
        for (var prj = 0; prj < PLATFORMS.length; prj++) {
          var pr = repoFor(prod, PLATFORMS[prj]);
          if (prodRepos.indexOf(pr) === -1) prodRepos.push(pr);
        }
        var listByRepo = {};
        for (var pri = 0; pri < prodRepos.length; pri++) {
          var cl = await candidateList(env, prodRepos[pri], allPre, refresh, feedMemo, null);
          listByRepo[prodRepos[pri]] = cl;
          if (cl.failures.length) problems.push({ product: prod, repo: prodRepos[pri], failures: cl.failures });
          if (url.searchParams.get("debug")) {
            diag.push({ product: prod, repo: prodRepos[pri], listLen: cl.list.length, tagCount: cl.tagCount, counts: cl.counts, failures: cl.failures, feedError: cl.feedError, prefixes: allPre });
          }
        }
        lists[prod] = listByRepo[prodRepos[0]].list;
        var row = {};
        for (var pli = 0; pli < PLATFORMS.length; pli++) {
          var plRepo = repoFor(prod, PLATFORMS[pli]);
          row[PLATFORMS[pli]] = rowFor(origin, plRepo, prod, PLATFORMS[pli], listByRepo[plRepo]);
        }
        table[prod] = row;
      }
      var payload = { generated: new Date().toISOString(), ok: problems.length === 0, products: table };
      // Debug only: tags that carry a build for a platform this product ships but match
      // none of its configured prefixes. A workflow that starts publishing a new prefix
      // strands its product with no error anywhere, so name it here.
      if (url.searchParams.get("debug")) {
        var stranded = [];
        var seen = {};
        // A tag belongs to whichever product's prefix matches it most specifically, so
        // cortex-full-android-v... belongs to cortex-full, not to cortex. Without this the
        // check calls every tag of a product whose name is a prefix of another product stranded.
        var prefixOwner = function (tag) {
          var best = null, bestLen = -1;
          Object.keys(PRODUCTS).forEach(function (p3) {
            ["desk", "mac", "android", "web"].forEach(function (k3) {
              (PRODUCTS[p3][k3] || []).forEach(function (pre3) {
                if (familyMatch(tag, pre3) && pre3.length > bestLen) { bestLen = pre3.length; best = p3; }
              });
            });
          });
          return best;
        };
        for (var si = 0; si < allProducts.length; si++) {
          var sp = allProducts[si];
          var cfg2 = PRODUCTS[sp];
          var pre2 = [];
          ["desk", "mac", "android", "web"].forEach(function (k) {
            (cfg2[k] || []).forEach(function (x) { if (pre2.indexOf(x) === -1) pre2.push(x); });
          });
          var ships = [];
          PLATFORMS.forEach(function (pl) {
            if (table[sp] && table[sp][pl] && table[sp][pl].version) ships.push(pl);
          });
          var rels = lists[sp] || [];
          for (var ri = 0; ri < rels.length; ri++) {
            var rel = rels[ri];
            if (!familyMatch(rel.tag, sp)) continue;
            var routed = false;
            for (var pi2 = 0; pi2 < pre2.length; pi2++) {
              if (String(rel.tag).indexOf(pre2[pi2]) === 0) { routed = true; break; }
            }
            if (routed) continue;
            var owner2 = prefixOwner(rel.tag);
            if (owner2 && owner2 !== sp) continue;
            for (var pli2 = 0; pli2 < ships.length; pli2++) {
              var a2 = bestAsset(rel.assets, ships[pli2]);
              if (!a2) continue;
              var key = sp + "|" + rel.tag + "|" + ships[pli2];
              if (seen[key]) continue;
              seen[key] = true;
              stranded.push({ product: sp, tag: rel.tag, platform: ships[pli2], file: a2, why: "tag matches none of this product's prefixes" });
            }
          }
        }
        payload.stranded_tags = stranded;
        if (stranded.length) payload.ok = false;

        // Same shape as stranded_tags: a retired platform that the newest release for its
        // product actually builds is a belief that has outlived its fact, and the route is
        // telling users "does not build" over a file that exists.
        var strandedRetired = [];
        Object.keys(RETIRED).forEach(function (rp) {
          var rels2 = lists[rp] || [];
          var newest = null;
          for (var k2 = 0; k2 < rels2.length; k2++) {
            var r2 = rels2[k2];
            var any = false;
            for (var pj = 0; pj < PLATFORMS.length; pj++) {
              if (bestAsset(r2.assets, PLATFORMS[pj])) { any = true; break; }
            }
            if (!any) {
              var rkeys = Object.keys(RETIRED[rp]);
              for (var rk = 0; rk < rkeys.length; rk++) {
                if (bestAsset(r2.assets, rkeys[rk])) { any = true; break; }
              }
            }
            if (any) { newest = r2; break; }
          }
          if (!newest) return;
          Object.keys(RETIRED[rp]).forEach(function (rpl) {
            var a3 = bestAsset(newest.assets, rpl);
            if (a3) strandedRetired.push({ product: rp, platform: rpl, tag: newest.tag, file: a3, message: RETIRED[rp][rpl] });
          });
        });
        payload.stranded_retired = strandedRetired;
        if (strandedRetired.length) payload.ok = false;
      }
      if (problems.length) payload.lookup_failures = problems;
      if (diag.length) payload.diag = diag;
      if (problems.length) {
        var tableLast = await readLastGood("table", "all");
        if (tableLast) {
          var staleTable = staleJson(tableLast, "the release feed could not be read for " + problems.map(function (p4) { return p4.product; }).join(", ") + ", so this is the last complete versions table");
          staleTable.headers.set("cache-control", refresh ? "no-store" : "public, max-age=30");
          return staleTable;
        }
      } else {
        await writeLastGood(env, "table", "all", payload);
      }
      var dvOut = jsonOut(payload, problems.length ? 502 : 200);
      dvOut.headers.set("cache-control", refresh ? "no-store" : "public, max-age=60");
      return dvOut;
    }

    var hm = path.match(/^\/sha256\/([a-z0-9-]+)\/?([a-z0-9-]*)$/);
    if (hm) {
      var hp = hm[1].toLowerCase();
      var ho = normOs(hm[2]) || sniffOs(request);
      if (PLATFORMS.indexOf(ho) === -1) {
        return jsonOut({ error: "unknown_os", product: hp, os: ho, platforms: PLATFORMS }, 404);
      }
      if (sentrixCompat) {
        var hashSelection = await compatibilitySelection(env, ho, refresh);
        if (!hashSelection.row) return jsonOut(hashSelection.body, hashSelection.status);
        var row = hashSelection.row;
        if (!hasTaggedAsset(row) || !/^[a-f0-9]{64}$/i.test(row.sha256 || "")) {
          return jsonOut({ error: "no_hash", product: "ident", os: ho, tag: row.tag, file: row.file,
            message: "The published IDENT row does not carry a bound SHA-256 for this file." }, 404);
        }
        return textOut(row.sha256.toLowerCase() + "  " + row.file + "\n", 200);
      }
      var hr = await hashLine(env, hp, ho, refresh);
      // The hash has to age with the version answer, or an updater can read the new version and verify the
      // old hash. The binary itself keeps its five minutes; this is metadata, so a minute is enough.
      try { if (hr && hr.headers) hr.headers.set("cache-control", refresh ? "no-store" : "public, max-age=60"); } catch (e) {}
      return hr;
    }

    var lm = path.match(/^\/latest\/([a-z0-9-]+)\/?([a-z0-9-]*)$/) || url.pathname.match(/^\/dl\/([a-z0-9-]+)\/?([a-z0-9-]*)$/);
    if (lm) {
      var product2 = lm[1].toLowerCase();
      /* A person asked for a page: /dl/<product> with no platform named and Accept: text/html. Answered
         before the user agent is sniffed, because sniffing is the behaviour this replaces. Anything that
         does not say it renders HTML - an updater, curl, a plain * / * - falls through to the routes
         below, unchanged: same 302, same file, same headers. Nothing in this branch resolves an asset. */
      if (!lm[2] && /^\/dl\//.test(url.pathname) && !prefersJson(request)) {
        return await productPage(request, env, product2, refresh);
      }
      var os2 = normOs(lm[2]) || sniffOs(request);
      if (os2 === "ios") {
        return jsonOut({ error: "not_available", product: product2, os: "ios", message: "No iOS build. Products: " + productNames().join(", ") }, 404);
      }
      if (!os2) {
        return jsonOut({ error: "os_required", product: product2, products: productNames(), os: PLATFORMS }, 400);
      }
      if (PLATFORMS.indexOf(os2) === -1) {
        return jsonOut({ error: "unknown_os", product: product2, os: os2, platforms: PLATFORMS }, 404);
      }
      /* /latest is the route a person taps, so it resolves the way /version does - from the router's own
         walk - and only falls back to the generated document when that walk cannot answer. The document
         is a snapshot: on 2026-12-12 /latest/ferry/linux handed out ferry-va456465 from it while
         /version/ferry/linux and /dl/ferry/linux both resolved ferry-v0.1.1 live, so one surface of
         three was reading a different source and nobody could see which. The answer now says which
         reader it used, in x-dl-source, so a disagreement is a header rather than an investigation.

         The fallback stays, and it is why this is not simply the walk: /latest is a download button, and
         a person should get the newest file we can establish - and when we cannot establish it, the
         newest one we know, rather than an error page. /version is the opposite by design: an app gets an
         honest failure rather than a wrong answer. */
      var isLatest = sentrixCompat || /^\/latest\//.test(path);
      /* WHICH WRITER CHANGES THIS ANSWER, because it is not the one everybody assumes. The document names
         the file; the walk below is a second guess. So /latest moves when the PAGE deploy publishes
         versions.json, not when the router deploy lands a new table - a router deploy can go green with
         this route unchanged, and a router deploy can fail with this route already correct. A stale
         document looks exactly like a broken router: on 2026-12-13 /latest/prism/android answered
         prism-android-v1.0.122 for 47 minutes after v1.0.124 was published, because the document row was
         withheld, not because this code was wrong - and every guard that assumed a deploy is what changes
         the answer was watching the wrong writer. If a route here disagrees with a release, read the
         document first, then this file. */
      /* /latest answers from the download document's own row, because that row names the exact file.

         It used to resolve through the walk, which matches an asset by its NAME PATTERN. That works only
         while a product never renames its assets, and on 2026-12-13 IDENT did exactly that: 2.2.33
         published IDENT-Linux-x64-2.2.33.AppImage and IDENT-Setup-2.2.33.exe where 2.2.32's were
         IDENT-Linux-x64.AppImage and IDENT-Setup.exe. The walk found no matching name in 2.2.33, fell
         back to the newest release that had one, and handed out 2.2.32 for linux, linux-deb and windows
         while /version and the document both said 2.2.33 - a person downloading got the previous build.

         Renaming an asset to carry its version is what a release should do; a router that breaks on it
         is the thing that is wrong. The document already states the file, so the pattern was a second
         guess at something already written down. The walk stays for the routes the document does not
         carry, and when it answers, x-dl-source says which of the two happened - never a silent
         fallback, because "no row" and "could not read the rows" are different problems. */
      var reader = 'router';
      var resolved;
      if (isLatest) {
        /* /latest answers from the generated document and from nothing else.

           It used to resolve through the releases walk and to replay its last complete answer when that
           walk failed. Both of those made a download link's correctness depend on a live GitHub call at
           the moment a stranger tapped it: on 2026-12-13 the token's hourly allowance ran out, the walk
           answered 403, and /latest/prism/android handed out prism-android-v1.0.124 while /version and
           the document both said 1.0.125 - a 302 naming the wrong file, which reads as success and is
           worse than a 503 that tells the reader to come back.

           The generation reads the releases, validates them and writes the row, so verification happens
           once, where a failure is a red run rather than a wrong file. This route only reads that row. */
        var latest = sentrixCompat ? await compatibilitySelection(env, os2, refresh)
          : latestFromDocument(await documentRows(env, refresh), downloadKey(product2), os2, repoFor(product2, os2));
        if (latest.row) {
          resolved = jsonOut(latest.row, 200);
          reader = 'document';
        } else {
          return jsonOut(latest.body, latest.status);
        }
      } else {
        /* The download layer resolves a retired product to its successor: a person following an old link
           gets the app that exists, while /version keeps answering for the retired family so an installed
           copy is not told to install a different app's number. */
        resolved = await describe(downloadKey(product2), os2, env, origin, refresh);
      }
      if (!isLatest && resolved.status !== 200) {
        // A failed lookup must not break an install: redirect to the last answer that was complete.
        //
        // A route that answered "nothing is published" is not a failed lookup, and replaying the last
        // complete answer there is how a build the route refuses stays reachable: on 2026-12-10 the tag
        // fallback started refusing prereleases, /version/orion-sim/windows answered 404 not_available,
        // and /latest/orion-sim/windows kept handing out orion-sim-v0.3.4 from this cache with
        // x-dl-stale: 1. The cache is for an allowance running out, not for overruling the answer.
        // Inspect a clone so the original response remains usable on a cold-cache miss. Reading the
        // response itself and then returning it is what turned tonight's rate limit into three 500s:
        // a Response whose body has been read cannot be returned.
        var whyCode = null;
        try { whyCode = (await resolved.clone().json()).error || null; } catch (e) { whyCode = null; }
        var transient = whyCode === "lookup_failed" || resolved.status === 403 || resolved.status >= 500;
        if (!transient) return resolved;
        var latestLast = await readLastGood("os", product2 + "/" + os2);
        // Only a bound answer can be replayed: the stored row must name the release and the file, or
        // the redirect would name a file with no release behind it.
        var canUseLast = hasTaggedAsset(latestLast);
        console.warn("dl_lookup_failed", product2, os2, resolved.status, canUseLast ? "stale" : "cold");
        if (canUseLast) {
          // The same one-hop rule on the stale path. The stored answer carries tag and file but not
          // repo, so the repo comes from the route the request names - product AND platform. It used to
          // come from the product alone, which is wrong for a product whose packages live in more than
          // one repository: MAJLIS's Android APK publishes from aethon-desktop while the product's
          // default is majlis-desktop, so the replay handed out a path in the wrong repository.
          // Measured 2027-01-01: /dl/majlis/android answered 302 to /gh/aethongroup/majlis-desktop/
          // majlis-rooms-v1.2.3/MAJLIS-Android-1.2.3-release.apk, which is 9 bytes of refusal.
          var staleTarget = routerUrl(url.origin, repoFor(product2, os2), latestLast.tag, latestLast.file);
          return new Response(null, { status: 302, headers: { ...REDIRECT_CORS, location: staleTarget + (url.search || ""), "cache-control": "public, max-age=30", "x-dl-stale": "1" } });
        }
        return resolved;
      }
      var body = await resolved.json();
      if (!hasTaggedAsset(body)) {
        return jsonOut({ error: "unbound_asset", product: product2, os: os2, message: "Download selection has no release tag and filename; no redirect issued." }, 502);
      }
      if (body && body.version) await writeLastGood(env, "os", product2 + "/" + os2, body);
      // Back through our own /gh path, and the reason is a rule rather than a cost.
      //
      // This line used to leave our host for github.com, on the argument that a second Worker request
      // to be told an answer this handler already had cost about 1,150 requests a day. That argument
      // was about bytes and requests; the rule is about people. /latest is the share link a person
      // taps - the one behind every "download" a visitor is handed - and a raw github.com URL in front
      // of a person is not allowed at any price. /gh answers with the bytes and supports range
      // requests (verified 2026-12-12: a 1 KiB range on a LUCID Windows build answers 206), so the
      // download a person gets is the same file, from our own name, on a route we can change without
      // anybody's saved link dying.
      //
      // The split, written down so the next reader does not have to rediscover it:
      //   person-facing (/latest, the site's rows, anything in a page)  -> our /gh path, never github
      //   client-facing (/version, fetched by an updater, never read)   -> the GitHub release asset,
      //     because /gh streams the whole file through this Worker and one in-app update of an 87 MB
      //     desktop build was 87 MB of traffic on the path that runs with nobody awake.
      // The other half of this decision lives in datum-dl-check.py, which asserts both.
      //
      // What the /gh hop costs is arithmetic, not measurement, and it is written here as arithmetic:
      // about 1,150 extra requests a day against a free tier of 100,000, so about 1.15% - one request
      // per download rather than per page view, which makes it scale with installs and not with
      // traffic. Nobody has measured this Worker's daily request count. The credential this lane holds
      // is a Pages token, and Workers analytics answers "authorization denied" to it on both
      // workersInvocationsAdaptive and workersOverviewRequestsAdaptiveGroups. A token with Workers
      // Analytics:Read on the account turns 1.15% into a measured figure; until one exists, this is
      // the arithmetic and the missing check is named rather than assumed away.
      //
      // The repo is taken from the product, not from the answer: the feed this handler reads carries
      // product, os, version, tag, file, url, size, published, sha256 and notes, and no repo at all. The
      // first version of this line required body.repo, so the condition was never true and every route
      // kept handing back the same relative /gh path the commit said it had removed - a fix that could
      // not run, reading as done.
      var latestTarget = routerUrl(url.origin, repoFor(product2, os2), body.tag, body.file);
      // The redirect must never outlive the answer it was computed from. This was a hard-coded 300 s
      // while the row it derives from is cached for 60 s, so for up to four minutes after a release
      // /latest could hand out the previous build while /version already named the new one - the
      // "the build he opened is not the app he had" complaint with a clock on it. The lifetime is
      // taken from the row's own header rather than written here, so the two cannot drift apart
      // again when one of them is changed.
      var rowCache = "public, max-age=60";
      try {
        var fromRow = resolved.headers.get("cache-control");
        if (fromRow) rowCache = fromRow;
      } catch (e) { /* a response without headers keeps the row's default */ }
      /* Freshness is explicit on every /latest answer, and it differs by host on purpose.

         The Pages host is the one a person taps a link on, and it carries a short max-age taken from the
         row's own header, so a newer build is at most that far behind.

         The router hostname is what API clients address. It answers no-store: a redirect that names a
         versioned file is heuristically cacheable when no policy arrives, and a cached one keeps pointing
         at that build after the next release. Written here on 2026-12-13 even though it is not yet
         observable - that hostname currently returns 3xx with no headers at all, while the Pages host
         returns the same answer with cache-control and CORS intact, so the loss is in front of the script.
         The day that is found, this line is already right. */
      /* 2026-12-20, ordered after a day of counting: the router hostname answered no-store, which spent one
         Worker request on every read of a redirect the edge could have answered itself - the redirect was
         made cheap (one read instead of a proxied file) and then the cache was switched off, which is the
         whole saving thrown away. The fear written above was a cached redirect outliving its release; that
         is a clock, not a reason to disable caching, and the clock is the row's own lifetime. So the router
         host now carries the same max-age as the Pages host - the row's header, 60 s when it has none - and
         an explicit ?refresh=1 still goes to no-store, because a caller asking for fresh must not be handed
         a cached answer. */
      var routerHost = /\.workers\.dev$/.test(url.hostname);
      /* THE CACHE-BUSTER IS NOT PART OF THE DOWNLOAD. Measured 2026-12-23: /latest/lucid/windows?refresh=1
         answered a Location of .../LUCID.Setup.1.10.121.exe?refresh=1 - the parameter that exists to bypass
         this worker's own cache was appended to the asset URL it redirects to, so the download URL carried a
         query nothing asked for and a CDN in front of GitHub would key a second copy of a 90 MB file on it.
         The parameters this route understands are consumed here; anything else a caller sends is forwarded,
         because a query on a download URL can be meaningful to the store behind it. */
      var forward = new URLSearchParams(url.search || "");
      forward.delete("refresh");
      forward.delete("no-cache");
      var forwardQs = forward.toString();
      /* WHICH DOCUMENT GENERATION ANSWERED, so "the link is behind" and "the link is current" can be told
         apart by the caller instead of inferred from a version number. Measured 2026-12-23: two observers
         minutes apart saw /latest/lucid/windows name 1.10.121 and 1.10.139 while /version named 1.10.139
         throughout - each colo keeps its own copy of the document, and nothing in the answer said which
         generation it came from. x-dl-source says which READER answered; this says which DOCUMENT.
         What a caller should expect: the stamp is the generation the row was read from, and a colo may
         legitimately lag by the row's own lifetime - the same max-age that travels on this redirect, 60 s
         when the row carries none - so a stamp older than that is lag, and a stamp newer than the document
         the site publishes is impossible. A caller that needs the newest answer sends ?refresh=1. */
      var docGen = "";
      try { var genRead = await documentRows(env, refresh); if (genRead && genRead.doc && genRead.doc.generated) docGen = String(genRead.doc.generated); } catch (e) { docGen = ""; }
      var headers = { ...REDIRECT_CORS, location: latestTarget + (forwardQs ? "?" + forwardQs : ""), "cache-control": refresh ? "no-store" : rowCache, "x-dl-source": reader };
      if (docGen) headers["x-dl-document-generated"] = docGen;
      return new Response(null, { status: 302, headers: headers });
    }

    // The host on its own: a person who opens it gets the download page rather than a JSON 404,
    // and it costs one redirect instead of a lookup.
    if (path === "/" || path === "") {
      return new Response(null, { status: 302, headers: { ...REDIRECT_CORS, location: "https://datum-dl.pages.dev/", "cache-control": "public, max-age=3600" } });
    }

    // A name is not a selection. /gh/<owner>/<repo>/<file> names a file and no release, and two
    // releases can carry the same file name with different bytes. This route answers the question it
    // was asked instead of turning it into a download: 409, no Location header, and the tags that
    // carry the name. It never falls back to "the newest release that has a file called that",
    // because that is the guess a person checking at 2am cannot see being made.
    var nm = path.match(/^\/gh\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/([^/]+)$/);
    if (nm) {
      var nrepo = nm[1] + "/" + nm[2];
      var nfile = decodeURIComponent(nm[3]);
      if (!ownRepo(nrepo)) {
        return jsonOut({ error: "bad_path", message: "Use /gh/<owner>/<repo>/<tag>/<file>. This worker carries no " + nrepo + "." }, 404);
      }
      var idx = null;
      try {
        idx = await nameIndex(env, nrepo, refresh);
      } catch (e) {
        idx = null;
      }
      if (!idx) {
        return jsonOut({
          error: "ambiguous_asset_name",
          file: nfile,
          message: "The release list for " + nrepo + " could not be read, so which release carries " + nfile + " is unknown. This worker will not guess: name the tag, /gh/" + nrepo + "/<tag>/" + nfile
        }, 409);
      }
      var carries = idx[nfile] || [];
      return jsonOut({
        error: carries.length > 1 ? "ambiguous_asset_name" : "asset_needs_tag",
        file: nfile,
        tags: carries,
        message: carries.length > 1
          ? nfile + " is carried by " + carries.length + " releases (" + carries.join(", ") + ") with different bytes, so the name alone does not say which file you meant. Name the tag: /gh/" + nrepo + "/<tag>/" + nfile
          : "A file name is not a release. Name the tag: /gh/" + nrepo + "/<tag>/" + nfile
      }, 409);
    }

    var m = path.match(/^\/gh\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/([^/]+)\/(.+)$/);
    if (!m) {
      return jsonOut({
        error: "bad_path",
        message: "Use /gh/<owner>/<repo>/<tag>/<file>, /latest/<product>/<os>, /version/<product>/<os> or /sha256/<product>/<os>.",
        products: productNames(),
        os: PLATFORMS
      }, 404);
    }
    var owner = m[1], repo2 = m[2], tag = m[3], asset = m[4];
    // Our own repos stream; everyone else still gets a 302. The link a client holds keeps its shape
    // and its answer - it starts the same download - whichever of the two happens.
    var full = owner + "/" + repo2;
    if (ownRepo(full)) {
      return streamAsset(request, full, tag, asset);
    }
    var target = githubAssetUrl(full, tag, asset);
    return new Response(null, {
      status: 302,
      headers: { ...REDIRECT_CORS, location: target, "cache-control": "public, max-age=300", "x-dl-redirect": "1" }
    });
}

// One line per request: route, product, user agent, country, status, duration, ASN, colo. This exists because
// aethon-dl took 4,048 requests between 01:00Z and 02:00Z on 2026-12-08 - about 1.1 a second for an
// hour, at a time nobody was awake - and no client and no cron of ours explains it. Reconstructing
// that from arithmetic after the fact was the wrong way round; the next time it happens the answer
// should already be written down.
//
// The write is best effort and never changes the response: a counter that can fail a download is
// worse than no counter. Analytics Engine writes are metered, so the binding can be dropped from
// wrangler.toml to turn it off without touching this code.
// WHAT THIS COUNTS, because it is not a total: every request to a route this router does not serve
// (an unmatched path - the shape a scanner makes) is written, and a served request is written one in
// SAMPLE. One point per request would have spent the free plan's 100,000 writes a day on a day that
// took 130,629 requests, and gone dark exactly when the unknown caller showed up. So a count from
// this dataset is "unmatched: exact, served: sampled 1 in 50", and it is not a request total.
//
// ASN and colo were added on 2026-12-09 because they were the two fields that would have identified a
// caller and neither was ever written: a US-only burst of HEAD-then-GET checks could be placed to a
// country and no further, and the answer had to be inferred from behaviour instead of read from the
// data. They sit in blob8 and blob9, which were empty, so no existing field, index or query moves.
// A country says where; an ASN and a colo say whose. Request cf.asn is the autonomous system number and
// cf.colo the three-letter Cloudflare datacentre that answered.
var SAMPLE = 50;

function countRequest(env, request, res, started) {
  var a = env && env.DL_ANALYTICS;
  if (!a || typeof a.writeDataPoint !== "function") return;
  var u = new URL(request.url);
  var seg = u.pathname.split("/").filter(Boolean);
  var first = "/" + (seg[0] || "");
  var known = { "/dl": 1, "/latest": 1, "/version": 1, "/gh": 1, "/sha256": 1, "/releases": 1 };
  var route = known[first] ? first : (seg.length ? "/other" : "/root");
  if (route !== "/other" && Math.random() * SAMPLE >= 1) return;
  var cf = request.cf || {};
  a.writeDataPoint({
    indexes: [route],
    blobs: [
      route,
      String(seg[1] || "").slice(0, 40),
      String(seg[2] || "").slice(0, 20),
      String(request.headers.get("user-agent") || "").slice(0, 120),
      String(cf.country || request.headers.get("cf-ipcountry") || "").slice(0, 4),
      String(request.method || "GET"),
      String(res && res.status),
      String(cf.asn || "").slice(0, 12),
      String(cf.colo || "").slice(0, 8),
      // The caller's address, in blob10, added 2026-12-09 at the account owner's instruction. ASN and
      // colo place a caller to a network; only the address names it. Without this the question "is the
      // /latest traffic ours or somebody else's" could only be answered by inference - and inference
      // is what produced a wrong answer once already. It is a personal identifier: it exists to
      // attribute traffic to a caller and for nothing else, and the dataset keeps a week.
      String(request.headers.get("cf-connecting-ip") || "").slice(0, 45)
    ],
    doubles: [route === "/other" ? 1 : SAMPLE, Date.now() - started]
  });
}

/* THE EDGE IS WHERE THE ALLOWANCE IS SPENT, and until 2026-12-13 nothing told it to hold anything.
   Measured that morning: /version and /versions.json answered `cache-control: public, max-age=60`, and
   a second request three seconds later came back with no cf-cache-status header at all - the response
   never entered the cache layer. max-age is an instruction to browsers; the CDN layer reads
   Cloudflare-CDN-Cache-Control. The bill for the gap is in the same morning's numbers: 45,736 Function
   invocations on this project in nine hours, about 1.33 a second, from route walks and update checks
   asking the same questions over and over.

   s-maxage is SIXTY seconds, and this paragraph said 900 until 2026-12-28. It was raised to 900 on
   2026-12-19 (95.3% of a 50,102-request day was this Worker, and sixty seconds of cache left nearly every
   poll reaching it) and taken back to sixty on 2026-12-20, for the reason written at the header itself:
   a quarter of an hour of CDN cache meant a /version answer outlived the document behind it, and the
   router served alhayat-room 1.5.49 for fourteen minutes after the document named 1.5.50. The measured
   header today is "public, s-maxage=60", and a reader who trusts this paragraph over the header will
   explain a stale answer with a cache that is not there - which is what happened when this was read on
   2026-12-28. The
   browser is still told max-age=30, so a client that polls still sees a new release quickly once the edge
   document moves; the edge is what stops paying for the poll.
   Three answers are never cached: ?refresh=1 (no-store, by design), a stale answer (x-dl-stale), and
   anything that is not a 200. A release landing inside the 60 seconds is served one generation late at
   worst, which is the same window the header has claimed since the route was written.
*/
var CDN_CACHE_ROUTES = /^\/(?:dl\/)?(?:version|sha256)\//;
var CDN_CACHE_DOC = /^\/(?:dl\/)?versions(?:\.json)?$/;
/* The edge cache that actually exists. A cache-control header on a Worker's response is a promise to a
   cache that is not in front of it: measured 2026-12-16 22:54, three reads of /version/prism/android two
   seconds apart carried no cf-cache-status and no age at all, so s-maxage on the response bought nothing
   and every asker still cost an invocation. The Cache API is the cache in front of this worker, so a
   /version answer is put there for the same short TTL the header already names. Only 200s are stored, so
   a route that is between two states is never frozen; and a caller that must see its own write passes
   ?refresh=1 (which jsonOut already answers no-store) and neither reads nor fills this cache - the same
   bypass the read-back gates already use, stated at those call sites. */
var EDGE_CACHE_ROUTE = /^\/version\/[^\/]+(\/[^\/]+)?$/;

async function edgeCached(request, ctx, env, run) {
  var url = new URL(request.url);
  if (request.method !== "GET" || !EDGE_CACHE_ROUTE.test(url.pathname)) return run();
  var refresh = url.searchParams.get("refresh") === "1" || url.searchParams.has("no-cache");
  var cache = (typeof caches !== "undefined" && caches.default) ? caches.default : null;
  if (!cache) return run();
  /* THE ANSWER MAY NOT OUTLIVE ITS MINUTE. Keyed on the path alone, an answer survived every regeneration
     of the document it was computed from: measured 2026-12-20, /version/alhayat-room/android answered
     1.5.49 for about fourteen minutes while versions.json named 1.5.50, and ?refresh=1 answered 1.5.50 at
     once. So the key carries the minute it was computed in: a new minute is a new key, and the oldest
     answer anyone can be handed is one minute old whatever the cache decides to do with its TTL.
     A key built from the document's own generation would be tighter still, and it was the first attempt -
     it cost a second document read on every request, which tests/dl-aggregate.mjs refused ("reads the
     document exactly once (read 3)"). One read per request is the property this worker is built on, so the
     bound is the clock rather than the document. */
  var key = new Request(url.origin + url.pathname + "?minute=" + Math.floor(Date.now() / 60000), { method: "GET" });
  var served = refresh ? Promise.resolve(null) : cache.match(key).catch(function () { return null; });
  return served.then(function (hit) {
    if (hit) return hit;
    return Promise.resolve(run()).then(function (res) {
      if (!refresh && res && res.status === 200 && !/no-store/.test(res.headers.get("cache-control") || "")) {
        try {
          /* Stored with the TTL this worker means, whatever the answer's own header claims to a client. */
          var h = new Headers(res.headers);
          h.set("cache-control", "public, max-age=60");
          var stored = new Response(res.clone().body, { status: res.status, statusText: res.statusText, headers: h });
          var put = cache.put(key, stored);
          if (ctx && ctx.waitUntil) ctx.waitUntil(put); else put.catch(function () {});
        } catch (e) {}
      }
      return res;
    });
  });
}

function cdnCache(path, res, method) {
  try {
    if (!res || (method !== "GET" && method !== "HEAD")) return res;
    if (res.status !== 200) return res;
    if (!CDN_CACHE_ROUTES.test(path) && !CDN_CACHE_DOC.test(path)) return res;
    if (res.headers.get("x-dl-stale")) return res;
    if (/no-store/.test(res.headers.get("cache-control") || "")) return res;
    var h = new Headers(res.headers);
    /* SIXTY SECONDS, NOT FIFTEEN MINUTES. This said s-maxage=900, so a /version answer could be served by
       the CDN for a quarter of an hour after the document behind it had moved: measured 2026-12-20, the
       router answered alhayat-room 1.5.49 for about fourteen minutes after the document named 1.5.50, while
       ?refresh=1 on the same route answered 1.5.50 at once. The comment above this function already claimed
       sixty seconds; the header was the thing that disagreed with it. */
    h.set("Cloudflare-CDN-Cache-Control", "public, s-maxage=60");
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
  } catch (e) {
    return res;
  }
}

/* THE CLOCK THAT ASKS THE WRITER TO RUN, ON A TRIGGER WE OWN.

   Measured 2027-01-02: of the last 100 feed-due runs, 95 were workflow_dispatch and 5 were schedule, and the
   five landed every six to eight hours. So the poller that exists to catch a dead generator was itself kept
   alive by somebody dispatching it by hand, and the moment nobody did, the feed sat at one generation for
   thirty-eight minutes while the document still claimed to be current. GitHub throttles a scheduler on a
   repository with this many workflows; there is nothing in the workflow file that makes it fire on time.

   This worker already fires every minute - the keep-warm cron - so the clock we control is already here. It
   reads the document the handler has just read, so the clock and the route that answers consumers read ONE
   copy, and it asks the writer to run only when that document is actually past the line.

   NO FLOOD, WITHOUT NEW STATE: it fires only when the minute is one of 0, 10, 20, 30, 40, 50. At most six
   dispatches an hour while the document is stale, none while it is fresh, and the bound is arithmetic rather
   than a stored record - a record that can go missing is how a poller quietly stops.

   A REFUSAL IS LOUD. If the token cannot dispatch, GitHub answers 403 or 404 and the row says so with the
   status: a silent failure here would be the same defect as a check that cannot read its own input. */
var FEED_DUE_MINUTES = 30;
var FEED_DUE_REPO = "aethongroup/aethon-desktop";
var FEED_DUE_WORKFLOW = "feed-due.yml";
var FEED_DUE_MINUTE_GATE = 10;

function feedDueGate(minuteOfHour) {
  var m = Number(minuteOfHour);
  return isFinite(m) && m >= 0 && m < 60 && m % FEED_DUE_MINUTE_GATE === 0;
}

/* The decision, on its own, so a case can put every shape through it with no document, no network and no clock. */
function feedDueDecision(generated, nowMs) {
  var g = Date.parse(String(generated || ""));
  if (!isFinite(g)) {
    return { due: false, ageMinutes: null, why: "the document states no readable generated time, so whether it is due cannot be answered" };
  }
  var ageMinutes = Math.round((Number(nowMs) - g) / 60000);
  if (ageMinutes <= FEED_DUE_MINUTES) {
    return { due: false, ageMinutes: ageMinutes, why: "the document is " + ageMinutes + " minute(s) old, inside the " + FEED_DUE_MINUTES + "-minute line" };
  }
  return { due: true, ageMinutes: ageMinutes, why: "the document is " + ageMinutes + " minute(s) old, past the " + FEED_DUE_MINUTES + "-minute line" };
}

/* THE ROW IS THE CLOCK, AND IT CARRIES THE AGE IT SAW. The keep-warm writes no row on purpose - the host waking
   itself is not traffic. This is the opposite case: the clock asking the writer to run is a fact somebody has to
   be able to read back. The age travels with it because a dispatch that fired on a FRESH document would
   otherwise look identical to a correct one; the age is the number that shows the minute gate or the due test
   has gone wrong. The index is /feed-due, which is not a client route, so a traffic query has to exclude it by
   index rather than by remembering to. */
function feedDueRow(env, what, extra) {
  var a = env && env.DL_ANALYTICS;
  if (!a || typeof a.writeDataPoint !== "function") return;
  var e = extra || {};
  a.writeDataPoint({
    indexes: ["/feed-due"],
    blobs: [
      "/feed-due",
      String(what || "").slice(0, 40),
      e.status === null || e.status === undefined ? "" : String(e.status),
      e.ageMinutes === null || e.ageMinutes === undefined ? "" : String(e.ageMinutes),
      new Date().toISOString(),
      String(e.why || "").slice(0, 240),
    ],
  });
}

/* The reader and the sender are arguments so a case can put a document and an answer through this without a
   network: the decision and the RECORD are the parts that must be proved, and a test that cannot see the row
   proves neither. Both default to the real ones. */
async function askTheWriterIfDue(env, nowMs, deps) {
  var d0 = deps || {};
  var readDocument = d0.readDocument || function () { return documentRows(env, true); };
  var send = d0.send || function (url, init) { return fetch(url, init); };
  var now = new Date(isFinite(Number(nowMs)) && Number(nowMs) > 0 ? Number(nowMs) : Date.now());
  if (!feedDueGate(now.getUTCMinutes())) return { fired: false, why: "not a gated minute" };
  var read = null;
  try { read = await readDocument(); } catch (e) {
    feedDueRow(env, "could-not-read", { why: "the document could not be read, so whether it is due was not answered: " + ((e && e.message) || "no message") });
    return { fired: false, why: "could not read the document" };
  }
  var d = feedDueDecision(read && read.doc && read.doc.generated, now.getTime());
  if (!d.due) return { fired: false, why: d.why, ageMinutes: d.ageMinutes };
  /* THE CLOCK NEEDS ITS OWN CREDENTIAL, AND ITS ABSENCE IS A NAMED REFUSAL RATHER THAN A FALLBACK. GH_TOKEN on
     this worker is a READER: it is installed from DL_WORKER_GH_TOKEN and the deploy only ever proves that it can
     read tags on two repositories. Falling back to it would dispatch, be refused with 403, and read as "the clock
     does not work" - so a missing FEED_DUE_TOKEN says exactly what is missing instead. Measured 2027-01-02: a
     fine-grained PAT in that family answers 403 "Resource not accessible by personal access token" to a dispatch. */
  var token = env && env.FEED_DUE_TOKEN;
  if (!token) {
    var missing = 'FEED_DUE_TOKEN is not set on this worker, so the clock cannot ask the writer to run - GH_TOKEN is a reader and is not used for a dispatch';
    feedDueRow(env, 'no-token', { ageMinutes: d.ageMinutes, why: missing });
    return { fired: false, why: missing, ageMinutes: d.ageMinutes };
  }
  var status = null;
  var why = d.why;
  try {
    var res = await send("https://api.github.com/repos/" + FEED_DUE_REPO + "/actions/workflows/" + FEED_DUE_WORKFLOW + "/dispatches", {
      method: "POST",
      headers: { accept: "application/vnd.github+json", "user-agent": "datum-dl-feed-clock", authorization: "Bearer " + token, "content-type": "application/json" },
      body: JSON.stringify({ ref: "main" }),
      signal: AbortSignal.timeout(8000),
    });
    status = res.status;
    if (status !== 204) {
      why = "GitHub answered " + status + " to the dispatch, so the writer was not asked to run - a token without actions:write cannot dispatch, and the clock is driving nothing until the secret is widened";
    }
  } catch (e) {
    why = "the dispatch could not be sent: " + ((e && e.message) || "no message");
  }
  feedDueRow(env, status === 204 ? "dispatched" : "dispatch-refused", { status: status, ageMinutes: d.ageMinutes, why: why });
  return { fired: true, status: status, ageMinutes: d.ageMinutes, why: why };
}

export default {
  async fetch(request, env, ctx) {
    var started = Date.now();
    var trace = null;
    try {
      if (new URL(request.url).searchParams.get("trace")) {
        trace = [];
        env.__trace = trace;
        env.__ctx = ctx;
      }
    } catch (e) {}
    var oldName = SENTRIX_COMPAT_ROUTE.test(new URL(request.url).pathname);
    var res = oldName ? await compatibilityResponse(request, env)
      : await edgeCached(request, ctx, env, function () { return handle(request, env); });
    try { res = cdnCache(new URL(request.url).pathname, res, request.method); } catch (e) {}
    try { countRequest(env, request, res, started); } catch (e) {}
    if (trace) {
      /* The trace rides on the answer rather than in a log nobody on this side can read: a cold
         invocation is the only one that can say what a cold invocation waited for, and it happens on a
         client, not on a schedule. No-store, because a cached copy of a timing is a lie about now. */
      try {
        var body = await res.clone().text();
        var obj = JSON.parse(body);
        obj._trace = trace;
        var h = new Headers(res.headers);
        h.set("cache-control", "no-store");
        h.set("content-type", "application/json");
        res = new Response(JSON.stringify(obj), { status: res.status, statusText: res.statusText, headers: h });
      } catch (e) {
        try { trace.push({ read: "trace-attach", outcome: "failed: " + String((e && e.message) || e) }); } catch (e2) {}
      }
    }
    return res;
  },

  /* The keep-warm, on the host rather than outside it.
     A person's first click after a quiet spell waits about fifteen seconds: 16.079s cold then 0.081s warm,
     measured 2026-12-19 at 05:17. Pinging from a GitHub cron did not fix it - run 50435979981 paid 14.70,
     15.79, 15.27 and 14.80 seconds on four pings a minute apart, every one of them, while another client
     read 0.07-0.10s in the same minutes. So the work is to have an isolate already instantiated and already
     holding the document, in the colo the next click lands in, which is what a cron trigger on this Worker
     does. It reads the document every /version route reads, so the answer a person waits for is not behind
     a cold subrequest either. It writes no analytics row: this is the host waking itself, and it must never
     be mistaken for a request from a client or from a product. */
  async scheduled(event, env, ctx) {
    try { await documentRows(env, true); } catch (e) {}
    /* AND THEN THE CLOCK ASKS THE WRITER, WHEN THE DOCUMENT IT JUST READ IS PAST THE LINE. See feedDueDecision
       above: the due test reads the same copy this handler warmed, so the clock cannot disagree with the route
       that answers consumers about how old the document is. */
    try { await askTheWriterIfDue(env); } catch (e) {}
  }
};


// Named for the tests: the family boundary is the rule that keeps one product's tags out of
// another's route, and a rule with no test is a rule that comes back.
export { documentStaleness, askTheWriterIfDue, feedDueDecision, feedDueGate, familyMatch, routerUrl, githubAssetUrl, boundAsset, unboundUrlIn, staleJson, cdnCache, edgeCached, sentrixPagesRules,
         SENTRIX_COMPAT_UNTIL, SENTRIX_COMPAT_REASON };
