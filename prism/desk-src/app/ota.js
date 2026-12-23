// app/ota.js - the update card. main.js injects this after the page loads, so the shipped
// index.html stays byte-identical to the web build. It renders nothing unless an update is
// published, and it calls only the bridge preload.js exposes (window.aethonUpdater).
(function () {
  if (window.__otaCard) return;
  window.__otaCard = 1;
  var U = window.aethonUpdater;
  if (!U || typeof U.check !== 'function') return;

  function card(info) {
    var d = document.createElement('div');
    d.id = 'otaCard';
    d.style.cssText = 'position:fixed;right:14px;bottom:14px;z-index:2147483646;width:288px;background:#100c12;color:#eef1ff;border:1px solid rgba(255,45,149,.5);border-radius:10px;padding:14px;font:400 13px/1.5 system-ui,sans-serif;box-shadow:0 12px 40px rgba(0,0,0,.55)';
    d.innerHTML =
      '<div style="font-weight:700;letter-spacing:.04em;font-size:12px;color:#ff2d95">PRISM ' + String(info.version || '') + '</div>' +
      '<div style="margin:6px 0 10px">A new version is ready to install.</div>' +
      '<div style="display:flex;gap:8px"><button id="otaGo" style="flex:1;background:linear-gradient(90deg,#ff2d95,#ff8a3d);border:0;color:#fff;font-weight:700;padding:8px;border-radius:7px">Install</button>' +
      '<button id="otaNo" style="background:transparent;border:1px solid rgba(255,255,255,.18);color:#c9c3ce;padding:8px;border-radius:7px">Later</button></div>' +
      '<div id="otaSt" style="margin-top:8px;font-size:12px;color:#8b93b8;min-height:16px"></div>';
    document.body.appendChild(d);
    var st = d.querySelector('#otaSt');
    d.querySelector('#otaNo').onclick = function () { d.remove(); };
    d.querySelector('#otaGo').onclick = function () {
      st.textContent = 'Downloading...';
      try {
        U.onProgress(function (p) { if (p && typeof p.pct === 'number') st.textContent = 'Downloading ' + Math.round(p.pct) + '%'; });
        Promise.resolve(U.apply()).then(function (r) {
          if (r && r.ok) st.textContent = r.restarting ? 'Restarting...' : 'Installed. Restart PRISM.';
          else if (r && r.reason === 'checksum') st.textContent = 'Download was damaged. Try again.';
          else if (r && (r.reason === 'launch' || r.reason === 'open')) st.textContent = 'Could not start the installer' + (r.error ? ': ' + r.error : '.') + ' - the download is in your temp folder.';
          else st.textContent = 'Nothing to install.';
        }).catch(function () { st.textContent = 'Could not install.'; });
      } catch (e) { st.textContent = 'Could not install.'; }
    };
  }

  setTimeout(function () {
    /* MANUAL, BECAUSE THE CARD IS THE PERSON ASKING. The app checks at startup and that check sets the
       updater's cooldown, so a bare check() here answers {"skipped":true,"why":"checked-recently"} and the card
       never shows - measured on IDENT's Windows sweep 51281462289, where the log said "offering 2.2.86" twice
       and the proof found no control for 120 s. The same line was copied into every card in the fleet. */
    try { Promise.resolve(U.check({ manual: true })).then(function (i) { if (i && i.available) card(i); }).catch(function () {}); } catch (e) {}
  }, 4000);
})();
