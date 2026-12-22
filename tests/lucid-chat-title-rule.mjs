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
// The shipped path, which is what index.html loads: lucid-web/seeds/chat-title-seeds.js. This read was
// pointed at lucid-web/i18n/, where the file does not exist on main, so the whole test died with ENOENT
// before its first case and every run carrying it went red - a check that reports nothing because it
// cannot find its own input. Measured on run 51013774574 (LUCID 1.10.121, commit 59a407d).
const seedsSrc = fs.readFileSync('lucid-web/seeds/chat-title-seeds.js','utf8');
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

// The miss this test exists for. On 1.10.102 the rule was right and the call was in the wrong place: it ran
// at startup, and LUCID's chats load from IndexedDB in loadChats() after the first paint, so it cleared an
// empty list. The rule's own cases passed and the live drawer still read "New chat". So the order inside
// loadChats is asserted here too: the untitling must come after the rows are in memory and before they are
// written back, or the store keeps the English title for another load.
const loadChats = /async function loadChats\(\)[\s\S]*?\n\}/.exec(src);
if (!loadChats) { console.log('FAIL: loadChats is not in app.js, so the order this test checks does not exist'); process.exit(1); }
const body = loadChats[0];
const iRows = body.indexOf('S.chats = rows');
const iUntitle = body.indexOf('untitleEmptyChats()');
const iWrite = body.indexOf("idbPut('chats'");
const order = [
  ['the rows arrive (S.chats = rows)', iRows],
  ['the titles are cleared (untitleEmptyChats())', iUntitle],
  ['the chats are written back (idbPut)', iWrite],
];
let orderBad = 0;
for (const [what, at] of order) if (at < 0) { console.log('FAIL: loadChats does not contain ' + what + ' - the call this test is about is missing'); orderBad++; }
if (!orderBad && !(iRows < iUntitle && iUntitle < iWrite)) {
  console.log('FAIL: in loadChats the order is rows@' + iRows + ', untitle@' + iUntitle + ', write@' + iWrite
    + ' - clearing must happen after the rows arrive and before they are written back, or the store keeps the old title');
  orderBad++;
}
if (!orderBad) console.log('ok   loadChats clears titles after the rows arrive and before the write-back');
console.log(orderBad ? `FAIL: ${orderBad} order case(s)` : 'PASS: 1 order case');
process.exit(bad + orderBad ? 1 : 0);