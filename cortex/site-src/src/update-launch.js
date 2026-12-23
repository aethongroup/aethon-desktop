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
import { wireUpdates } from './apps/about.js';
import { store } from './store.js';

export const launchUpdate = { available: false, version: '' };

// One row, not three. The card About shows is a heading, a line and a row of buttons; on the opening
// screen that is 163px, which pushes the last row of the app grid below the fold and makes a screen that
// never scrolled start scrolling. He has already told us what he thinks of content below the fold with
// nothing saying the page continues, so the same words are laid out sideways: the line, then Download,
// then Later at the end of it. Nothing is hidden and nothing new has to be learned.
function compactMarkup() {
  return `<div class="home-update"><div class="upd-card" id="upd-card">
    <div class="upd-line" id="upd-line"></div>
    <div class="upd-actions" id="upd-actions"></div>
    <div class="upd-bar" id="upd-bar" hidden><i id="upd-fill"></i></div>
  </div></div>`;
}

function paintIntoHome() {
  const home = document.querySelector('#screen .home');
  if (!home || home.querySelector('#upd-card')) return;
  const holder = document.createElement('div');
  holder.innerHTML = compactMarkup();
  home.insertBefore(holder.firstElementChild, home.querySelector('.app-grid') || null);
  wireUpdates(home.querySelector('.home-update')).catch(() => {});
  attachLineDismiss();
}

// At a narrow width the Later control is hidden so the sentence is not cut, and the line itself becomes
// the way to put the card away. Delegated on the line, which survives every re-draw of the buttons.
function attachLineDismiss() {
  const line = document.querySelector('#screen .home-update #upd-line');
  if (!line || line.dataset.dismissBound) return;
  line.dataset.dismissBound = '1';
  line.addEventListener('click', () => {
    const later = document.querySelector('#screen .home-update #upd-later');
    if (later && getComputedStyle(later).display === 'none') later.click();
  });
}

export async function checkForUpdateAtLaunch() {
  const bridge = window.aethonDesktop;
  if (!bridge || typeof bridge.updateCheck !== 'function') return;
  let r;
  /* MANUAL, BECAUSE THE CARD IS THE PERSON OPENING THE APP. A bare check is answered from the cooldown the
     startup check set, so the card is never painted - the same fault measured on IDENT's Windows sweep
     51281462289, where the log offered 2.2.86 twice and the proof found no control for 120 s. */
  try { r = await bridge.updateCheck({ manual: true }); } catch (e) { return; }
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
  return launchUpdate.available ? compactMarkup() : '';
}

export function wireLaunchUpdate(scope) {
  if (!launchUpdate.available) return;
  const holder = scope.querySelector('.home-update');
  if (!holder) return;
  wireUpdates(holder).catch(() => {});
  attachLineDismiss();
}
