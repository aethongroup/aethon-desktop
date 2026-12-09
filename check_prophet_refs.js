// Deploy gate: a story must contain the ayahs that name its prophet.
// The index (data/prophet-refs.json) holds only verses that were read before they were recorded,
// because a substring finds "صالح" the ordinary word and "هود" inside "يهود". Each prophet lists
// the stories that carry him; the check unions their ranges and asks whether every recorded ayah
// is inside one of them.
//
// KNOWN_GAPS is debt, not permission: every entry there is a verse that names a prophet and is
// not in his story yet. Fixing a story means deleting its line here, and the gate fails on any
// gap that is not listed - so a new story cannot repeat the fault quietly.
const fs = require('fs');
const path = require('path');
const SITE = __dirname;
const refs = JSON.parse(fs.readFileSync(path.join(SITE, 'data/prophet-refs.json'), 'utf8'));
const idxSrc = fs.readFileSync(path.join(SITE, 'data/index.js'), 'utf8');
const idx = JSON.parse(idxSrc.slice(idxSrc.indexOf('{'), idxSrc.lastIndexOf('}') + 1));
const byId = {};
idx.stories.forEach(s => { byId[s.id] = s; });

const KNOWN_GAPS = {
  // sixteen ayahs name Yaqub and no story range contains one of them (measured 09 Dec)
  Yaqub: ['2:132','2:133','2:136','2:140','3:84','4:163','6:84','11:71','12:6','12:38','12:68','19:6','19:49','21:72','29:27','38:45']
};

let fail = 0, covered = 0, known = 0;
Object.keys(refs).forEach(function (name) {
  const rec = refs[name];
  const have = new Set();
  (rec.stories || []).forEach(function (id) {
    const st = byId[id];
    if (!st) { console.error('FAIL ' + name + ' names a story that does not exist: ' + id); fail++; return; }
    (st.ranges || []).forEach(function (r) {
      for (let a = r.min; a <= r.max; a++) have.add(r.k + ':' + a);
    });
  });
  const gaps = rec.ayahs.filter(function (ref) { return !have.has(ref); });
  covered += rec.ayahs.length - gaps.length;
  gaps.forEach(function (ref) {
    if ((KNOWN_GAPS[name] || []).indexOf(ref) > -1) { known++; return; }
    console.error('FAIL ' + name + ': ' + ref + ' names him and no story range contains it');
    fail++;
  });
});
Object.keys(KNOWN_GAPS).forEach(function (name) {
  if (!refs[name]) { console.error('FAIL known-gap entry for a prophet missing from the index: ' + name); fail++; }
});
console.log('prophet references: ' + Object.keys(refs).length + ' indexed, ' + covered + ' covered, ' +
  known + ' known gaps, ' + fail + ' new faults');
if (fail) process.exit(1);
