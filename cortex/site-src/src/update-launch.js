// The app asks for its own update, once, without being asked.
//
// LUCID and FORGE check when they open; CORTEX only ever checked from the About screen, so a person who
// never opened About never learned there was a newer build - an app that can update itself and never
// mentions it is, from the outside, an app that does not update at all. The check runs after the first
// paint (the caller schedules it), says nothing when there is nothing to say, and raises one notification
// per version through the app's own notification shade, which is how CORTEX already talks to him. About
// keeps its card and its button for a manual check; nothing about either changes here.
import { notify } from './notifs.js';
import { tf } from './i18n.js';
import { store } from './store.js';

export async function checkForUpdateAtLaunch() {
  const bridge = window.aethonDesktop;
  if (!bridge || typeof bridge.updateCheck !== 'function') return;
  let r;
  try { r = await bridge.updateCheck(); } catch (e) { return; }
  if (!r || !r.available || !r.version) return;
  // Once per version, not once per launch: a notification that reappears every time the app opens is a
  // notification people learn to ignore, and the shade would fill with the same line.
  if (store.get('updNotified', '') === r.version) return;
  store.set('updNotified', r.version);
  notify({ icon: '⬆️', titleKey: 'Updates', bodyText: tf('Version {v} is available.', { v: r.version }) });
}
