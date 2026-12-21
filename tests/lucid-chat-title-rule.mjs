// A chat's title, and the one rule that decides whether it is a label or a name.
//
// A chat used to be born with title: t('New chat'), so an empty chat kept the language it was made
// in: a phone switched to Bangla showed "New chat" in English beside a button reading "নতুন চ্যাট".
// The fix treats an empty chat whose title is the label of any shipped pack as untitled, and paints
// the current label. The guard that makes it safe is the message count: a chat with a message has a
// title from that message or from the person, and this rule must never rename one of those.
//
// The rule is read out of app.js rather than copied, so this test fails if the rule changes shape.
import fs from 'node:fs'; import vm from 'node:vm';
const src = fs.readFileSync('lucid-web/app.js','utf8');
const m = /function untitledChatTitle\([\s\S]*?\n\}/.exec(src);
if (!m) { console.log('FAIL: the rule is not in app.js'); process.exit(1); }
const sandbox = {}; vm.createContext(sandbox); vm.runInContext(m[0], sandbox);
const rule = sandbox.untitledChatTitle;
const seedsSrc = fs.readFileSync('lucid-web/i18n/chat-title-seeds.js','utf8');
const sbox = { window: {} }; vm.createContext(sbox); vm.runInContext(seedsSrc, sbox);
const seeds = sbox.window.LUCID_CHAT_TITLE_SEEDS.words;
const labels = new Set(['New chat', 'নতুন চ্যাট']);
const cases = [
  ['an English label, empty chat', 'New chat', 0, true],
  ['the Arabic label, empty chat', 'محادثة جديدة', 0, true],
  ['the Bangla label, empty chat', 'নতুন চ্যাট', 0, true],
  ['a title the person typed, empty chat', 'My own title', 0, false],
  ['the Arabic label, chat WITH a message', 'محادثة جديدة', 1, false],
  ['an empty title', '', 0, false],
  ['a title with spaces around a label', '  New chat  ', 0, true],
];
let bad = 0;
for (const [name, title, n, want] of cases) {
  const got = rule(title, n, labels, seeds);
  const ok = got === want;
  if (!ok) bad++;
  console.log((ok ? 'ok   ' : 'FAIL ') + name + ': got ' + got + ', wanted ' + want);
}
console.log(bad ? `FAIL: ${bad} case(s)` : `PASS: ${cases.length} cases`);
process.exit(bad ? 1 : 0);
