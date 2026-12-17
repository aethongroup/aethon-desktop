/* <datum-opening lang="en" label="DATUM Technology Group"></datum-opening>
   Mounts the lockup, plays one settle, then holds with the progress line running
   until release() is called. Nothing here waits on the network: the lockup is in the
   first paint, so a slow machine sees the mark rather than a blank screen. */
(function(){
  var MARK = '<svg viewBox="0 0 64 64" aria-hidden="true">' +
    '<path d="M4 4h26v10A26 26 0 0 1 4 30z" fill="currentColor"/>' +
    '<path d="M34 4h26v26H44A10 10 0 0 1 34 20z" fill="currentColor" opacity=".78"/>' +
    '<circle cx="17" cy="47" r="13" fill="currentColor" opacity=".78"/>' +
    '<path d="M34 34h26v26H34z" fill="currentColor" opacity=".92"/></svg>';
  function build(lang, label){
    var rtl = (lang||'en').slice(0,2).toLowerCase() === 'ar';
    var word = rtl
      ? '<span>داتم</span>'
      : '<span>D</span><span class="datum-open__mark">'+MARK+'</span><span>T</span><span>U</span><span>M</span>';
    if (rtl) word = '<span class="datum-open__mark">'+MARK+'</span>' + word;
    return '<div class="datum-open__lockup"><div class="datum-open__word">'+word+'</div>' +
      '<div class="datum-open__label">'+(label||(rtl?'مجموعة DATUM التقنية':'DATUM Technology Group'))+'</div>' +
      '<div class="datum-open__progress"><i></i></div></div>';
  }
  function Opening(el){
    this.el = el;
    el.setAttribute('dir', (el.getAttribute('lang')||'en').slice(0,2).toLowerCase()==='ar' ? 'rtl':'ltr');
    el.innerHTML = build(el.getAttribute('lang'), el.getAttribute('label'));
    var px = parseFloat(getComputedStyle(el).getPropertyValue('--datum-open-size')) || 64;
    if (px < 18) el.classList.add('datum-open--mark-only');
    el.setAttribute('role','status');
    el.setAttribute('aria-live','polite');
  }
  Opening.prototype.release = function(){ var e=this.el; e.setAttribute('data-done','1');
    setTimeout(function(){ e.style.display='none'; }, 340); };
  window.DatumOpening = Opening;
  if (document.currentScript && document.currentScript.hasAttribute('data-auto')) {
    var el = document.createElement('div');
    el.className = 'datum-open';
    el.setAttribute('lang', document.documentElement.lang || 'en');
    document.body.appendChild(el);
    var o = new Opening(el);
    window.datumOpening = o;
  }
})();
