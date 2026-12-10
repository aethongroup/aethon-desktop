/* Arabic tracking reset.
 *
 * Arabic letters join. letter-spacing puts air between letters that are meant to touch, so a tracked
 * Arabic word paints as separated letters; a negative value breaks the same join from the other side,
 * pulling letters into each other. Size does not make it safe, only harder to notice.
 *
 * The rule, and it is the whole of it: any element whose text contains an Arabic letter gets its
 * letter-spacing reset to normal, in both directions, inline, and the pass re-runs whenever the DOM
 * changes. Written from tools/arabic-tracking.md in aethongroup/datumhq at 2daafb2a.
 *
 * Detection is the Unicode block against the element's rendered text, not the page's language or
 * direction: lang="ar" misses an Arabic name inside an English document, and dir="rtl" includes
 * Hebrew, which is right-to-left but does not join. The element's textContent, not only its own text
 * nodes, because a row whose Arabic label sits in a child still carries the tracking that loosens it.
 *
 * Two departures from the reference, both because of what this tree already contains:
 *   - the reset is set with !important, because styles.css carries `html[dir="rtl"] .brand-txt b
 *     {letter-spacing:.14em!important}` and an important stylesheet rule beats a plain inline one;
 *   - nothing here edits the stylesheet. The CSS rule stays as it is and this pass overrides it, so a
 *     later edit to a CSS rule cannot bring the defect back.
 */
(function () {
  'use strict';
  if (window.__lucidArabicTracking) return;
  window.__lucidArabicTracking = true;

  var AR = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
  var SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, OPTION: 1, BDI: 1 };

  function untrack() {
    var els = document.querySelectorAll('*');
    for (var i = 0; i < els.length; i++) {
      var e = els[i];
      if (SKIP[e.tagName]) continue;
      if (!AR.test(e.textContent || '')) {
        /* The text was Arabic and is not any more: this app switches language in place, so the same
           node carries the other language a second later. Hand the element back to the stylesheet
           instead of leaving a rule behind that nothing asked for - otherwise the English equivalent
           of an Arabic label keeps the reset and check four fails. */
        if (e.hasAttribute && e.hasAttribute('data-lucid-ar')) {
          e.style.removeProperty('letter-spacing');
          e.removeAttribute('data-lucid-ar');
        }
        continue;
      }
      var ls;
      try { ls = getComputedStyle(e).letterSpacing; } catch (err) { continue; }
      /* Both signs: parseFloat('normal') is NaN, so the explicit 'normal' test keeps the second run
         from rewriting what the first one set - which is also what stops the observer feeding itself. */
      if (!ls || ls === 'normal' || isNaN(parseFloat(ls)) || parseFloat(ls) === 0) continue;
      try { e.style.setProperty('letter-spacing', 'normal', 'important'); } catch (err) { e.style.letterSpacing = 'normal'; }
      e.setAttribute('data-lucid-ar', '');
    }
  }

  var timer = null;
  function soon() {
    if (timer) clearTimeout(timer);
    timer = setTimeout(function () { timer = null; try { untrack(); } catch (e) { } }, 90);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', untrack);
  else untrack();
  document.addEventListener('click', soon, true);
  document.addEventListener('hashchange', soon);
  addEventListener('load', soon);
  if (window.MutationObserver) {
    new MutationObserver(soon).observe(document.documentElement, {
      subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['lang', 'dir']
    });
  }
})();
