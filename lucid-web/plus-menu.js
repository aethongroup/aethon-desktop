/* One plus, three actions.
 *
 * His words: «مش مظبوطين وخليهم كلهم في مكان واحد زي كدا +» - the three icons beside the field were three
 * unrelated things, and the paperclip was drawn in the accent colour while the other two were grey. So they
 * live behind one +, drawn to the same weight and the same colour.
 *
 * The three originals are hidden rather than removed: the attach input, the web toggle and the notebook's
 * button are each owned by other code, and moving their behaviour here would mean two owners for one control.
 * This clicks them.
 */
(function () {
  'use strict';
  var btn = document.getElementById('plusBtn');
  var menu = document.getElementById('plusMenu');
  if (!btn || !menu) return;

  function close() {
    menu.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
  }
  function open() {
    menu.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    var first = menu.querySelector('.plus-item');
    if (first) try { first.focus({ preventScroll: true }); } catch (e) {}
  }

  btn.addEventListener('click', function (e) {
    e.preventDefault();
    if (menu.hidden) open(); else close();
  });

  menu.addEventListener('click', function (e) {
    var item = e.target.closest('.plus-item');
    if (!item) return;
    var what = item.dataset.plus;
    close();
    if (what === 'attach') {
      var input = document.getElementById('fileInput');
      if (input) input.click();
    } else if (what === 'web') {
      var web = document.getElementById('webChip');
      if (web) web.click();
    } else if (what === 'notebook') {
      var nb = document.querySelector('.nb-open');
      if (nb) nb.click();
    }
  });

  document.addEventListener('click', function (e) {
    if (menu.hidden) return;
    if (e.target === btn || btn.contains(e.target) || menu.contains(e.target)) return;
    close();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !menu.hidden) { close(); btn.focus(); }
  });
})();
