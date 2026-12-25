/* THE REFERENCE ITEMS REACH THE PAGE THE SAME WAY THEY REACH THE PHONE.
 *
 * content-items.js holds the 500-per-subject items and content.js holds the owner's lessons, and this file joins
 * them in one place so no screen has to know there are two files. It also stamps the count on each subject, from
 * the same arrays the build counts, so the number a student sees and the number the build refuses on cannot drift.
 *
 * It runs between the two data files and app.js, in that order, in index.html. */
(function () {
  /* CALLED ON ARRIVAL, NOT ON LOAD. content.js is fetched by app.js after the page has parsed - so at the moment
   * this file runs, window.CONTENT does not exist yet and the join silently did nothing. Measured on the live host
   * 2026-12-24 23:07: every subject read itemCount undefined and topics 0, and the subject screen drew 1,410
   * characters with no معلومة in it while content-items.js (811 KB) sat loaded beside it. app.js now calls
   * ahMergeItems() the moment the course is in the page, and this file keeps the same call for a page that
   * already had it. */
  function merge() {
    var items = window.CONTENT_ITEMS;
    var content = window.CONTENT;
    if (!content || !content.subjects) return false;
    for (var i = 0; i < content.subjects.length; i++) {
      var s = content.subjects[i];
      var mine = items && items[s.id];
      if (!mine) { s.itemCount = 0; continue; }
      s.items = mine;
      var n = 0;
      for (var k in mine) if (Object.prototype.hasOwnProperty.call(mine, k)) n += (mine[k] || []).length;
      s.itemCount = n;
    }
    return true;
  }
  window.ahMergeItems = merge;

  /* THE LESSONS WE WRITE, MERGED THE SAME WAY. content-lessons.js holds them, one subject at a time. The order is fixed
     - the subject keys sorted, then each unit and lesson in the order it is written - so every build produces the same
     content, and a duplicate lesson id is refused BY NAME rather than one of them silently winning. A merge that quietly
     drops a lesson is a lesson a student never sees and nobody misses. */
  function mergeLessons() {
    var add = window.CONTENT_LESSONS, content = window.CONTENT;
    if (!add || !content || !content.subjects) return false;
    var seen = {};
    content.subjects.forEach(function (s) {
      (s.units || []).forEach(function (u) { (u.lessons || []).forEach(function (l) { seen[l.id] = s.id; }); });
    });
    Object.keys(add).sort().forEach(function (sid) {
      var block = add[sid] || {};
      var subj = null;
      for (var i = 0; i < content.subjects.length; i++) if (content.subjects[i].id === sid) { subj = content.subjects[i]; break; }
      if (!subj) {
        subj = { id: sid, code: String(sid).slice(0, 3).toUpperCase(), name: block.name || { ar: sid, en: sid },
                 desc: block.desc || { ar: "", en: "" }, units: [], items: {}, itemCount: 0 };
        content.subjects.push(subj);
      }
      (block.units || []).forEach(function (u) {
        (u.lessons || []).forEach(function (l) {
          if (seen[l.id]) throw new Error("content-lessons: the lesson id " + l.id + " is already in " + seen[l.id]);
          seen[l.id] = sid;
        });
        subj.units = subj.units || [];
        subj.units.push(u);
      });
    });
    return true;
  }
  window.ahMergeLessons = mergeLessons;

  merge();
  mergeLessons();
})();
