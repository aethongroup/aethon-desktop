/* Single source for the story card meta line. The deploy gate runs this same file. */
window.MK_META = (function () {
  var AR = '٠١٢٣٤٥٦٧٨٩';
  function num(n, lang) {
    n = String(n);
    if (lang !== 'ar') return n;
    return n.replace(/[0-9]/g, function (d) { return AR[+d]; });
  }
  /* The verses a story actually carries, as contiguous groups. A story that carries 6 and
     83-87 must say "6, 83-87": printing 6-87 would claim seventy-eight verses it does not
     have, which is the one kind of tidy this app cannot afford. */
  function runs(list) {
    var v = list.slice().sort(function (a, b) { return a - b; }), out = [], s = null, p = null;
    v.forEach(function (x) {
      if (s === null) { s = p = x; return; }
      if (x === p) return;
      if (x === p + 1) { p = x; return; }
      out.push([s, p]); s = p = x;
    });
    if (s !== null) out.push([s, p]);
    return out;
  }
  function segsOf(e) {
    return e.segs && e.segs.length ? e.segs : [[e.min, e.max]];
  }
  function ranges(story) {
    if (story.ranges && story.ranges.length) return story.ranges.map(function (e) {
      var s = (story.surahs || []).filter(function (x) { return x.n === e.k; })[0] || {};
      return { k: e.k, min: e.min, max: e.max, count: e.count, segs: segsOf(e), ar: s.ar || '', en: s.en || '' };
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
      return { k: e.k, min: e.min, max: e.max, count: e.list.length, segs: runs(e.list), ar: s.ar || '', en: s.en || '' };
    });
  }
  function segText(e, lang) {
    return segsOf(e).map(function (g) {
      return g[0] === g[1] ? num(g[0], lang) : num(g[0], lang) + '-' + num(g[1], lang);
    }).join(lang === 'ar' ? '، ' : ', ');
  }
  function rangeText(e, lang) { return segText(e, lang); }
  function rangeHtml(e, lang) {
    /* isolate the numeric groups LTR so bidi cannot reorder start and end */
    return '<bdi dir="ltr" class="rng">' + segText(e, lang) + '</bdi>';
  }
  function rangeLabel(story, lang) {
    return ranges(story).map(function (e) {
      var nm = (lang === 'ar' ? e.ar : e.en) || ('#' + e.k);
      return nm + ' ' + segText(e, lang);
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
  return { ranges: ranges, rangeLabel: rangeLabel, rangeText: rangeText, rangeHtml: rangeHtml,
           segText: segText, segsOf: segsOf, runs: runs, count: count, durLabel: durLabel, num: num };
})();
