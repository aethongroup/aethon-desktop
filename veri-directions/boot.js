/* VERI — boot: URL flags for testing, the mark, and the demo seed used for the screenshots. */
window.MARK = '<svg class="v-mark" viewBox="0 0 40 40" aria-hidden="true">' +
  '<defs><linearGradient id="vmg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7c4dff"/><stop offset="1" stop-color="#3fe4ff"/></linearGradient></defs>' +
  '<path d="M20 2.6l15 8.6v17.6L20 37.4 5 28.8V11.2z" fill="none" stroke="url(#vmg)" stroke-width="1.8" opacity=".9"/>' +
  '<path d="M12.6 12.6 20 27.4l7.4-14.8" fill="none" stroke="url(#vmg)" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round"/></svg>';

(function () {
  var Q = new URLSearchParams(location.search);
  V.init();
  if (Q.get("lang")) V.setLang(Q.get("lang"));
  if (Q.get("theme")) V.setTheme(Q.get("theme"));
  window.DEMO = Q.get("demo") === "1";
  window.SEED = window.DEMO || Q.get("seed") === "1";
  if (window.DEMO) { V.toast = function () {}; }
  document.addEventListener("DOMContentLoaded", function () {
    document.querySelectorAll(".mk").forEach(function (n) { n.innerHTML = window.MARK; });
  });
  /* ready(fn): resolves after files are loaded (and seeded in demo/seed mode) */
  window.ready = function (fn) {
    var p = V.files().then(function (f) {
      if (!f.length && window.SEED) return V.sample().then(function () { return V.files(); });
      return f;
    });
    if (window.DEMO) {
      p = p.then(function (fs) {
        if (!V.links().length && fs.length) return V.shareLink(fs[0].id, { days: 7, download: true }).then(function () { return V.files(); });
        return fs;
      }).then(function (fs) {
        var done = V.activity().some(function (a) { return a.kind === "downloadDone"; });
        if (!done && fs.length) return V.download(fs[0].id).then(function () { return fs; }).catch(function () { return fs; });
        return fs;
      });
    }
    return p.then(fn).catch(function (e) { console.error(e); fn([]); });
  };
})();
