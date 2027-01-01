/* The account carries the few settings that hurt to lose.
 *
 * Before this file, signing in on CORTEX changed the pill and nothing else: pins, recents, the
 * language and the desk style lived in localStorage on the device that typed them, so a second
 * device, a cleared browser or a reinstall lost them. This is the part that makes an account worth
 * having, and it is deliberately small: five keys, one endpoint, no UI claim.
 *
 * Two rules decide everything here, and neither is negotiable:
 *
 *   1. A device with no account behaves exactly as it does today. No token means this module
 *      returns before it reads or writes anything: no request, no change to storage, no visible
 *      difference. Signing in is an addition, never a requirement.
 *   2. Nothing on screen may say "synced" until it is. There is no badge, no toast and no label in
 *      this file. When the account row starts telling the truth about what it carries, that is a
 *      separate change with its own proof.
 *
 * What it does, in the open:
 *
 *   - Pull on boot, only when a token is present. A key that is missing on this device is filled
 *     from the account. A key this device has already changed since the last sync keeps the local
 *     value (and is pushed); anything else takes the account's value.
 *   - Push on change. A diff of the five keys runs every few seconds while signed in; when one
 *     moves, the whole set goes up with the version this device last saw, so the server refuses a
 *     write built on a version that has moved on instead of silently replacing newer state.
 *   - A refusal is never a data loss. On a conflict this re-reads, merges per key (local changes
 *     win, untouched keys take the account's), and tries once more. On any other failure it leaves
 *     local state alone and tries again on the next diff.
 *
 * The keys: pins and recents are the two a person notices first, the language is the one that makes
 * a fresh device feel wrong, and the desk style is the one that makes it feel like theirs. Language
 * packs (omni.dict.*) are deliberately NOT here: they are a cache of downloaded files, not state a
 * person made, and pushing them would put megabytes on the account for no benefit.
 */

import { setLang } from './i18n.js';

const ENDPOINT = 'https://datumhq.pages.dev/api/state';
const PRODUCT = 'cortex';
const TOKEN_KEY = 'aethon_token';
const KEYS = ['omni:pinned', 'omni.recentApps', 'omni.newApps', 'omni.lang', 'omni.deskMode'];
const DIFF_MS = 4000;

const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* storage refused: local stays as it is */ } };

function token() {
  try {
    const t = localStorage.getItem(TOKEN_KEY);
    return typeof t === 'string' && t.length >= 32 ? t : null;
  } catch { return null; }
}

/* The build this page is. Used as app_version so a tab left open on an older build cannot write over
   state a newer build made: the server refuses it and this module leaves the account alone. */
function appVersion() {
  try {
    const m = document.querySelector('meta[name="build"]');
    return (m && m.content) || null;
  } catch { return null; }
}

const snapshot = () => {
  const out = {};
  for (const k of KEYS) {
    const v = read(k);
    if (v != null) out[k] = v;
  }
  return out;
};

let version = 0;            // the account's version this device last saw
let baseline = null;        // the values this device knows are in sync: the last pull's, or the last push's
let busy = false;
let started = false;

