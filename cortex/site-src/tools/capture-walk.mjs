// The runtime asked-key capture, as a script to paste into the instrumented build with
// `tools cloud_browser execute-js --script-stdin`. It exists because two blind sweeps taught us
// three things the hard way:
//   1. A sweep must not be able to leave the app. A blind click once opened a Browser window and
//      navigated to a search engine. The wall goes UNDER the clicks: window.open, location
//      assignment and anchor clicks to another origin are intercepted, failed and logged, so the
//      next sweep hits a wall instead of the web.
//   2. Clicking only named controls is the second layer, not the first. A sweep that clicks what it
//      recognises will eventually miss the control it wanted, which is why the wall exists.
//   4. A scanner that mis-quotes its own source will eventually fail a gate on a string that is
//      perfectly fine: an earlier version of this walk's static companion captured the backslash before
//      an apostrophe, built a key that does not exist, and reported the real string as missing.
//   3. openApp is asynchronous. Reading #screen straight after it threw twice. Poll for the window.
// Usage: run it in the page with a fresh load, once anonymous and once with an identity.
const sleep = ms => new Promise(r => setTimeout(r, ms));

// --- external navigation wall -------------------------------------------------
window.__left = window.__left || [];
const note = (what) => { window.__left.push(what); };
const sameOrigin = (u) => { try { return new URL(u, location.href).origin === location.origin; } catch { return false; } };
const realOpen = window.open;
window.open = (u, ...rest) => { if (!u || sameOrigin(u)) return realOpen.call(window, u, ...rest); note('window.open ' + u); return null; };
document.addEventListener('click', (e) => {
  const a = e.target.closest && e.target.closest('a[href]');
  if (a && !sameOrigin(a.getAttribute('href'))) { e.preventDefault(); e.stopPropagation(); note('anchor ' + a.getAttribute('href')); }
}, true);

// --- helpers -----------------------------------------------------------------
const win = async (id) => {
  for (let i = 0; i < 14; i++) {
    try { window.__omni.wm.openApp(id); } catch (e) {}
    await sleep(280);
    // Document-wide on purpose: measured 2026-12-08 10:05 on the live build, openApp('settings') puts
    // the window in .pn-stack with ZERO matches for '#screen .window'. That selector is why the walk
    // kept reporting "no window" and walked the home screen instead of the app.
    const ws = [...document.querySelectorAll('.window')];
    const w = ws[ws.length - 1];
    if (w && w.getBoundingClientRect().height > 10) return w;
  }
  return null;
};
const visible = (e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1; };
// Controls we are willing to press. Everything else is left alone on purpose: publishing, paying,
// sharing, deleting and anything that would leave the device is not the capture's business.
// Widened on 2026-12-08 after the first walk asked only 582 of 980 keys: the missing 40% live behind
// dialogs, menus and error paths, and those open from verbs the first list did not press. Delete,
// remove and reset are included because their confirmation dialogs are exactly where a key surfaces
// to a user; the walk only ever runs on a throwaway instrumented build with no data worth keeping.
// v3 (parent's direction, 2026-12-08 06:13): stop guessing which button opens a dialog. Press every
// visible button inside the window except a short deny list, and let a MutationObserver record the
// dialogs that actually appear - class name and first heading - so the report counts dialogs that
// opened rather than dialogs a selector predicted. Deny list: things that leave the device, spend
// money or publish. The walk only ever runs on a throwaway instrumented build.
const DENY = /(publish|pay|buy|purchase|share|send|invite|delete|remove|reset|format|clear|erase|sign out|log out|uninstall|revoke)/i;
const NAMED = /^(install|open|details?|settings|about|appearance|language|layout|help|close|cancel|back|next|more|view|edit|add|create|save|show|hide|manage|copy|refresh|reload|retry|ok|done|apply|test|check|verify|new|delete|remove|preferences|account|profile|sign|connect|pair|history|advanced|reset|clear|import|export|share|rename|update|change|select|choose|set|start|stop|pause|play|scan|sync|link|enable|disable|expand|collapse|filter|sort|search|find|browse|upload|download|confirm|allow|block|lock|unlock|send|submit|publish|restore|backup|diagnose|repair)/i;
// v3b: the titlebar's Close/Minimize/Maximize are buttons inside the window, so the sweep pressed
// Close first and then found an empty list - one press per app, every app. Exclude the titlebar and
// the window controls by name; a sweep must never press the control that ends the thing it walks.
const CHROME = /^(close|minimize|maximise|maximize|restore|hide)$/i;
const named = (root) => [...root.querySelectorAll('button,[role="button"],a')].filter(e => {
  const label = (e.textContent || e.getAttribute('aria-label') || '').trim();
  if (!visible(e) || DENY.test(label) || CHROME.test(label)) return false;
  return !e.closest('.w-titlebar,.titlebar,.tv-titlebar,.w-head');
});
// Every dialog the walk opens is counted by signature, so the report can say how much of the UI was
// actually reached rather than only how many keys were asked.
window.__dialogs = window.__dialogs || new Set();
// Record dialogs as they are added to the DOM: class name plus the first heading, so the report can
// name them instead of counting an empty signature.
try {
  const dialogish = (n) => n && n.nodeType === 1 && !n.classList.contains('window') && /(dialog|modal|sheet|popover|pop|aam|overlay)/i.test(String(n.className || ''));
  new MutationObserver((muts) => {
    for (const m of muts) for (const n of m.addedNodes) {
      if (!dialogish(n)) continue;
      const head = n.querySelector && n.querySelector('h1,h2,h3,h4,.title,.w-title');
      const text = ((head && head.textContent) || n.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40);
      window.__dialogs.add(String(n.className || '?').split(' ')[0] + ' | ' + text);
    }
  }).observe(document.body, { childList: true, subtree: true });
} catch (e) {}
const closeTop = async () => {
  // Give the dialog a frame or two to render before looking: the first version read textContent in the
  // same tick the click ran and recorded an empty signature, which looked like "no dialogs".
  await sleep(180);
  // The app's own dialog classes, plus the generic ones: the first version of this list missed every
  // CORTEX dialog (it reported 0 dialogs over a walk that plainly opened them) because the app names
  // them .tv-dialog, .nt-sheet, .ai-sheet and .aam rather than .modal.
  // v3e: only real overlays, and never one inside an app window. The document-wide query with
  // [class*="dialog"] could land on a container inside the window, and its .close then matched the
  // window's own close control - which closed the app the sweep was walking, four presses in.
  const d = [...document.querySelectorAll('.dialog,.modal,.tv-dialog,.nt-sheet,.ai-sheet,.aam,[role="dialog"],.pop,.popover')]
    .filter((el) => !el.closest('.window') && !el.classList.contains('window')).pop();
  if (!d) return false;
  try {
    const sig = (d.className || 'dialog') + '|' + (d.textContent || '').trim().slice(0, 48);
    window.__dialogs.add(sig);
  } catch (e) {}
  const c = d.querySelector('.x,.close,[data-close],button[aria-label*="lose" i]');
  if (c) { try { c.click(); } catch (e) {} } else document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  await sleep(70); return true;
};

