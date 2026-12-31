// state-sync - CORTEX's half of the shared state endpoint.
//
// WHAT A PERSON GETS: the settings they chose follow their account, and the things they
// made - notes, todos, files, worlds - stay on the device they made them on.
//
// The transport is `datum-state-client.mjs`, which is proved on its own (25 cases, and a
// planted fault for each of the two failures that lose data). This file is the decision
// about WHAT travels and what does not, and the sentence the panel is allowed to say.
//
// THE ALLOWLIST IS THE HARD PART. CORTEX's store holds 52 keys. A document that carries
// all of them would be a sync of everything a person has, including their wallpapers as
// images, their notes, their identity and a key pair. So the rule is: a small scalar that
// records a preference and nothing else. Nothing that can hold an image, nothing
// array-shaped that grows with use, nothing that is content, nothing that is a credential,
// and nothing that is a fact about one device rather than about the person.
//
// The reason each key is in or out is written beside it. That list is the review artifact;
// the code is the small part.
import { createStateClient } from './datum-state-client.mjs';
import { store } from './store.js';

export const PRODUCT = 'cortex';

// The endpoint refuses a document over 32KB rather than truncating it. We keep a whole KB
// of headroom: the cap is on the encoded bytes, and a device whose values are near the
// edge should be refused by our own check with a name, not by the server with a status.
export const MAX_DOC_BYTES = 32 * 1024;
export const DOC_HEADROOM_BYTES = 1024;

// IN: a small scalar that records a preference. Every one of these is an enum, a boolean,
// a bounded number or a short id. None of them can hold an image or grow with use.
export const SETTINGS_KEYS = [
  'theme', // an id from the fixed theme list; the first thing most people change
  'accent', // a short colour token, or '' for the default
  'uiMode', // 'desk' | 'phone' | 'tv': which layout the app opens in
  'iconShape', // a fixed id from the settings row
  'dockPos', // an enum: which edge the dock sits on
  'deskMode', // an enum: how the desk arranges windows
  'heroStyle', // an enum: the home hero's arrangement
  'volstyle', // an enum: the volume control's shape
  'clock24', // a boolean: 24-hour clock
  'lockScreen', // a boolean: whether the lock screen is used
  'homeScroll', // 'vertical' | 'pages': how the home surface moves
  'homeSearch', // a boolean: whether the search field is on home
  'pageEffect', // an id from the fixed EFFECTS list: the page transition
  'pgSize', // 's' | 'm' | 'l': grid cell size
  'pgRows', // 'auto' or an integer 4-8: rows per page
  'pgCols', // an integer 3-6: columns per page
  'pageWallSec', // a number: seconds between wallpaper slides
  'pageWallOff', // a number: the slide offset, bounded by the page count
  'pageWall', // a short mode string ('same' | 'custom'): whether pages share a wallpaper
  'startApp', // an app id: what opens first
  'updSeen', // a version string: the last update note this person has seen
];

// OUT: named with the reason, so a later reader does not have to guess why. Each entry is
// a decision, not a pending question.
export const HELD_KEYS = [
  { key: 'wallpaper', why: 'a pointer into myWalls, which holds image data; a pointer without its image is a blank wallpaper on the other device' },
  { key: 'myWalls', why: 'image data: the person\'s own wallpapers as encoded images, far past a preference-sized document' },
  { key: 'wpcss', why: 'user CSS: unbounded text, and code rather than a setting' },
  { key: 'pageWallMap', why: 'a map of page index to wallpaper id: the same pointer problem as wallpaper, and it grows with pages' },
  { key: 'files', why: 'content the person made, not a setting' },
  { key: 'notes', why: 'content the person made, not a setting' },
  { key: 'todos', why: 'content the person made, not a setting' },
  { key: 'worlds', why: 'content the person made, not a setting' },
  { key: 'recentWorlds', why: 'a history of what was opened, not a preference' },
  { key: 'identity', why: 'the person\'s identity record; the account already holds it, and it is not a preference' },
  { key: 'netkey', why: 'a credential: the {handle, key} pair. Nothing here may leave the device except through the person' },
  { key: 'cloudSync.config', why: 'endpoint and session configuration for the other sync: account plumbing, not a setting' },
  { key: 'notifs', why: 'an array that grows with use: notifications are content and history' },
  { key: 'favApps', why: 'an array that grows as apps are favourited' },
  { key: 'dockItems', why: 'an array that grows as the dock is edited' },
  { key: 'pinSites', why: 'an array that grows as sites are pinned' },
  { key: 'bookmarks', why: 'content the person saved, and an array that grows' },
  { key: 'searchRecent', why: 'search history: an array that grows' },
  { key: 'webHist', why: 'browsing history: an array that grows' },
  { key: 'calcHist', why: 'calculator history: an array that grows' },
  { key: 'visits', why: 'a count of visits per site: history, and it grows with use' },
  { key: 'newApps', why: 'an array that grows as apps are installed' },
  { key: 'installedApplets', why: 'an array that grows as applets are installed' },
  { key: 'clockCities', why: 'an array that grows as cities are added to the clock' },
  { key: 'iconOrder', why: 'an array whose length tracks the apps installed, so it grows' },
  { key: 'appsLayout', why: 'an array of layout tokens that grows with the home surface' },
  { key: 'tvfav', why: 'a list of favourite channel URLs that grows with use: history, not a preference' },
  { key: 'tvname', why: 'the name of one device\'s TV surface: a fact about this device, not about the person' },
  { key: 'tvlast', why: 'the last channel watched: history' },
  { key: 'laneOf', why: 'a map of which desk lane holds which window: device state that grows with open windows' },
  { key: 'pwaInstalled', why: 'whether this device installed the app: a fact about this device alone' },
];

