/* Single source for the story card meta line. The deploy gate runs this same file. */
window.MK_META = (function () {
  var AR = '٠١٢٣٤٥٦٧٨٩';
  function num(n, lang) {
    n = String(n);
    if (lang !== 'ar') return n;
    return n.replace(/[0-9]/g, function (d) { return AR[+d]; });
  }
  function ranges(story) {
    if (story.ranges && story.ranges.length) return story.ranges.map(function (e) {
      var s = (story.surahs || []).filter(function (x) { return x.n === e.k; })[0] || {};
      return { k: e.k, min: e.min, max: e.max, count: e.count, ar: s.ar || '', en: s.en || '' };
    });
    var order = [], map = {};
    (story.scenes || []).forEach(function (sc) {
      (sc.ayahs || []).forEach(function (a) {
        var e = map[a.k];
        if (!e) { e = map[a.k] = { k: a.k, min: a.a, max: a.a, list: [] }; order.push(e); }
        if (a.a < e.min) e.min = a.a;
        if (a.a > e.max) e.max = a.a;
        e.list.push(a.a);
      });
    });
    return order.map(function (e) {
      var s = (story.surahs || []).filter(function (x) { return x.n === e.k; })[0] || {};
      return { k: e.k, min: e.min, max: e.max, count: e.list.length, ar: s.ar || '', en: s.en || '' };
    });
  }
  function rangeText(e, lang) {
    if (e.min === e.max) return num(e.min, lang);
    return num(e.min, lang) + '-' + num(e.max, lang);
  }
  function rangeHtml(e, lang) {
    /* isolate the numeric range LTR so bidi cannot reorder start and end */
    return '<bdi dir="ltr" class="rng">' + rangeText(e, lang) + '</bdi>';
  }
  function rangeLabel(story, lang) {
    return ranges(story).map(function (e) {
      var nm = (lang === 'ar' ? e.ar : e.en) || ('#' + e.k);
      return nm + ' ' + rangeText(e, lang);
    }).join(' · ');
  }
  function count(story) {
    var n = 0;
    (story.scenes || []).forEach(function (sc) { n += (sc.ayahs || []).length; });
    return n;
  }
  function durLabel(sec, lang) {
    sec = Math.max(0, Math.round(sec || 0));
    var m = Math.floor(sec / 60), s = sec % 60;
    if (lang === 'ar') return num(m, lang) + ' د ' + num(s, lang) + ' ث';
    return m + 'm ' + s + 's';
  }
  return { ranges: ranges, rangeLabel: rangeLabel, rangeText: rangeText, rangeHtml: rangeHtml, count: count, durLabel: durLabel, num: num };
})();
