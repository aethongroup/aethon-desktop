// THE KEYBOARD IS NOT THE LETTER. A shortcut table is written as chords - ctrl+z, ctrl+f, ctrl+d - and if the handler
// builds that chord from ev.key then the chord only matches on a Latin keyboard: under an Arabic layout the U key
// produces "ي", the Z key produces "ئ", and not one letter shortcut fires.
//
// Measured 2026-12-28 on the room page: a press of the update shortcut inserted "ي" into the login field, which is the
// same fault one layer up. The fix is ev.code - the physical key, identical under every layout - with ev.key kept as
// the fallback for a WebView that reports no code.
//
// This reads the SHIPPED source rather than a copy of it: it extracts sigOf and CODE_KEY out of app/workspace.js and
// evals them, so a change to the shipped function is what is tested, and a copy that drifts cannot pass in its place.
//   node alhayat-room/deploy/check/key-signature.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(here, '..', '..', 'app', 'workspace.js'), 'utf8');

const grab = (name) => {
  const at = src.indexOf('const ' + name + ' = ') >= 0 ? src.indexOf('const ' + name + ' = ') : src.indexOf('function ' + name);
  if (at < 0) return null;
  // take from the declaration to the line that closes it: the functions here are small and end with a lone "  }"
  const rest = src.slice(at);
  const end = rest.indexOf('\n  }\n');
  return end < 0 ? null : rest.slice(0, end + 4);
};
const codeKeySrc = grab('CODE_KEY');
const sigOfSrc = grab('sigOf');
if (!codeKeySrc || !sigOfSrc) {
  console.log('COULD-NOT-RUN: sigOf or CODE_KEY was not found in app/workspace.js, so the shortcut chords were not measured');
  process.exit(3);
}
// eslint-disable-next-line no-new-func
const sigOf = new Function(codeKeySrc.replace('const CODE_KEY =', 'var CODE_KEY =') + '\n' + sigOfSrc + '\nreturn sigOf;')();

let pass = 0, fail = 0;
const is = (what, got, want) => {
  if (got === want) { pass++; console.log('PASS: ' + what); }
  else { fail++; console.log('FAIL: ' + what + ' :: got ' + JSON.stringify(got) + ', wanted ' + JSON.stringify(want)); }
};

// the case that was broken: an Arabic layout, where the physical Z produces ئ
is('ctrl+z on an Arabic keyboard is ctrl+z', sigOf({ code: 'KeyZ', key: 'ئ', ctrlKey: true }), 'ctrl+z');
is('ctrl+f on an Arabic keyboard is ctrl+f', sigOf({ code: 'KeyF', key: 'ب', ctrlKey: true }), 'ctrl+f');
is('ctrl+shift+z on an Arabic keyboard', sigOf({ code: 'KeyZ', key: 'ئ', ctrlKey: true, shiftKey: true }), 'ctrl+shift+z');
// and it still reads the plain Latin keyboard the same way it always did
is('ctrl+z on a Latin keyboard is unchanged', sigOf({ code: 'KeyZ', key: 'z', ctrlKey: true }), 'ctrl+z');
is('a bare letter types its letter', sigOf({ code: 'KeyA', key: 'a' }), 'a');
// punctuation and digits, which the table also uses (ctrl+/, ctrl+[ , ctrl+], ctrl+f2)
is('ctrl+/ is ctrl+/', sigOf({ code: 'Slash', key: '/', ctrlKey: true }), 'ctrl+/');
is('ctrl+[ is ctrl+[', sigOf({ code: 'BracketLeft', key: '[', ctrlKey: true }), 'ctrl+[');
is('ctrl+f2 is ctrl+f2', sigOf({ code: 'F2', key: 'F2', ctrlKey: true }), 'ctrl+f2');
// named keys, where the layout cannot change anything
is('ctrl+enter is ctrl+enter', sigOf({ code: 'Enter', key: 'Enter', ctrlKey: true }), 'ctrl+enter');
is('ctrl+space is ctrl+space', sigOf({ code: 'Space', key: ' ', ctrlKey: true }), 'ctrl+space');
is('shift+alt+arrowdown is shift+alt+arrowdown', sigOf({ code: 'ArrowDown', key: 'ArrowDown', shiftKey: true, altKey: true }), 'shift+alt+arrowdown');
// a WebView that reports no code still works from the letter
is('no code falls back to the key', sigOf({ code: '', key: 'z', ctrlKey: true }), 'ctrl+z');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
