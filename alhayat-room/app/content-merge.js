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
  merge();
})();
