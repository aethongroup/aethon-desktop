/* LUCID click probe.
   The gate has to know which control a tap reached, and until now it could not: the shipped app installs no
   WebChromeClient, so console.log never reaches logcat, and every tap in the device gate printed "reached
   NOTHING". The one channel that does reach logcat is the shell's own probe bridge (window.LucidAndroid.probe),
   which is how the keyboard and direction lines already arrive. This writes a click through that same bridge.

   Why it matters beyond bookkeeping: at 360 CSS px the microphone and the send control are both accent-filled
   and lit to within 0.05 of each other, so the gate cannot tell them apart from pixels and reports
   COULD-NOT-RUN over a control whose id it already knows. A tap the page can name is a tap the gate can
   believe.

   The line's shape is fixed because the gate greps it:
     probe=click tag=<tagname> id=<element id or ->

   Nothing here changes what a click does. It listens in the capture phase, never stops propagation, and a
   failure to report is swallowed: a probe that breaks the page it is measuring is worse than no probe. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.__lucidClickProbe = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* The element a person would say they pressed: the nearest thing that carries an identity, else the target
     itself. A tap on the send button's icon reports the button, not the <svg>. */
  function identify(el) {
    if (!el) return null;
    var named = el.closest ? el.closest('[id],button,a,[data-act],[data-copy-msg],[data-regen]') : null;
    var e = named || el;
    var tag = (e.tagName || '').toLowerCase();
    if (!tag) return null;
    return { tag: tag, id: e.id || '-' };
  }

  function format(el) {
    var f = identify(el);
    if (!f) return '';
    return 'probe=click tag=' + f.tag + ' id=' + f.id;
  }

  function bind(win, doc) {
    if (!win || !doc || !doc.addEventListener) return null;
    function report(line) {
      if (!line) return;
      try {
        if (win.LucidAndroid && win.LucidAndroid.probe) win.LucidAndroid.probe(line);
      } catch (e) { /* a probe that fails must not break the page */ }
      try {
        if (win.console && win.console.log) win.console.log(line);
      } catch (e) { /* same */ }
    }
    doc.addEventListener('click', function (e) {
      /* Capture phase and no preventDefault: the page's own handlers run exactly as they did before. */
      try { report(format(e.target)); } catch (err) { /* never let the probe raise into the page */ }
    }, true);
    return { format: format };
  }

  return { identify: identify, format: format, bind: bind };
});
