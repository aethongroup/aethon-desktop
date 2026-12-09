/* The voice gate, run against the function that actually ships.
   app.js is read from the tree, the gate is lifted out of it by name and evaluated here, so this test
   cannot pass on a copy that drifted from the app. Each case plants a fault the gate exists to catch;
   a case that stops failing means the gate stopped looking. */
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'lucid-web', 'app.js'), 'utf8');
const start = src.indexOf('function voiceGate(');
const end = src.indexOf('window.__lucidVoiceTurns');
if (start < 0 || end < 0) { console.log('FAIL could not find voiceGate in app.js'); process.exit(1); }
const voiceGate = new Function(src.slice(start, end) + '\nreturn voiceGate;')();

let failures = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  got ' + JSON.stringify(got) + ' want ' + JSON.stringify(want)));
  if (!ok) failures++;
}
function turns(n, over) {
  const out = [];
  for (let i = 0; i < n; i++) {
    out.push(Object.assign({ stopAt: 1000 + i * 5000, heardAt: 900 + i * 5000, firstSoundAt: 1600 + i * 5000,
      bitrate: 32000, firstCut: 'clause', regenerated: false, text: 'hello', sttMs: 900, sttVia: 'gemini' }, over || {}));
  }
  return out;
}

const good = voiceGate(turns(10));
check('ten fast partial turns pass', [good.ok, good.stopToSoundP90, good.partialFraction], [true, 600, 1]);
check('stop-to-sound is measured from the stop, not from the speech', good.stopToSoundMax, 600);

const slow = turns(10); slow[9].firstSoundAt = slow[9].stopAt + 5000;
const slowRes = voiceGate(slow);
check('one turn that takes five seconds fails on the worst case, not on p90', [slowRes.ok, /worst case/.test(slowRes.bad.join(' '))], [false, true]);

const noSound = turns(10); delete noSound[4].firstSoundAt;
const noSoundRes = voiceGate(noSound);
check('a turn that never made a sound fails', [noSoundRes.ok, /no sound/.test(noSoundRes.bad.join(' '))], [false, true]);

const sentences = voiceGate(turns(10, { firstCut: 'sentence' }));
check('turns that all waited for a whole sentence fall under the partial floor', [sentences.ok, sentences.partialFraction], [false, 0]);

const regen = turns(10); regen[2].regenerated = true;
const regenRes = voiceGate(regen);
check('a regenerated segment fails', [regenRes.ok, /regenerated/.test(regenRes.bad.join(' '))], [false, true]);

const guessed = turns(10); delete guessed[7].bitrate;
const guessedRes = voiceGate(guessed);
check('a turn with no recorder bitrate fails, so a guess cannot pass as a measurement', [guessedRes.ok, /bitrate/.test(guessedRes.bad.join(' '))], [false, true]);

const silent = turns(3, { text: '' });
check('turns where nothing was heard are not turns', voiceGate(silent).n, 0);
check('no turns at all fails', voiceGate([]).ok, false);

/* The floor and the latency ceiling are arguments, so a caller can tighten them without editing the app. */
check('a stricter floor rejects the same turns', voiceGate(turns(10, { firstCut: 'sentence' }), { partialFloor: 0.9 }).ok, false);
check('a looser ceiling accepts the slow turn', voiceGate(slow, { stopToSoundP90Max: 6000, stopToSoundMaxCap: 6000 }).ok, true);

console.log(failures ? failures + ' case(s) failed' : 'all cases passed');
process.exit(failures ? 1 : 0);