async function call(method, body) {
  const t = token();
  if (!t) return null;
  const url = method === 'GET' ? `${ENDPOINT}?product=${PRODUCT}` : ENDPOINT;
  const res = await fetch(url, {
    method,
    headers: { authorization: 'Bearer ' + t, ...(body ? { 'content-type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
    credentials: 'omit',
    cache: 'no-store',
  });
  let data = null;
  try { data = await res.json(); } catch { data = null; }
  if (!data || typeof data !== 'object') return { status: res.status, ok: false, error: 'not-json' };
  return { status: res.status, ...data };
}

/* Changed here since the last sync? Only meaningful once something has been synced: before that,
   everything on the device is this device's own and the account's copy fills the gaps. */
function changedHere(k, was) {
  if (was == null) return false;
  return read(k) !== (k in was ? was[k] : null);
}

/* Fill what this device does not have, keep what it changed here, take the account's for the rest. */
function merge(remote) {
  const body = remote && remote.body && typeof remote.body === 'object' ? remote.body : null;
  const keys = body && body.keys && typeof body.keys === 'object' ? body.keys : {};
  const was = baseline;
  for (const k of KEYS) {
    if (!(k in keys)) continue;
    const rv = keys[k];
    const lv = read(k);
    if (lv == null) { write(k, rv); continue; }
    if (changedHere(k, was)) continue;
    if (lv !== rv) write(k, rv);
  }
  baseline = {};
  for (const k of KEYS) if (k in keys) baseline[k] = keys[k];
  return true;
}

let inflight = null;

async function pull() {
  if (inflight) return inflight;
  inflight = (async () => {
    const before = read('omni.lang');
    const r = await call('GET');
    if (!r || !r.ok) return false;
    version = Number(r.version) || 0;
    merge(r);
    /* The answer can land after the page has painted (a cold cross-origin read took 1.5s when this
       was measured). The rule is that a pulled language is applied before or immediately at first
       paint, so when it arrives late it is applied through the app's own setLang: the same path a
       language change takes, which repaints the labels and tells the shell to re-render. persist is
       false - the value is already stored by merge, and rewriting it here would turn a fetched value
       into a choice this device made. */
    const after = read('omni.lang');
    if (after && after !== before) {
      try { await setLang(after, false); } catch (e) { /* the labels stay as they are; storage is still right */ }
    }
    return true;
  })().finally(() => { inflight = null; });
  return inflight;
}

async function push() {
  const body = snapshot();
  /* Nothing to say is not the same as "delete everything". A device whose storage was cleared, or a
     browser that refuses storage, would otherwise push an empty blob over settings the person still
     wants on their other machine - which is what happened on the first run of this code, measured on
     2027-01-01: the account's blob went from two keys to none because a signed-in page had its
     storage cleared under it. */
  if (!Object.keys(body).length) { baseline = {}; return false; }
  const r = await call('PUT', { product: PRODUCT, base_version: version, app_version: appVersion(), body: { v: 1, keys: body } });
  if (r && r.ok) {
    version = Number(r.version) || version + 1;
    baseline = body;
    return true;
  }
  if (r && r.status === 409 && r.error === 'version_conflict') {
    // Someone else moved the row. Re-read, merge per key, and try once more with the new version.
    const again = await call('GET');
    if (again && again.ok) {
      version = Number(again.version) || 0;
      merge(again);
      const merged = snapshot();
      const retry = await call('PUT', { product: PRODUCT, base_version: version, app_version: appVersion(), body: { v: 1, keys: merged } });
      if (retry && retry.ok) { version = Number(retry.version) || version + 1; baseline = merged; return true; }
    }
  }
  return false;
}

async function tick() {
  if (busy || !token()) return;
  busy = true;
  try {
    if (baseline == null) { await pull(); return; }
    if (JSON.stringify(snapshot()) !== JSON.stringify(baseline)) await push();
  } catch (e) { /* offline or refused: local state stands, and the next tick tries again */ }
  finally { busy = false; }
}

/* Before the first paint.
 *
 * A device that has a token but has never chosen a language takes the account's before the page
 * renders. Without this, the pull lands after boot and the screen is English while omni.lang says
 * "ar" underneath - the person sees the wrong language on the new machine and concludes the account
 * did nothing, which is exactly what the account is for.
 *
 * It waits only in that one case, and at most `ms` (2.5s: a cold cross-origin read measured 1.4-1.5s
 * here, and a cap below that turned the wait into a guaranteed flash of the wrong language). The wait
 * happens once per device - the first load after a sign-in - because the answer is stored, so every
 * later load paints immediately. A device that already has a language paints
 * immediately and keeps it: the account fills a gap, it never overrides a choice made on this
 * device. And there is no reload anywhere in this path, so there is nothing to loop: the case a
 * reload-on-difference fix gets wrong - the account's language differing from the one already on the
 * device - simply never reloads here, because that case does not wait either.
 */
export async function primeAccountLanguage(ms = 2500) {
  if (!token()) return false;
  let has = null;
  try { has = localStorage.getItem('omni.lang'); } catch { has = null; }
  if (has) return false;
  const done = await Promise.race([
    pull().then((ok) => !!ok).catch(() => false),
    new Promise((r) => setTimeout(() => r(false), ms)),
  ]);
  return done;
}

export function initAccountState() {
  if (started) return;
  started = true;
  if (!token()) return;                       // rule 1: no account, nothing happens at all
  pull().catch(() => {});
  setInterval(() => { tick().catch(() => {}); }, DIFF_MS);
  // A sign-out (or a sign-in in another tab) changes the token under us; re-read it rather than
  // holding a stale one, and stop pushing the moment it is gone.
  window.addEventListener('storage', (e) => { if (e.key === TOKEN_KEY) { version = 0; baseline = null; if (token()) pull().catch(() => {}); } });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') tick().catch(() => {}); });
}

/* For the diagnostics surface and for tests: what this device believes, without a request. */
export function accountStateDiagnostics() {
  return { signedIn: !!token(), product: PRODUCT, version, keys: Object.keys(snapshot()), syncedKeys: baseline ? Object.keys(baseline) : [] };
}
