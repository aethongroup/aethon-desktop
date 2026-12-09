/* Does the voice say the words?
   Presence is not correctness: a clip can exist, be the right length, play cleanly and carry the wrong
   sentence, the wrong language, or silence. The only honest check is to compare what was heard against
   what was asked for, so this synthesises a sentence, transcribes the audio it got back, and requires
   the transcript to be that sentence. A decoy sentence is synthesised too and must NOT match, which is
   what proves the comparison can fail rather than agreeing with anything it is given.

   It talks to a live site, so it is a release check, not a unit test: set LUCID_BASE explicitly and it
   makes five single requests. Never run it in a loop.
   usage: LUCID_BASE=https://lucid-aethon.pages.dev node tests/lucid-voice-says-the-words.mjs */
const BASE = process.env.LUCID_BASE;
if (!BASE) { console.error('LUCID_BASE is required (the site under test), not defaulted: a test that quietly reaches the live site measures the live site'); process.exit(2); }
const UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36';

const words = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);
/* Word overlap both ways, so a transcript that is a superset or a subset is not scored as a match: a
   recogniser that appends a paragraph of invented text still fails, and so does one that returns half. */
function overlap(said, heard) {
  const a = words(said), b = words(heard);
  if (!a.length || !b.length) return 0;
  const set = new Set(b);
  const hit = a.filter(w => set.has(w)).length;
  const back = new Set(a);
  const rev = b.filter(w => back.has(w)).length;
  return Math.min(hit / a.length, rev / b.length);
}
async function tts(text, lang) {
  const r = await fetch(BASE + '/api/tts?lang=' + encodeURIComponent(lang) + '&text=' + encodeURIComponent(text), { headers: { 'user-agent': UA } });
  if (!r.ok) throw new Error('tts ' + r.status);
  const buf = Buffer.from(await r.arrayBuffer());
  return { b64: buf.toString('base64'), mime: (r.headers.get('content-type') || 'audio/mpeg').split(';')[0], provider: r.headers.get('x-lucid-tts') || '', bytes: buf.length };
}
async function stt(audio, lang) {
  const t0 = Date.now();
  const r = await fetch(BASE + '/api/stt', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'user-agent': UA },
    body: JSON.stringify({ audio: audio.b64, mime: audio.mime, lang })
  });
  const j = await r.json().catch(() => ({}));
  return { text: String(j.text || '').trim(), via: String(j.via || ''), ms: Date.now() - t0, status: r.status };
}

let failures = 0;
const check = (name, ok, detail) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); if (!ok) failures++; };

const SENTENCE = 'The bridge is closed until Thursday morning.';
const DECOY = 'My sister keeps three chickens in the back garden.';

const target = await tts(SENTENCE, 'en');
check('the voice answered with audio', target.bytes > 2000, target.provider + ' ' + target.bytes + ' bytes');
const heard = await stt(target, 'en');
const score = overlap(SENTENCE, heard.text);
check('what came back says what was asked for', score >= 0.8, 'overlap ' + score.toFixed(2) + ' via ' + heard.via + ' ' + heard.ms + 'ms text=' + JSON.stringify(heard.text));

const decoy = await tts(DECOY, 'en');
const decoyHeard = await stt(decoy, 'en');
const decoyScore = overlap(SENTENCE, decoyHeard.text);
check('a different sentence does not score as the target', decoyScore < 0.5, 'overlap ' + decoyScore.toFixed(2) + ' text=' + JSON.stringify(decoyHeard.text));

/* Script, not language identity: an Arabic reply must come back in Arabic letters. A recogniser that
   returns Latin transliteration has heard something, but the app would then show him his own words in
   the wrong alphabet, which reads as broken even when the meaning survives. */
const AR = 'النهاردة الجو حر أوي وأنا رايح الشغل بدري.';
const ar = await tts(AR, 'ar');
const arHeard = await stt(ar, 'ar');
const arArabic = /[\u0600-\u06FF]/.test(arHeard.text);
check('an Arabic reply comes back in Arabic letters', arArabic, 'via ' + arHeard.via + ' ' + arHeard.ms + 'ms text=' + JSON.stringify(arHeard.text.slice(0, 60)));
/* Not asserted, only reported: the Arabic audio above is whatever the free chain could serve, and a
   transcript of a robotic MSA reading of an Egyptian sentence measures the voice, not the recogniser. */
console.log('NOTE arabic overlap ' + overlap(AR, arHeard.text).toFixed(2) + ' from ' + (ar.provider || 'unknown') + ' audio - a score here is not a verdict on the recogniser unless the audio was a real voice');

console.log(failures ? failures + ' case(s) failed' : 'all cases passed');
process.exit(failures ? 1 : 0);
