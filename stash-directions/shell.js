/* STASH directions - the only thing the ten pages share besides core.js: a way back to the index, and the
 * language and theme switches. Each page styles these in its own world; nothing else is shared, because ten
 * directions that share a navigation bar are one direction with ten colours.
 */
(function () {
  'use strict';

  function mount(current, opts) {
    opts = opts || {};
    var host = document.getElementById('shell');
    if (!host) return;
    host.className = 'shellbar ' + (opts.cls || '');
    /* One switch, and it says what it does.
     *
     * It used to be two: a bare "ع" for the language and an Arabic word for day/night. Read together they
     * looked like one control with the wrong word on it, and the word happened to be the one for "day", not
     * the one for Arabic. The theme button is gone because every direction now sets its own world before it
     * paints: a switch that fights the page it sits on is not a feature. The language button names the
     * language it switches to, in that language. */
    host.innerHTML =
      '<a class="shellback" href="index.html" aria-label="directions">' +
        (opts.back || '‹') +
      '</a>' +
      '<span class="grow"></span>' +
      '<button class="shellbtn" id="langBtn" type="button">' +
        (window.Stash.lang() === 'ar' ? 'EN' : 'عربي') + '</button>';
    document.getElementById('langBtn').addEventListener('click', function () { window.Stash.toggleLang(); refresh(); });
    refresh();
    /* The bar is mounted before the page sets its own language, so the label was drawn from whatever the core
       started with and then never corrected: the switch read "EN" on an English page. These two passes catch
       the language the page chose, without the page having to know the bar exists. */
    setTimeout(refresh, 0);
    setTimeout(refresh, 300);
    function refresh() {
      var l = document.getElementById('langBtn');
      if (l) l.textContent = window.Stash.lang() === 'ar' ? 'EN' : 'عربي';
    }
  }

  window.Shell = { mount: mount };
})();