const IN = new Set(SETTINGS_KEYS);
const OUT = new Set(HELD_KEYS.map((h) => h.key));

// Every key the store is known to use, so a new key cannot arrive unclassified. The
// count is asserted in the test: 52 keys, and the two lists must add up to it.
export const ALL_KEYS = [...SETTINGS_KEYS, ...HELD_KEYS.map((h) => h.key)];

export function documentBytes(doc) {
  return JSON.stringify(doc || {}).length;
}

export function fits(doc) {
  return documentBytes(doc) <= MAX_DOC_BYTES - DOC_HEADROOM_BYTES;
}

// What this device would send: only the allowlisted keys that are actually set. A key
// that was never chosen is absent rather than defaulted, because writing our defaults over
// another device's choices is exactly the clobber the merge exists to avoid.
export function collectSettings(read = (k) => store.get(k, undefined)) {
  const doc = {};
  for (const k of SETTINGS_KEYS) {
    const v = read(k);
    if (v === undefined || v === null) continue;
    doc[k] = v;
  }
  return doc;
}

// What this device accepts from the account: the same list, and a value only if it is the
// shape that key holds. A document that says theme: {…} is not applied - a wrong shape in
// a preference is how a blank screen happens.
const SHAPES = {
  theme: (v) => typeof v === 'string' && v.length < 40,
  accent: (v) => typeof v === 'string' && v.length < 40,
  uiMode: (v) => v === 'desk' || v === 'phone' || v === 'tv',
  iconShape: (v) => typeof v === 'string' && v.length < 40,
  dockPos: (v) => typeof v === 'string' && v.length < 20,
  deskMode: (v) => typeof v === 'string' && v.length < 20,
  heroStyle: (v) => typeof v === 'string' && v.length < 20,
  volstyle: (v) => typeof v === 'string' && v.length < 20,
  clock24: (v) => typeof v === 'boolean',
  lockScreen: (v) => typeof v === 'boolean',
  homeScroll: (v) => v === 'vertical' || v === 'pages',
  homeSearch: (v) => typeof v === 'boolean',
  pageEffect: (v) => typeof v === 'string' && v.length < 30,
  pgSize: (v) => v === 's' || v === 'm' || v === 'l',
  pgRows: (v) => v === 'auto' || (Number.isInteger(v) && v >= 3 && v <= 12),
  pgCols: (v) => Number.isInteger(v) && v >= 2 && v <= 8,
  pageWallSec: (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 86400,
  pageWallOff: (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 10000,
  pageWall: (v) => typeof v === 'string' && v.length < 20,
  startApp: (v) => typeof v === 'string' && v.length < 60,
  updSeen: (v) => typeof v === 'string' && v.length < 40,
};

export function applySettings(doc, write = (k, v) => store.set(k, v)) {
  const applied = [];
  const refused = [];
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return { applied, refused };
  for (const [k, v] of Object.entries(doc)) {
    if (!IN.has(k)) { refused.push(k); continue; }
    const ok = SHAPES[k] ? SHAPES[k](v) : false;
    if (!ok) { refused.push(k); continue; }
    write(k, v);
    applied.push(k);
  }
  return { applied, refused };
}

// NO "SYNCED" BEFORE THE ROUND TRIP IS SEEN. Two devices, one document, one told to merge,
// on the live endpoint. Until that has been observed, this constant stays false and the
// panel may say only that the feature is on and that settings will follow. Flipping it is
// a release decision with the observation written down, not a code tidy-up.
export const ROUND_TRIP_OBSERVED = false;

// The one line the panel shows at the indicator. English is the key; the packs carry the
// sentence in the person's own language.
export const STATE_SENTENCE = 'Settings follow the account. Files and notes stay on the device.';
export const STATE_SENTENCE_PENDING = 'Settings sync is on. Your settings will follow your account once you sign in.';

// THE CONFLICT IS A QUESTION WITH TWO ANSWERS. One sentence, one question, and the two
// answers below are the only things a person can say to it. A panel that raises a question
// it cannot answer is worse than one that says the account's settings were not applied.
export const CONFLICT_SENTENCE = "The settings on this device are older than the account's. Take the account's?";
export const ANSWER_TAKE_ACCOUNT = "Take the account's";
export const ANSWER_KEEP_DEVICE = 'Keep mine';

// The state a panel may paint, from what the client actually answered. The word "synced"
// is not among them while ROUND_TRIP_OBSERVED is false.
export function panelState(result) {
  const state = (result && result.state) || 'signed_out';
  if (state === 'signed_out') return { tone: 'off', key: STATE_SENTENCE };
  if (state === 'conflict') return { tone: 'ask', key: CONFLICT_SENTENCE, answers: [ANSWER_TAKE_ACCOUNT, ANSWER_KEEP_DEVICE] };
  if (state === 'unavailable') return { tone: 'off', key: STATE_SENTENCE_PENDING };
  if (!ROUND_TRIP_OBSERVED) return { tone: 'on', key: STATE_SENTENCE_PENDING };
  return { tone: 'on', key: STATE_SENTENCE };
}

// WHERE THE CLIENT AND THIS FILE MEET. The client keeps its version and base document as
// JSON under one key it derives from the root it is given; passing that root explicitly here
// means the two agree by construction rather than by both remembering the same default.
const META_ROOT = 'datum.state';
const metaKey = () => `${META_ROOT}.${PRODUCT}.meta`;

function recordBase(v, base) {
  try { rawStore().set(metaKey(), JSON.stringify({ v, base })); } catch {}
}

async function putDocument({ endpoint, token, fetchFn, doc, v }) {
  const f = fetchFn || ((...a) => globalThis.fetch(...a));
  const res = await f(`${endpoint}?product=${encodeURIComponent(PRODUCT)}`, {
    method: 'PUT',
    headers: { accept: 'application/json', 'content-type': 'application/json', authorization: `Bearer ${token()}` },
    body: JSON.stringify({ v, doc }),
  });
  let body = null;
  try { body = await res.json(); } catch { body = null; }
  return { status: res.status, body };
}

// THE TWO ANSWERS TO THE QUESTION. Both are a decision the person made, so both are
// recorded as the base afterwards - that is what stops the same question returning on the
// next sync, which is the failure a "conflict" state has without an answer.
//
//   account  - take the account's document: apply it here, and record it as the base at the
//              version the endpoint holds. Nothing is written to the server; the account is
//              already the truth in this direction.
//   device   - keep this device's: write it at the version the endpoint reported, so this
//              device's state becomes the newer one, and record it as the base.
export async function resolveConflict(result, choice, opts) {
  if (!result || result.state !== 'conflict') return { state: 'nothing-to-resolve' };
  const { endpoint, token, fetchFn } = opts || {};
  if (choice === 'account') {
    const { applied, refused } = applySettings(result.theirs || {});
    recordBase(result.v, result.theirs || {});
    return { state: 'resolved', choice: 'account', applied, refused };
  }
  if (choice === 'device') {
    const doc = result.mine && typeof result.mine === 'object' ? result.mine : {};
    let put;
    try { put = await putDocument({ endpoint, token, fetchFn, doc, v: result.v }); } catch (e) { return { state: 'unavailable', error: 'network' }; }
    if (put.body && put.body.ok === true) {
      recordBase(put.body.v, doc);
      return { state: 'resolved', choice: 'device', v: put.body.v };
    }
    if (put.status === 409 && put.body && put.body.doc) {
      // Somebody wrote between the question and the answer. The answer stands, on the newer
      // version - and if that races again the person is asked once more rather than looped.
      const again = await putDocument({ endpoint, token, fetchFn, doc, v: put.body.v });
      if (again.body && again.body.ok === true) {
        recordBase(again.body.v, doc);
        return { state: 'resolved', choice: 'device', v: again.body.v };
      }
      return { state: 'conflict', conflicts: [], theirs: put.body.doc, mine: doc, v: put.body.v };
    }
    return { state: 'unavailable', error: (put.body && put.body.error) || 'push_failed' };
  }
  return { state: 'nothing-to-resolve' };
}

// A store shaped the way the client wants it: raw strings, because the client keeps its
// own version and base document as JSON under one key and parses it itself.
export function rawStore() {
  const p = 'omni.';
  return {
    get: (k) => { try { return localStorage.getItem(p + k); } catch { return null; } },
    set: (k, v) => { try { localStorage.setItem(p + k, String(v)); } catch {} },
  };
}

// The client itself, wired to this product. Nothing runs until a token exists: the client
// answers 'signed_out' before it touches the network, and every failure path leaves the
// local settings exactly as they are.
export function createSettingsSync({ endpoint, token, fetchFn }) {
  const client = createStateClient({
    fetch: fetchFn || ((...a) => globalThis.fetch(...a)),
    endpoint,
    product: PRODUCT,
    token,
    store: rawStore(),
    key: META_ROOT,
  });
  return {
    // Reads the account and merges it into this device. The merge is the client's; what
    // this adds is the allowlist on the way in and the shape check on the way out.
    async sync() {
      const local = collectSettings();
      if (!fits(local)) return { state: 'unavailable', error: 'document-too-large' };
      const result = await client.sync(local);
      if (result.state === 'conflict') return result;
      if (result.doc) {
        const { applied, refused } = applySettings(result.doc);
        return { ...result, applied, refused };
      }
      return result;
    },
    // The answer to a conflict, from the same two pieces the sync used.
    resolve(result, choice) {
      return resolveConflict(result, choice, { endpoint, token, fetchFn });
    },
    readMeta: client.readMeta,
  };
}
