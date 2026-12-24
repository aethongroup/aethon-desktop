/* THE REFERENCE ITEMS REACH THE PAGE THE SAME WAY THEY REACH THE PHONE.
 *
 * content-items.js holds the 500-per-subject items and content.js holds the owner's lessons, and this file joins
 * them in one place so no screen has to know there are two files. It also stamps the count on each subject, from
 * the same arrays the build counts, so the number a student sees and the number the build refuses on cannot drift.
 *
 * It runs between the two data files and app.js, in that order, in index.html. */
(function () {
  var items = window.CONTENT_ITEMS;
  var content = window.CONTENT;
  if (!content || !content.subjects) return;
  for (var i = 0; i < content.subjects.length; i++) {
    var s = content.subjects[i];
    var mine = items && items[s.id];
    if (!mine) { s.itemCount = 0; continue; }
    s.items = mine;
    var n = 0;
    for (var k in mine) if (Object.prototype.hasOwnProperty.call(mine, k)) n += (mine[k] || []).length;
    s.itemCount = n;
  }
})();
