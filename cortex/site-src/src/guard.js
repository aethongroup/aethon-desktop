/* OMNIVERSE HTML guard — last line of defence for every `innerHTML =` / insertAdjacentHTML in the app.
 * The markup is parsed once, in an inert <template>, the resulting DOM is cleaned and only then moved into
 * the page (never re-serialised, so no mutation-XSS). The app uses no inline handlers, so nothing legitimate is lost. */
(function () {
  'use strict';
  if (typeof Element === 'undefined' || window.__omniGuard) return;
  var XHTML = 'http://www.w3.org/1999/xhtml';
  var BAD_TAGS = /^(script|iframe|frame|frameset|object|embed|applet|base|meta|portal|noembed|noframes)$/i;
  var URL_ATTRS = /^(href|src|xlink:href|action|formaction|data|poster|background|ping|codebase|longdesc|manifest|cite|usemap|lowsrc|dynsrc)$/i;
  var NATIVE_CTX = /^(template|textarea|style|script|title|noscript|iframe|xmp|plaintext|noembed|noframes|select|table|thead|tbody|tfoot|tr|colgroup)$/i;
  var ANIM = /^(animate|set|animatetransform|animatemotion)$/i;

  function dangerousUrl(v) {
    var s = String(v).replace(/[\u0000-\u0020\u007f-\u009f\u00ad\u200b-\u200f\u2028\u2029\ufeff]+/g, '').toLowerCase();
    return /^(javascript|vbscript|livescript|mocha):/.test(s) ||
      /^data:(?!image\/(png|jpe?g|gif|webp|avif|bmp|svg\+xml)[;,])/.test(s);
  }
  function cleanElement(el) {
    var tag = el.localName;
    if (BAD_TAGS.test(tag)) { el.remove(); return false; }
    if (ANIM.test(tag)) {
      var an = el.getAttribute('attributeName');
      if (an && /^(on|(xlink:)?href|formaction|srcdoc)/i.test(an)) { el.remove(); return false; }
    }
    var attrs = el.attributes;
    for (var i = attrs.length - 1; i >= 0; i--) {
      var a = attrs[i], n = a.name.toLowerCase();
      if (n.indexOf('on') === 0 || n === 'srcdoc') { el.removeAttribute(a.name); continue; }
      if (URL_ATTRS.test(n) && dangerousUrl(a.value)) { el.removeAttribute(a.name); continue; }
      if (n === 'style' && /expression\s*\(|javascript:|behavior\s*:|-moz-binding/i.test(a.value)) el.removeAttribute(a.name);
    }
    if (tag === 'use') {
      var h = el.getAttribute('href') || el.getAttribute('xlink:href');
      if (h && h.charAt(0) !== '#') { el.removeAttribute('href'); el.removeAttribute('xlink:href'); }
    }
    return true;
  }
  function cleanTree(root) {
    var w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT), n, list = [];
    while ((n = w.nextNode())) list.push(n);
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      if (!root.contains(el)) continue;                       // already removed with its parent
      if (cleanElement(el) && el.localName === 'template' && el.content) cleanTree(el.content);
    }
  }

  var proto = Element.prototype;
  var d = Object.getOwnPropertyDescriptor(proto, 'innerHTML');
  if (!d || !d.set) return;
  var nativeSet = d.set;

  Object.defineProperty(proto, 'innerHTML', {
    configurable: true, enumerable: d.enumerable, get: d.get,
    set: function (v) {
      var html = v === null ? '' : String(v);
      if (html.indexOf('<') < 0) { nativeSet.call(this, html); return; }
      if (this.namespaceURI !== XHTML || NATIVE_CTX.test(this.localName)) {      // keep native parsing context, clean in place
        nativeSet.call(this, html);
        cleanTree(this.localName === 'template' && this.content ? this.content : this);
        return;
      }
      try {
        var t = document.createElement('template');
        nativeSet.call(t, html);                                                  // inert: no loads, no handlers
        cleanTree(t.content);
        while (this.firstChild) this.removeChild(this.firstChild);                // (replaceChildren is missing on older WebViews)
        this.appendChild(t.content);
      } catch (err) {                                                             // never break the app: fall back to native + in-place clean
        nativeSet.call(this, html);
        cleanTree(this);
      }
    }
  });

  var nativeIAH = proto.insertAdjacentHTML;
  proto.insertAdjacentHTML = function (pos, html) {
    html = String(html);
    if (html.indexOf('<') < 0) return nativeIAH.call(this, pos, html);
    var t = document.createElement('template');
    nativeSet.call(t, html);
    cleanTree(t.content);
    var f = t.content, p = String(pos).toLowerCase();
    if (p === 'beforebegin') { if (this.parentNode) this.parentNode.insertBefore(f, this); }
    else if (p === 'afterbegin') this.insertBefore(f, this.firstChild);
    else if (p === 'beforeend') this.appendChild(f);
    else if (p === 'afterend') { if (this.parentNode) this.parentNode.insertBefore(f, this.nextSibling); }
    else throw new DOMException('The value provided (' + pos + ') is not one of beforebegin, afterbegin, beforeend, afterend.', 'SyntaxError');
  };
  Object.defineProperty(window, '__omniGuard', { value: true });
})();
