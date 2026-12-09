// Deploy gate: a prophet named in a story's own prose must be named in that story's own verses.
//
// The fault this exists for: ذو الكفل's description named ألياس where 38:48 names اليسع, and his
// page carried three verses about Ibrahim, Ishaq and Yaqub. A wrong name in prose is the same
// class of error as a wrong verse - it files one prophet's words under another's name - and it is
// invisible to every other gate, because the verses themselves were correct.
//
// The rule is narrow on purpose: it asks only whether a prophet the prose names appears in the
// text of the verses on that page. It does not judge whether the prose is good, or whether a
// prophet mentioned as a reference (a father, an earlier people, a surah's name) belongs there.
// Those cases are real, so each one is listed in ALLOWED with its reason, keyed by story and
// prophet. A hit that is not listed fails the cut, and a listed hit that no longer occurs also
// fails it - so the allowlist cannot quietly grow, or quietly rot.
const fs = require('fs');
const path = require('path');
const SITE = __dirname;
// Its own normaliser, deliberately not norm.js: the search normaliser deletes every alef, which
// turns آدم into "دم" and matches قدم, ندم and العدم. Name matching has to keep the alef.
function NORM(s) {
  return (s || '')
    .replace(/\u0670/g, '\u0627')
    .replace(/[\u0610-\u061a\u064b-\u065f\u06d6-\u06ed\u0640]/g, '')
    .replace(/[\u0622\u0623\u0625\u0671]/g, '\u0627')
    .replace(/\u0629/g, '\u0647')
    .replace(/\s+/g, ' ')
    .trim();
}

// Every prophet named in the Quran, in the forms the prose uses. ذو الكفل is listed in the
// nominative and the accusative because 21:85 and 38:48 write وذا الكفل.
const NAMES = [
  ['Adam', ['ادم']], ['Idris', ['ادريس']], ['Nuh', ['نوح']], ['Hud', ['هود']],
  ['Salih', ['صالح']], ['Ibrahim', ['ابراهيم']], ['Lut', ['لوط']], ['Ismail', ['اسماعيل']],
  ['Ishaq', ['اسحاق']], ['Yaqub', ['يعقوب']], ['Yusuf', ['يوسف']], ['Ayyub', ['ايوب']],
  ['Shuayb', ['شعيب']], ['Musa', ['موسى']], ['Harun', ['هارون']],
  ['Dhul-Kifl', ['ذو الكفل', 'ذا الكفل']], ['Dawud', ['داود']], ['Sulayman', ['سليمان']],
  ['Ilyas', ['الياس']], ['Alyasa', ['اليسع']], ['Yunus', ['يونس']], ['Zakariya', ['زكريا']],
  ['Yahya', ['يحيى']], ['Isa', ['عيسى']], ['Muhammad', ['محمد']]
];

// story id + prophet -> why this one is allowed. One line each, and the reason has to be a fact
// about the page, not a shrug.
const ALLOWED = {
  'ad-ahqaf|Nuh': 'the prose says the people of al-Ahqaf were made successors after the people of Nuh (46:17); a reference to an earlier people, and these ayahs name no prophet',
  'ibrahim-birds|Ibrahim': 'the story is Ibrahim asking to be shown how God gives life (2:260); the ayah answers him without naming him, and the page is his',
  'ismail|Ibrahim': 'Ismail is the son in these ayahs (2:125-127, 14:39, 19:54); Ibrahim is his father and is named in the prose, not in these verses',
  'nimrud|Ibrahim': 'the ayah is 2:258, the argument with the one who disputed over his Lord; Ibrahim is the speaker and the page is his, but the ayah does not name him',
  'nuh|Hud': '"سورة هود" in the prose is the name of the surah the story is drawn from, not the prophet speaking in it',
  'musa-firawn-dhukhan|Musa': 'the passage is 44:17-31, Musa sent to Firawn, and ad-Dukhan never names him - the ayahs call him رسول كريم; the page is his, the name is the prose'
};

let fail = 0, checked = 0, hits = 0;
const seen = {};
fs.readdirSync(path.join(SITE, 'data')).filter(f => /^s-.*\.js$/.test(f)).forEach(function (f) {
  const t = fs.readFileSync(path.join(SITE, 'data', f), 'utf8');
  const st = JSON.parse(t.slice(t.indexOf('={') + 1).replace(/;\s*$/, ''));
  const verses = NORM(st.scenes.map(sc => sc.ayahs.map(a => a.ar).join(' ')).join(' '));
  const prose = NORM([st.desc.ar, st.intro.ar].concat(st.scenes.map(sc => sc.note.ar)).join(' '));
  checked++;
  NAMES.forEach(function (pair) {
    const name = pair[0], forms = pair[1].map(NORM);
    if (!forms.some(function (f) { return prose.indexOf(f) >= 0; })) return;
    if (forms.some(function (f) { return verses.indexOf(f) >= 0; })) return;
    const key = st.id + '|' + name;
    hits++;
    if (ALLOWED[key]) { seen[key] = 1; return; }
    fail++;
    console.log('FAIL ' + st.id + ' names ' + name + ' in its prose and no verse on that page names him');
  });
});
Object.keys(ALLOWED).forEach(function (key) {
  if (!seen[key]) { fail++; console.log('FAIL allowlisted entry no longer occurs, remove it: ' + key); }
});
console.log('prophet names in prose: ' + checked + ' stories, ' + hits + ' allowed mentions, ' + Object.keys(ALLOWED).length + ' allowlist entries, ' + fail + ' new fault(s)');
if (fail) process.exit(1);