// --- the walk ----------------------------------------------------------------
// One app per page load. A reload resets the DOM but NOT the app's stored state: the language lives
// in localStorage 'omni.lang', so a sweep that presses Change language contaminates every later app
// unless the driver sets the key back to 'en', reloads, and proves the page came up in English
// before opening the app. window.__WALK_APPS lets the driver hand in a single app id per call.
const state = () => {
  const stored = (() => { try { return localStorage.getItem('omni.lang'); } catch (e) { return null; } })();
  return { stored, html: document.documentElement.lang || null };
};
const st = state();
if ((st.html || 'en') !== 'en' || (st.stored && st.stored !== 'en')) {
  return { refused: 'not english before the walk', state: st };
}
const report = {};
for (const id of ((window.__WALK_APPS && window.__WALK_APPS.length) ? window.__WALK_APPS : Object.keys(window.__omni.APPS))) {
  const before = window.__asked.size;
  let w = await win(id);
  if (!w) { report[id] = 'no window'; continue; }
  let clicks = 0;
  const pressed = new Set();
  // Re-query the DOM every round instead of clicking a snapshot. A press re-renders the app and
  // detaches the previous snapshot, which is why the first version of this loop pressed exactly one
  // button per app: every later element in its list was already disconnected.
  for (let round = 0; round < 60; round++) {
    // v3c: a press that changes the app's view replaces its window element, so the handle goes stale
    // after about four presses. Re-resolve the window from the DOM each round instead of walking a
    // dead element - that is what stopped every app at four.
    // Re-resolve by calling win(id) again: measured 2026-12-08 07:10, re-resolving from the DOM alone
    // dropped every app to 4 presses, so the openApp call inside win() is doing something the sweep
    // needs (it re-focuses the app window). Do not "simplify" this back to a DOM query.
    // Measured 07:16: the app replaces its window element on every single press (the stamp changes
    // each round while named() stays at 125). So re-resolve from the DOM, but retry: the replacement
    // node lands a frame or two after the click, and a single immediate query returns nothing.
    // A/B switch for the re-resolution strategy, so the three candidates are measured on the same page
    // instead of argued about: ?mode=win (call win(id) again), ?mode=dom (last window in the DOM),
    // ?mode=win2dom (win, then DOM). Windows can live outside #screen when the desk shell is active, so
    // every query here is document-wide.
    if (!w || !w.isConnected) {
      const MODE = (new URLSearchParams(location.search).get('mode') || 'win');
      const domWin = () => [...document.querySelectorAll('.window')].pop() || null;
      let next = null;
      if (MODE === 'dom') next = domWin();
      else if (MODE === 'win2dom') { next = await win(id); if (!next) next = domWin(); }
      else next = await win(id);
      window.__walkLog = window.__walkLog || [];
      window.__walkLog.push({ app: id, round, note: 'handle died', mode: MODE, got: next ? 'window' : 'none' });
      w = next;
      if (!w) break;
    }
    const all = named(w);
    const fresh = all.filter(e => !pressed.has((e.textContent || e.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 40)));
    // Stamp the window on first sight and log the stamp every round: if the stamp changes, the app
    // replaced its window element and any cached handle was stale; if it never changes and fresh is
    // empty, named() really is empty.
    window.__walkLog = window.__walkLog || [];
    if (!w.dataset.walkStamp) w.dataset.walkStamp = 'w' + Math.random().toString(36).slice(2, 7);
    window.__walkLog.push({ app: id, round, stamp: w.dataset.walkStamp, named: all.length, fresh: fresh.length, top: fresh.slice(0, 2).map(e => (e.textContent || '').trim().slice(0, 18)) });
    if (!fresh.length) break;
    const el = fresh[0];
    pressed.add((el.textContent || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 40));
    try { el.click(); clicks++; } catch (e) {}
    await sleep(80);
    await closeTop();
    await sleep(30);
  }
  report[id] = { clicks, added: window.__asked.size - before };
  try { window.__omni.wm.closeApp && window.__omni.wm.closeApp(id); } catch (e) {}
  await sleep(100);
}
// Hand the page back in English for the next app: the sweep changes omni.lang by pressing Change
// language, and a reload would otherwise bring that choice straight back.
try { localStorage.setItem('omni.lang', 'en'); } catch (e) {}
return { report, total: window.__asked.size, left: window.__left, asked: [...window.__asked], dialogs: [...(window.__dialogs || [])], walkLog: window.__walkLog || [] };

