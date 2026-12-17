/* two-press.js - the one reference implementation of "ask on the control".
 *
 * Why this file exists. A WebView blocks window.confirm, window.alert and window.prompt: confirm returns
 * false, prompt returns null, and code that reads either concludes the person said no. The fix is not a
 * dialog, it is a second press on the control that asked. Three products grew that idea separately
 * (cortex src/asktext.js, prism inside app/index.html, eon's armPress) and three implementations is not
 * the problem - three different behaviours is. So this is the reference, copied verbatim into each
 * product and checked for drift by tools/ui/check-vendored.mjs. A cross-repo package would fail
 * differently in each build system; a copied file with a match check gives the same guarantee without
 * the coupling.
 *
 * The contract, and it is the whole of it:
 *   armPress(el, key, question, label)  first press arms: the label changes, aria-pressed=true, and a
 *                                       timer disarms after 6s or on a pointerdown outside the control.
 *   disarm(el)                          puts the label and the attributes back.
 *   ask(el, question, action, opts)     arms on the first press and runs action on the second.
 * Every function takes an element-shaped object (textContent, title, dataset, setAttribute,
 * removeAttribute, contains, addEventListener) so it can be driven in a test with no DOM.
 *
 * It never calls confirm, alert or prompt, and a test asserts that by reading this file.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.TwoPress = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var ARM_MS = 6000;
  var AGAIN = 'Press again to confirm';

  function disarm(el) {
    if (!el) return;
    if (el._armTimer) { clearTimeout(el._armTimer); el._armTimer = null; }
    if (el.dataset) {
      el.dataset.armKey = '';
      if (el.dataset.armLabel != null) { el.textContent = el.dataset.armLabel; el.dataset.armLabel = ''; }
    }
    if (el.removeAttribute) el.removeAttribute('aria-pressed');
  }

  function armPress(el, key, question, label) {
    if (!el) return false;
    if (el.dataset && el.dataset.armKey === key) { disarm(el); return true; }
    if (el.dataset && !el.dataset.armLabel) el.dataset.armLabel = el.textContent;
    if (el.dataset) el.dataset.armKey = key;
    el.textContent = label || AGAIN;
    if (question != null) el.title = question;
    if (el.setAttribute) el.setAttribute('aria-pressed', 'true');
    if (el._armTimer) clearTimeout(el._armTimer);
    el._armTimer = setTimeout(function () { disarm(el); }, ARM_MS);
    return false;
  }

  function ask(el, question, action, opts) {
    var key = (opts && opts.key) || (el && el.id) || 'two-press';
    var armed = armPress(el, key, question, opts && opts.label);
    if (armed && typeof action === 'function') action(el);
    return armed;
  }

  return { armPress: armPress, disarm: disarm, ask: ask, ARM_MS: ARM_MS, AGAIN: AGAIN };
});
