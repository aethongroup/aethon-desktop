/* The voice reply's outcome, proved against the worker source rather than described: voiceReplyResult is sliced
   out of worker.src.js and run on the cases that matter.

   WHY. The handler used to catch the model's error and answer 200 with {"rows":[]}, so the app told a man in a
   yard "I did not understand what you said - say it again, clearly" about a model retired in May. The client
   shows a different sentence per code, so the code has to survive the trip: 4006 is the account's allowance,
   5028 is a model that does not exist, timeout is ours, and empty is the model answering with nothing. A handler
   that folds them into one number sends the next person to the wrong fix.

   Usage: node almahdy-store-src/harness/test-voice-outcome.mjs [path-to-worker.src.js]
   Exit 0 every case passes; 1 a case failed; 3 the source was read but does not carry the function, which is
   what the old handler looks like. */
import fs from 'node:fs';

const file = process.argv[2] || new URL('../worker.src.js', import.meta.url).pathname;
let src;
try { src = fs.readFileSync(file, 'utf8'); } catch (e) {
  console.log('could not read ' + file + ': ' + e.message);
  process.exit(1);
}
console.log('read ' + file + ' (' + src.split('\n').length + ' lines)');

const i = src.indexOf('function voiceReplyResult');
if (i < 0) {
  console.log('voiceReplyResult is not in this source: this is the handler that answers 200 with an empty rows array');
  process.exit(3);
}
const voiceReplyResult = new Function(src.slice(i, src.indexOf('\n}\n', i) + 3) + '; return voiceReplyResult;')();

let bad = 0;
const chk = (n, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) bad++;
  console.log((ok ? 'ok   ' : 'FAIL ') + n + ' -> ' + JSON.stringify(got));
};

chk('1 the model answered: 200 with the text', voiceReplyResult('{"rows":[]}', ''), { status: 200, body: { text: '{"rows":[]}' } });
chk('2 the account refused it: 429 quota', voiceReplyResult('', '4006').status, 429);
chk('2 the account refused it: the code reaches the client', voiceReplyResult('', '4006').body.error, 'quota');
chk('3 a plain 429 is the same refusal', voiceReplyResult('', '429').body.error, 'quota');
chk('4 a model that does not exist: 502, and the code survives', voiceReplyResult('', '5028').body, { error: 'ai', code: '5028', msg: 'the reply model did not answer' });
chk('5 a timeout is ours, not the pool: 504', voiceReplyResult('', 'timeout').status, 504);
chk('6 the model answered with nothing: 502, not a 200', voiceReplyResult('', 'empty').status, 502);
chk('7 a network failure keeps its own code', voiceReplyResult('', 'network').body.code, 'network');

/* The old shape must be gone from the handler itself, not only from the function above it. */
const stillEmpty200 = /return J\(\{text:out\|\|'\{"rows":\[\]\}',said\}\)/.test(src);
if (stillEmpty200) { console.log('FAIL the handler still answers 200 with an empty rows array'); bad++; }
else console.log('ok   the handler no longer answers 200 with an empty rows array');

console.log(bad ? 'FAILED ' + bad : '8 assertions over 7 cases pass');
process.exit(bad ? 1 : 0);
