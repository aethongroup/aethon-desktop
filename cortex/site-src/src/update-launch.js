// The app asks for its own update, once, without being asked - and says so inside itself.
//
// LUCID and FORGE check when they open; CORTEX only ever checked from About, so a person who never opened
// About never learned there was a newer build. The check runs after the first paint, says nothing when
// there is nothing to say, and returns silently on any failure: an app that cannot reach its feed should
// not open with an error about it.
//
// Where it says so: the same update card About already carries, in the same words, shown on the opening
// screen only when a launch check found something. No badge, no toast, no shade entry - CORTEX is not
// allowed to appear in the notification shade, and an app that told him it would not and then did is worse
// than one that keeps the news two taps in. A screen with no update is drawn exactly as it was before this
// existed.
import { updMarkup, wireUpdates } from './apps/about.js';
import { store } from './store.js';

export const launchUpdate = { available: false, version: '' };

function paintIntoHome() {
  const home = document.querySelector('#screen .home');
  if (!home || home.querySelector('#upd-card')) return;
  const holder = document.createElement('div');
  holder.className = 'home-update';
  holder.innerHTML = updMarkup();
  home.insertBefore(holder, home.querySelector('.app-grid') || null);
  wireUpdates(holder).catch(() => {});
}

export async function checkForUpdateAtLaunch() {
  const bridge = window.aethonDesktop;
  if (!bridge || typeof bridge.updateCheck !== 'function') return;
  let r;
  try { r = await bridge.updateCheck(); } catch (e) { return; }
  if (!r || !r.available || !r.version) return;
  launchUpdate.available = true;
  launchUpdate.version = r.version;
  // The card is the news; it does not need to be raised again on every launch, but it stays on the
  // opening screen while the update is there to take.
  store.set('updSeen', r.version);
  paintIntoHome();
}

// For renderHome: the card is part of the opening screen's markup whenever a launch check found an
// update, so re-rendering the home does not lose it.
export function launchUpdateMarkup() {
  return launchUpdate.available ? `<div class="home-update">${updMarkup()}</div>` : '';
}

export function wireLaunchUpdate(scope) {
  if (!launchUpdate.available) return;
  const holder = scope.querySelector('.home-update');
  if (holder) wireUpdates(holder).catch(() => {});
}
