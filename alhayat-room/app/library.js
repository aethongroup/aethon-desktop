/* المكتبة - the library inside the room.
 * The books are data, not pages: one JSON per book under lib/books/, a catalogue that carries only what the shelf
 * draws, and a search index of every chapter. The reader draws them in the room's own markup so a book opened here
 * looks like the app it is inside, and works with no network once the service worker has the files.
 *
 * WHERE THE MATERIAL LIVES. On the reading surface only. The shelf is one plain surface for every book - no material,
 * no chip - and the material a book carries is applied when it is opened (viewBook, viewChapter). The five choices in
 * settings are unchanged, including "room", which still means the book looks like the rest of Al-Hayat.
 *
 * THE FOUR LOOKS. materials.json assigns a material to each book (6 زجاج, 7 مجلة, 8 مصباح) and names the override
 * values: "auto", 6, 7, 8 and "room". "room" is not a fourth palette - it is the ABSENCE of a material, and the reader
 * styles from the room's own tokens. A hardcoded copy of the room's colours would drift the first time the room changed.
 *
 * THE TEXT ARRIVES WITH ITS BIDI ISOLATION MARKS. The library build wraps Latin runs in LRI/PDI; they are left exactly
 * as they are, because stripping them is what scrambles "hello.c" inside an Arabic sentence.
 */
