// ota-card.js - FORGE's in-app update card, for the desktop shell.
//
// WHY THIS FILE EXISTS. FORGE's desktop page had no update control at all. app/ota.js in this tree is
// the phone's card: it talks to the AethonUpdate plugin, which only exists inside the Android
// webview, so on Windows it returned early and nothing was ever drawn. Measured on 2026-12-21, proof
// run 50751719150: FORGE 1.0.41 wrote its start line and nothing else - it never asked the feed -
// because no part of the desktop page called aethonUpdater.check. The preload had exposed the bridge
// since the shell was written; nothing used it.
//
// The shell injects this after the page loads (main.js, did-finish-load), the same way PRISM injects
// its card, so the shipped index.html stays byte-identical to the web build. It draws nothing unless
// the feed has something newer, and its button says Update now because on this platform it installs
// in place and reopens the app.
//
// The handles are not decoration: tools/desktop/proof/update-controls.json presses #aethonOtaCard
// [data-now], and tools/desktop/proof/update-press.test.mjs fails if this file stops carrying them.
(function () {
  if (window.__aethonOtaLoaded) return;
  window.__aethonOtaLoaded = true;
  var U = window.aethonUpdater;
  if (!U || typeof U.check !== 'function') return;

  var el = null;
  function card(info) {
    if (el) return;
    el = document.createElement('div');
    el.id = 'aethonOtaCard';
    el.setAttribute('role', 'status');
    el.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483646;width:300px;background:#0b0d12;color:#e8f2d9;border:1px solid rgba(163,230,53,.45);border-radius:12px;padding:14px;font:400 13px/1.5 system-ui,sans-serif;box-shadow:0 14px 40px rgba(0,0,0,.55)';
    el.innerHTML =
      '<div style="font-weight:700;letter-spacing:.04em;font-size:12px;color:#a3e635">FORGE ' + String(info.version || '') + '</div>' +
      '<div style="margin:6px 0 10px">A new version is ready to install.</div>' +
      '<div style="display:flex;gap:8px">' +
        '<button data-now style="flex:1;background:#a3e635;color:#0a0714;border:0;border-radius:8px;padding:8px;font:600 13px/1 inherit;cursor:pointer">Update now</button>' +
        '<button data-later style="background:transparent;color:#9aa4bd;border:1px solid rgba(163,230,53,.28);border-radius:8px;padding:8px;font:inherit;cursor:pointer">Later</button>' +
      '</div>' +
      '<div data-st style="margin-top:8px;font-size:12px;color:#8b93b8;min-height:16px"></div>';
    document.body.appendChild(el);
    var st = el.querySelector('[data-st]');
    el.querySelector('[data-later]').onclick = function () { try { el.remove(); } catch (e) {} el = null; };
    el.querySelector('[data-now]').onclick = function () {
      st.textContent = 'Downloading...';
      try {
        if (typeof U.onProgress === 'function') {
          U.onProgress(function (p) { if (p && typeof p.pct === 'number') st.textContent = 'Downloading ' + Math.round(p.pct) + '%'; });
        }
        // THE ANSWER IS KEPT, NOT JUST SHOWN. On 2026-12-21 a press downloaded and verified 1.0.51 and then
        // nothing happened; the card wrote "The update could not be installed." to a div and the reason died
        // there, so the proof could say the version had not moved but not why. data-result carries the
        // updater's own answer as JSON and data-reason the sentence a person reads, so a harness can read
        // both off the card and a later run can tell a refused download from a refused spawn.
        Promise.resolve(U.apply()).then(function (r) {
          var why = r && r.reason ? String(r.reason) : '';
          if (r && r.ok) { st.textContent = 'Installing... FORGE will reopen on the new version.'; el.setAttribute('data-result', 'ok'); }
          else {
            st.textContent = why ? ('The update could not be installed: ' + why) : 'The update could not be installed.';
            el.setAttribute('data-result', 'failed');
            el.setAttribute('data-reason', why || 'no reason given');
          }
        }).catch(function (e) {
          var why = String((e && e.message) || e || 'the updater threw');
          st.textContent = 'The update could not be installed: ' + why;
          el.setAttribute('data-result', 'threw');
          el.setAttribute('data-reason', why);
        });
      } catch (e) {
        var why = String((e && e.message) || e);
        st.textContent = 'The update could not be installed: ' + why;
        el.setAttribute('data-result', 'threw');
        el.setAttribute('data-reason', why);
      }
    };
  }

  setTimeout(function () {
    try {
      /* MANUAL, BECAUSE THE CARD IS THE PERSON ASKING - see prism/desk-src/app/ota.js for the measurement.
         A bare check() answers the startup check's cooldown and the card never shows. */
      Promise.resolve(U.check({ manual: true })).then(function (i) { if (i && i.available) card(i); }).catch(function () {});
    } catch (e) {}
  }, 4000);
})();
