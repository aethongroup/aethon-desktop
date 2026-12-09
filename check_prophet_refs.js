// Deploy gate: a story must contain the ayahs that name its prophet.
// The index (data/prophet-refs.json) holds only verses that were read before they were recorded,
// because a substring finds "صالح" the ordinary word and "هود" inside "يهود". Each prophet lists
// the stories that carry him; the check unions their ranges and asks whether every narrative ayah
// is inside one of them.
//
// Two kinds of verse name a prophet and only one of them belongs in his story. "ayahs" are the
// verses that tell it - 2:132 has Yaqub charging his sons, so his story must carry it. "mentions"
// are verses that name him inside a list of prophets (2:136, 6:84, 38:45); stuffing a story with
// those would be a wall of lists, so they are recorded for completeness and not required.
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
  // empty on 09 Dec: Yaqub's four (2:132, 2:133, 12:6, 12:38) are in his story now.
  // A line goes here only when a verse is measured missing and the fix is still owed.
};

let fail = 0, covered = 0, known = 0;
Object.keys(refs).forEach(function (name) {
  const rec = refs[name];
  const have = new Set();
  (rec.stories || []).forEach(function (id) {
    const st = byId[id];
    if (!st) { console.error('FAIL ' + name + ' names a story that does not exist: ' + id); fail++; return; }
    (st.ranges || []).forEach(function (r) {
      // exact groups when the index carries them: a story with 6 and 83-87 does not carry 7-82,
      // and a span would let a gap hide a verse the gate is supposed to catch.
      if (r.segs && r.segs.length) r.segs.forEach(function (g) { for (let a = g[0]; a <= g[1]; a++) have.add(r.k + ':' + a); });
      else for (let a = r.min; a <= r.max; a++) have.add(r.k + ':' + a);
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
const mentionCount = Object.keys(refs).reduce(function (n, k) { return n + (refs[k].mentions || []).length; }, 0);
console.log('prophet references: ' + Object.keys(refs).length + ' indexed, ' + covered + ' covered, ' +
  known + ' known gaps, ' + fail + ' new faults, ' + mentionCount + ' list verses recorded');
console.log('prophet reference debt: ' + known + ' narrative ayah(s) missing from a story');
// The app states the same number to a reader (settings, under the version line), so a cut
// cannot claim one debt in its notes and carry another. Written here, at the gate, not typed.
fs.writeFileSync(path.join(SITE, 'data/refdebt.js'), 'window.NUR_REFDEBT=' + JSON.stringify({
  debt: known, indexed: Object.keys(refs).length, covered: covered, mentions: mentionCount,
  measured: new Date().toISOString().slice(0, 10)
}) + ';\n');
if (fail) process.exit(1);