// 2026-12-08 06:25 - where the four-press truncation actually comes from, measured, not guessed:
//   settings walked on its own in a fresh page: 19 presses, 127 pressable buttons, one window.
//   the same app inside the full sweep: 4 presses, and every app after the first: 4. The first app
//   gets 26. So the loop is sound and the state carried between apps is what stops it - the sweep's
//   own presses mutate global state (it switches the UI language mid-run, which is how a run came
//   back in Welsh), and a leftover overlay from the previous app is the next suspect.
//   Next attempt: reload the page between apps (or close overlays and prove none remain), and never
//   trust a count taken from a sweep that has already changed the language.
//   Also fixed here: the recorder counted a .window as a dialog ("window | Gosodiadau").

// 2026-12-08 07:16, measured on settings with the per-round stamp: 19 presses, +215 keys, named() stays
// at 125 and fresh() falls by exactly one per round - the loop is healthy. The window element is
// REPLACED on every press (the stamp changes from round 2 onward), so the cached handle is stale from
// the second press and the old code's win(id) re-open is what produced the uniform 4. The retry-based
// DOM re-resolution above is the fix; it is NOT yet verified end to end - the next run must show
// presses per app above 4 for clock, cloud, identity, marketplace, network, notes, packages, runtime,
// search, settings, store, system, timer, todo, tv and world.
// Second lesson from the same hour: openApp sometimes does nothing when it runs before the page has
// booted ("no window" in the report), so the driver should wait for the home screen before walking.

// 2026-12-08 07:22, and this is a FAILED fix, recorded so nobody repeats it: the retry-based DOM
// re-resolution does NOT restore the presses. Full sweep after it: still 4 presses on twenty apps.
// Controlled single app on a fresh page, same settings app: win(id) re-resolve 19 presses and 215
// keys; DOM re-resolution with a 6x120ms retry 2 presses. So a stale handle is real (the stamp changes
// every press) but re-opening through win() is doing something else the sweep needs, and the next
// experiment must A/B the two variants with the per-round log on the same page rather than guess.
// Also fixed: an empty window.__WALK_APPS used to mean "no apps at all"; it now means all of them.
