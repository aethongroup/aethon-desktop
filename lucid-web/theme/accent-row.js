/* The colour row: six palettes plus the product's own, saved on the device and restored on the next launch.
 *
 * Everything product-specific is an attribute rather than a constant in this file, because the same file
 * is meant to serve the next product: data-key names the storage entry, data-default and data-default-on
 * are the product's own accent in night and day, data-palettes is the list, and data-row is where it
 * mounts. A copy written against another product's key would appear to work while saving nothing, which is
 * the failure this parameterisation exists to make impossible.
 *
 * The row never touches the app's state: it writes its own key and sets data-pal on <html>, which is what
 * the palettes stylesheet reads. With no choice saved, nothing is set and the look is the look that shipped.
 */
(function () {
  'use strict';
  var s = document.currentScript;
  if (!s) return;
  var KEY = s.getAttribute('data-key') || 'accent.palette';
  var DEF = s.getAttribute('data-default') || '';
  var DEF_ON = s.getAttribute('data-default-on') || DEF;
  var ROW = s.getAttribute('data-row') || '[data-accent-row]';
  var NAMES = (s.getAttribute('data-palettes') || 'violet,silver,emerald,amber,rose,ocean').split(',');

  function read() { try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; } }
  function write(v) { try { if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); } catch (e) {} }

  function apply(pal) {
    var root = document.documentElement;
    if (pal) { root.setAttribute('data-pal', pal); } else { root.removeAttribute('data-pal'); }
  }

  function swatchColour(pal, row) {
    /* Read from the stylesheet rather than duplicated here: one definition of a palette's colour, in the
       file that defines the palette. A copy in this file would drift the first time a colour was tuned. */
    var probe = document.createElement('div');
    probe.setAttribute('data-pal', pal || 'violet');
    probe.style.display = 'none';
    row.appendChild(probe);
    var c = getComputedStyle(probe).getPropertyValue('--accent').trim();
    row.removeChild(probe);
    return c;
  }

  function mount() {
    var row = document.querySelector(ROW);
    if (!row || row.dataset.mounted === '1') return !!row;
    row.dataset.mounted = '1';
    row.className = 'accent-row';

    function paint() {
      var cur = read();
      row.innerHTML = '';
      /* "Current" is the product's own accent: choosing it clears the palette rather than pinning one, so
         the app follows its own default if that default is ever tuned. */
      [''].concat(NAMES).forEach(function (pal) {
        var hit = document.createElement('button');
        hit.type = 'button';
        hit.className = 'accent-hit';
        var dot = document.createElement('span');
        dot.className = 'accent-swatch' + ((cur || '') === pal ? ' cur' : '');
        var colour = pal ? swatchColour(pal, row) : DEF;
        if (!colour) colour = DEF;
        dot.style.setProperty('--c', colour);
        hit.appendChild(dot);
        hit.setAttribute('aria-label', pal || 'current');
        hit.dataset.pal = pal;
        hit.addEventListener('click', function () {
          write(pal);
          apply(pal);
          paint();
          try { document.dispatchEvent(new CustomEvent('accent-row:change', { detail: { palette: pal } })); } catch (e) {}
        });
        row.appendChild(hit);
      });
    }
    paint();
    return true;
  }

  apply(read());
  /* The appearance sheet is rebuilt on every open, so the row is re-mounted whenever it appears. */
  if (!mount()) {
    var mo = new MutationObserver(function () { mount(); });
    mo.observe(document.documentElement, { childList: true, subtree: true });
  }
})();