window.LIB = (function () {
  const BASE = "lib/";
  const LSKEY = "ah.booklook";
  /* ONE BOOK'S OWN CHOICE, ON TOP OF THE ROOM-WIDE ONE. Kept by book id, and the same four values the library's
     own فهرس page offers. A pick wins over the settings; a book set back to "زي المكتبة" carries no pick at all,
     which is how it follows the settings again - there is no third state to keep in step. */
  const PICKKEY = "ah.bookpick";
  let cat = null, mat = null, idx = null;
  const cache = Object.create(null);
  const j = (u) => fetch(u, { cache: "force-cache" }).then((r) => { if (!r.ok) throw new Error(u); return r.json(); });
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  async function load() {
    if (!cat) cat = await j(BASE + "catalogue.json");
    if (!mat) mat = await j(BASE + "materials.json");
    return cat;
  }
  async function book(id) {
    id = String(id);
    if (!cache[id]) cache[id] = await j(BASE + "books/" + id + ".json");
    return cache[id];
  }
  function setting() {
    try { const v = JSON.parse(localStorage.getItem(LSKEY) || '"auto"'); return v == null ? "auto" : v; } catch (e) { return "auto"; }
  }
  function setSetting(v) { try { localStorage.setItem(LSKEY, JSON.stringify(v)); } catch (e) {} }
  /* THE MATERIAL IS THE BOOK'S OWN, NOT A MAP IN THIS DIRECTORY. Until 2026-12-26 the reader carried its own assignment
     in materials.json's `auto` map, so the library tree and this reader were two sources for one fact: a book the
     library lane moved to another material kept the old one here until somebody remembered to edit the map as well.
     The library now writes the material into books/<id>.json beside the id, which is the copy this reader already
     loads, so it reads that and nothing else. 6 is the default for a book that carries none - glass is what a fresh
     open shows - and `mat` is still read for the material's NAME, which is a label and not an assignment. */
  function picks() {
    try { const v = JSON.parse(localStorage.getItem(PICKKEY) || "{}"); return v && typeof v === "object" ? v : {}; } catch (e) { return {}; }
  }
  function pickOf(id) {
    const v = picks()[String(id)];
    return (v === "6" || v === "7" || v === "8" || v === "room") ? v : "";
  }
  function setPick(id, v) {
    const p = picks();
    if (v === "6" || v === "7" || v === "8" || v === "room") p[String(id)] = v; else delete p[String(id)];
    try { localStorage.setItem(PICKKEY, JSON.stringify(p)); } catch (e) {}
  }
  function materialFor(b) {
    /* the book's own choice first, and it is never overwritten by the settings: this is the one place the two
       orders could disagree, so it is the one place the order is written down */
    if (b && b.id != null) { const p = pickOf(b.id); if (p) return p; }
    const s = setting();
    if (s === "room") return "room";
    if (s === "auto") { const m = b && b.material; return m == null || m === "" ? "6" : String(m); }
    return String(s);
  }
  function materialName(m) {
    if (m === "room") return "مظهر الحياة";
    return (mat && mat.names && mat.names[m]) || ("مظهر " + m);
  }
  function block(b) {
    const t = b.t;
    if (t === "p") return '<p class="lb-p">' + b.x + "</p>";
    if (t === "note") return '<div class="lb-note">' + (b.x || "") + "</div>";
    if (t === "steps") return '<ol class="lb-steps">' + (b.items || []).map((i) => "<li>" + i + "</li>").join("") + "</ol>";
    if (t === "list") return '<ul class="lb-list">' + (b.items || []).map((i) => "<li>" + i + "</li>").join("") + "</ul>";
    if (t === "code") return '<pre class="lb-code" dir="ltr"><code>' + esc(b.x) + "</code></pre>";
    if (t === "out") return '<pre class="lb-out" dir="ltr"><code>' + esc(b.x) + "</code></pre>";
    return "";
  }
  function chapterHtml(c) {
    const secs = (c.sections || []).map((s) => (s.h ? '<h3 class="lb-h">' + s.h + "</h3>" : "") + (s.blocks || []).map(block).join("")).join("");
    const ex = (c.exercises || []).length
      ? '<section class="lb-ex"><div class="sect-h"><h2>تمارين</h2><span>' + c.exercises.length + " تمرين</span></div>" +
        c.exercises.map((e, i) => '<div class="lb-exq"><div class="qn">' + String(i + 1).padStart(2, "0") + "</div><div>" +
          (e.q || e.x || "") + (e.a ? '<div class="lb-a">' + e.a + "</div>" : "") + "</div></div>").join("") + "</section>" : "";
    const sum = (c.summary || []).length
      ? '<section class="lb-sum"><div class="sect-h"><h2>الخلاصة</h2></div><ul class="lb-list">' +
        c.summary.map((s) => "<li>" + (s.x || s) + "</li>").join("") + "</ul></section>" : "";
    return secs + ex + sum;
  }
  /* THE MATERIALS INVERT WITH THE ROOM. Their contract names the dark variant `night` (class="night" on the element, or
     data-theme="night" on an ancestor), while the room stores its theme as light|dark. So the reader adds `night` when
     the room is LIGHT: that is the inversion that keeps a book readable in the day room - their night set is paper-white
     slabs with dark ink, which is what a light page needs, and their day set (black slab, cream paper) is what the dark
     room wants. Getting this backwards is why a black magazine slab would sit on a white page. */
  /* WHICH MATERIALS INVERT, AND WHY IT IS NOT ALL OF THEM. Their `night` set is not "the dark room variant"; it is the
     variant that stays readable on the ground it sits on. In the room's light mode the ground is a white page, so a material
     inverts only when its day set would be unreadable there: the magazine (a black slab) and the glass (a smoked pane) do,
     and the lamp does not - its cream paper with dark ink is already readable on white, and inverting it put a lit lamp in a
     dark room on a white page. Measured in the light room: lamp rows went brown slabs until this became per-material. */
  const INVERTS = { 6: true, 7: true };
  function inverts(m) {
    return INVERTS[m] === true && document.documentElement.getAttribute("data-theme") === "light";
  }
  /* THE READING SURFACE IS WHERE A MATERIAL IS APPLIED NOW. With no material on the shelf rows, this wrapper is the
     only element that names one, so it also has to carry the inversion: `night` follows the material's own rule
     (INVERTS) instead of being added to every wrapper in the light room, which is what put a lit lamp on a white page. */
  function shell(m, inner) {
    return '<div class="lib' + (inverts(m) ? " night" : "") + '" data-mat="' + esc(m) + '">' + inner + "</div>";
  }

  /* THE LIBRARY'S OWN PICKER, DRAWN HERE. Same place (last thing on the فهرس page, under the chapter list), same
     four entries with "زي المكتبة" first and marked, same order, same marking, same storage behaviour. He asked for
     this control by asking why there was no choice at all, and two readers with two pickers is how the room and the
     library came to disagree about material in the first place - so it is the library's markup and the library's
     swatches, not a second design of them. */
  const PICK_NAME = { "6": "زجاج", "7": "مجلة", "8": "مصباح" };
  function matPicker(id) {
    const cur = pickOf(id);
    const opt = (v, label, sw) =>
      '<button type="button" class="mp' + (cur === v ? " on" : "") + '" data-pick="' + v +
      '" role="radio" aria-checked="' + (cur === v ? "true" : "false") + '">' + sw + "<b>" + label + "</b></button>";
    return '<div class="matpick" data-for="' + esc(id) + '" role="radiogroup" aria-label="مظهر الكتاب">' +
      '<div class="mp-lab">مظهر الكتاب</div>' +
      '<div class="mp-row">' +
      opt("", "زي المكتبة", '<span class="sw sw-auto"><i class="b1"></i><i class="b2"></i><i class="b3"></i></span>') +
      opt("6", PICK_NAME["6"], '<span class="sw sw-6"><i></i></span>') +
      opt("7", PICK_NAME["7"], '<span class="sw sw-7"><i></i></span>') +
      opt("8", PICK_NAME["8"], '<span class="sw sw-8"><i></i></span>') +
      "</div></div>";
  }

  async function viewShelf() {
    await load();
    const books = cat.books.map((b) => {
      const m = materialFor(b);
      /* THEIR MARKUP, NOT MINE. The three stylesheets hang on .row with .n / .m > b / .m > span / .c / .mt, so the card is
         written that way and the material files do the drawing. A private class name would have meant rewriting their CSS. */
      /* `night` ON THE ROW ITSELF, not only on the wrapper. Their rule is [data-mat="7"].night - one element carrying both -
         so a class on an ancestor .lib never reaches a row that names its own material. Measured: in the light room the
         magazine rows stayed black slabs until this class sat on the row. */
      /* ONE SURFACE ON THE SHELF, THE MATERIAL INSIDE THE BOOK. He asked for the shelf to stop drawing a material on
         every row: the row carries no data-mat, no night class and no material chip, so all thirty-four rows are the
         room's own card, identical. The material is still the book's - it is applied by the reading surface below
         (viewBook and viewChapter), which is where he wants it. The five choices in settings are untouched. */
      return '<button class="row" data-lib="book" data-book="' + esc(b.id) + '">' +
        '<span class="n">' + esc(b.id) + "</span>" +
        '<span class="m"><b>' + esc(b.title) + "</b><span>" + (b.chapters ? b.chapters.length : 0) + " فصل · " + (b.minutes || 0) + " دقيقة</span></span>" +
        '<span class="c">‹</span></button>';
    }).join("");
    /* THE COUNT IS NOT A LABEL ON ITS OWN. It read "34" beside المكتبة and nothing said what 34 counted, so it read as
       a stray number - his word on the 11:48 frame. The number stays in the app's own Latin digits, the way every other
       count on this screen is written (20 فصل, 6 دقيقة), and the word beside it says what it counts. */
    return shell("room", '<div class="sect-h"><h2>المكتبة</h2><span>' + cat.books.length + " كتاب</span></div>" +
      '<div class="lib-search"><input id="libQ" placeholder="ابحث في المكتبة" aria-label="ابحث في المكتبة"><div id="libQr" class="lib-qr"></div></div>' +
      '<div class="lib-shelf">' + books + "</div>");
  }
  async function viewBook(id) {
    await load();
    const b = await book(id), m = materialFor(b);
    const chs = (b.chapters || []).map((c) => '<button class="row" data-lib="ch" data-book="' + esc(b.id) + '" data-ch="' + esc(c.n) + '">' +
      '<span class="n">' + esc(c.n) + '</span><span class="m"><b>' + esc(c.title) + '</b><span>' + (c.minutes || 0) + ' دقيقة</span></span><span class="c">‹</span></button>').join("");
    return shell(m, '<button class="back" data-lib="shelf">→ المكتبة</button>' +
      '<div class="lib-hd"><h2>' + esc(b.title) + "</h2>" + (b.intro ? '<p class="lb-p">' + b.intro + "</p>" : "") +
      '<div class="lib-meta">' + esc(materialName(m)) + " · " + (b.chapters || []).length + " فصل</div></div>" +
      '<div class="lib-chs">' + chs + "</div>" + matPicker(b.id));
  }
  async function viewChapter(id, n) {
    await load();
    const b = await book(id);
    const c = (b.chapters || []).find((x) => String(x.n) === String(n));
    if (!c) return shell(materialFor(b), '<div class="empty">الفصل مش موجود</div>');
    const m = materialFor(b), i = (b.chapters || []).indexOf(c);
    const prev = b.chapters[i - 1], next = b.chapters[i + 1];
    return shell(m, '<button class="back" data-lib="book" data-book="' + esc(b.id) + '">→ ' + esc(b.title) + "</button>" +
      '<div class="lib-hd"><div class="lib-meta">' + esc(b.title) + " · الفصل " + esc(c.n) + "</div><h2>" + esc(c.title) + "</h2>" +
      (c.goal ? '<div class="goal"><b>الهدف:</b> ' + c.goal + "</div>" : "") + "</div>" +
      '<article class="lb-body">' + chapterHtml(c) + "</article>" +
      '<div class="lib-nav">' + (prev ? '<button class="ah-btn ghost" data-lib="ch" data-book="' + esc(b.id) + '" data-ch="' + esc(prev.n) + '">→ ' + esc(prev.title) + "</button>" : "") +
      (next ? '<button class="ah-btn ghost" data-lib="ch" data-book="' + esc(b.id) + '" data-ch="' + esc(next.n) + '">' + esc(next.title) + " ←</button>" : "") + "</div>");
  }
  async function search(q) {
    if (!idx) idx = await j(BASE + "search-index.json");
    const t = String(q || "").trim();
    if (t.length < 2) return "";
    const hits = [];
    for (const e of idx.entries) {
      if ((e.t && e.t.indexOf(t) >= 0) || (e.x && e.x.indexOf(t) >= 0)) hits.push(e);
      if (hits.length >= 40) break;
    }
    if (!hits.length) return '<div class="lib-meta">مفيش نتيجة</div>';
    return hits.map((e) => '<button class="lib-hit" data-lib="ch" data-book="' + esc(e.b) + '" data-ch="' + esc(e.n) + '">' +
      '<span class="lib-meta">' + esc(e.bt) + " · " + esc(e.n) + "</span><span>" + esc(e.t) + "</span></button>").join("");
  }
  return { load: load, book: book, viewShelf: viewShelf, viewBook: viewBook, viewChapter: viewChapter, search: search, setting: setting, setSetting: setSetting, materialFor: materialFor, materialName: materialName, pickOf: pickOf, setPick: setPick };
})();
