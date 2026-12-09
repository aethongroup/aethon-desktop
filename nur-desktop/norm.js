/* The one normaliser for search. app.js keeps qnorm for the Quran index, which
   data/qsearch.js is built with; check_search.js compares this file against its
   own copy so the two cannot drift. Loaded by index.html and by search-worker.js. */
(function (g) {
  g.NUR_NORM = function (s) {
    return (s || '').replace(/\u0670/g, '\u0627').replace(/[\u0610-\u061a\u064b-\u065f\u06d6-\u06ed\u0640]/g, '')
      .replace(/[أإآ]/g, 'ا').replace(/ا/g, '').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/و(?=ه)/g, '')
      .replace(/[^\u0600-\u06ff0-9a-zA-Z ]+/g, ' ').replace(/\s+/g, ' ').trim();
  };
})(typeof self !== 'undefined' ? self : this);
