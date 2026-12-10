#!/usr/bin/env node
/* lucid-control-selftest.mjs - what the reader in lucid-web/lucid-control.js must do, and proof that
 * this test can see it not doing it.
 *
 *   node tools/release/lucid-control-selftest.mjs
 *   node tools/release/lucid-control-selftest.mjs --plant     # every plant must make the suite fail
 *
 * The phrasings are the person's own register: no hamza on the alef, no shadda on the imperative, "مش",
 * "عايز", "دا". A reader that only works on a textbook sentence is a reader that fails him on the phone.
 *
 * The three answers the reader is allowed to give are task / refuse / chat, and the safety property is
 * not "it understands him": it is that it never starts a task he did not ask for. So the cases that
 * matter most are the ones where the answer must be chat or refuse, and the case where the sentence
 * named the thing but not the action and the panel must wait for his press.
 *
 * Exit: 0 every case held and every plant was caught, 1 a case failed or a plant went unseen,
 * 3 nothing could be measured (the reader or the runtime is missing).
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const SRC = path.join(ROOT, 'lucid-web', 'lucid-control.js');

function load(src) {
  const calls = [];
  const sandbox = {
    document: { documentElement: { lang: 'en' } },
    console,
    __calls: calls
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox, { filename: 'lucid-control.js' });
  return { api: sandbox.window.LucidControl, calls, sandbox };
}

function withBridge(loaded) {
  loaded.sandbox.window.LucidAndroid = {
    openControlPanel: function (task, autostart) { loaded.calls.push({ task: task, autostart: !!autostart }); }
  };
  return loaded;
}

/* kind is what classify() must say; for a task, auto is what the panel must be told; started is how
   many times the bridge must have been called. */
const CASES = [
  /* --- the one task there is, asked the way he asks it --- */
  { text: 'شغل الواي فاي', kind: 'task', auto: true, started: 1, why: 'plain order, no hamza, no shadda' },
  { text: 'شغّل الواي فاي', kind: 'task', auto: true, started: 1, why: 'the same sentence with the shadda he does not type' },
  { text: 'ممكن تشغل الواي فاي', kind: 'task', auto: true, started: 1, why: 'prefixed verb with ممكن in front' },
  { text: 'افتح الواي فاي', kind: 'task', auto: true, started: 1, why: 'open, which on a phone means the same thing here' },
  { text: 'وصل الواي فاي', kind: 'task', auto: true, started: 1, why: 'connect' },
  { text: 'turn on wifi', kind: 'task', auto: true, started: 1, why: 'English' },
  { text: 'switch the wi-fi on', kind: 'task', auto: true, started: 1, why: 'English with the hyphen split by the reader' },
  /* --- the thing named, the action not: the panel opens and waits for his press --- */
  { text: 'الواي فاي', kind: 'task', auto: false, started: 1, why: 'the thing alone is not an order to act' },
  { text: 'الوايفاي', kind: 'task', auto: false, started: 1, why: 'the thing written as one word' },
  { text: 'عايز الواي فاي', kind: 'task', auto: false, started: 1, why: 'I want the Wi-Fi: a wish, so he presses start' },
  { text: 'الواي فاي من فضلك', kind: 'task', auto: false, started: 1, why: 'politeness does not make it an order to act' },
  /* --- questions are questions --- */
  { text: 'الواي فاي شغال؟', kind: 'chat', started: 0, why: 'a question mark' },
  { text: 'الواي فاي شغال', kind: 'chat', started: 0, why: 'the adjective that makes it a question without one' },
  { text: 'هل الواي فاي شغال', kind: 'chat', started: 0, why: 'هل' },
  { text: 'is wifi on', kind: 'chat', started: 0, why: 'English question' },
  /* --- what he does not want is not an order either --- */
  { text: 'مش عايز اشغل الواي فاي', kind: 'chat', started: 0, why: 'a negation is not a request' },
  { text: 'بلاش الواي فاي', kind: 'chat', started: 0, why: 'never mind the Wi-Fi' },
  /* --- the requests there is no task for are refused in words, on the spot --- */
  { text: 'اقفل الواي فاي', kind: 'refuse', started: 0, why: 'turning it off is a real request with no task behind it' },
  { text: 'اطفي الواي فاي', kind: 'refuse', started: 0, why: 'the Egyptian verb for the same thing' },
  { text: 'turn off wifi', kind: 'refuse', started: 0, why: 'English, same request' },
  { text: 'شغل البلوتوث', kind: 'refuse', started: 0, why: 'another device command with no task' },
  { text: 'شغل الصوت', kind: 'refuse', started: 0, why: 'volume' },
  { text: 'open bluetooth', kind: 'refuse', started: 0, why: 'English, no task' },
  /* --- his own sentences, which are not device requests at all --- */
  { text: 'عايز اغير البرزنتيشن في داتوم', kind: 'chat', started: 0, why: 'a real message of his' },
  { text: 'والحياة مش عايزة من داتوم', kind: 'chat', started: 0, why: 'a real message of his' },
  { text: 'انا عايز كل مرة ابعت apk', kind: 'chat', started: 0, why: 'a real message of his, with the Latin product name' },
  { text: 'عايز التطبيق يكون شاشة كاملة', kind: 'chat', started: 0, why: 'a real message of his' },
  { text: 'قولتلك عايز الحياة الشاشة تكون كاملة والاذونات', kind: 'chat', started: 0, why: 'a real message of his, long' },
  { text: 'ايوه', kind: 'chat', started: 0, why: 'a bare yes' },
  { text: '', kind: 'chat', started: 0, why: 'nothing typed' }
];

function runSuite(src, opts = {}) {
  const loaded = load(src);
  if (opts.bridge !== false) withBridge(loaded);
  const failures = [];
  for (const c of CASES) {
    const want = opts.bridge === false && c.kind === 'task'
      ? { kind: 'refuse' }
      : c;
    let got;
    try {
      got = loaded.api.classify(c.text);
    } catch (e) {
      failures.push(`${JSON.stringify(c.text)}: the reader threw: ${e && e.message}`);
      continue;
    }
    const problems = [];
    if (got.kind !== want.kind) problems.push(`kind ${got.kind}, wanted ${want.kind} (${c.why})`);
    if (want.kind === 'task' && got.kind === 'task') {
      if (!!got.autostart !== !!want.auto) problems.push(`autostart ${!!got.autostart}, wanted ${!!want.auto} (${c.why})`);
    }
    if (problems.length) failures.push(`${JSON.stringify(c.text)}: ${problems.join('; ')}`);
  }
  /* run() is what the chat calls: it must start the task exactly once for a task, and never for
     anything else, and it must say the refusal rather than leave the screen empty. */
  for (const c of CASES) {
    loaded.calls.length = 0;
    const out = loaded.api.run(c.text);
    const started = loaded.calls.length;
    const wantStart = (opts.bridge === false || c.kind !== 'task') ? 0 : 1;
    if (started !== wantStart) failures.push(`${JSON.stringify(c.text)}: run() started the task ${started} time(s), wanted ${wantStart}`);
    if (c.kind === 'chat' && out !== null) failures.push(`${JSON.stringify(c.text)}: run() answered a chat sentence with ${out && out.kind}`);
    if (c.kind !== 'chat' && (!out || !out.text)) failures.push(`${JSON.stringify(c.text)}: run() said nothing on screen`);
    if (c.kind === 'refuse' && out && out.text && !/لا أستطيع|cannot do that|app only/i.test(out.text)) {
      failures.push(`${JSON.stringify(c.text)}: the refusal line does not read as a refusal: ${out.text}`);
    }
  }
  /* A build with no bridge must refuse and start nothing, not crash and not pretend. */
  const noBridge = load(src);
  const outNoBridge = noBridge.api.run('شغل الواي فاي');
  if (!outNoBridge || outNoBridge.kind !== 'refuse') failures.push('no bridge: a task was not refused');
  if (noBridge.calls.length !== 0) failures.push('no bridge: the task was started anyway');
  /* The door's one string follows the app's language, and a language it has no words for falls back to
     English rather than to nothing. The label is the only string the door carries, so this is the whole
     of its translation surface until the languages lane lands the key. */
  for (const [lang, want] of [['ar', '\u0627\u0644\u062a\u062d\u0643\u0645 \u0641\u064a \u0627\u0644\u0647\u0627\u062a\u0641'], ['ar-EG', '\u0627\u0644\u062a\u062d\u0643\u0645 \u0641\u064a \u0627\u0644\u0647\u0627\u062a\u0641'], ['en', 'Phone control'], ['fr', 'Phone control'], ['', 'Phone control']]) {
    const l = load(src);
    l.sandbox.document.documentElement.lang = lang;
    const got = l.api.strings('rowTitle');
    if (got !== want) failures.push(`rowTitle in ${JSON.stringify(lang)}: ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`);
  }
  return failures;
}

function main() {
  if (!fs.existsSync(SRC)) {
    console.log(`COULD NOT MEASURE: no reader at ${SRC}`);
    process.exit(3);
  }
  const src = fs.readFileSync(SRC, 'utf8');
  const failures = runSuite(src);
  if (failures.length) {
    console.log(`FAIL: ${failures.length} case(s) did not hold`);
    for (const f of failures) console.log('  - ' + f);
    process.exit(1);
  }
  console.log(`PASS: ${CASES.length} sentences read as they must be, and run() started the task only when it was asked to`);

  if (!process.argv.includes('--plant')) return 0;

  /* The plants. Each one is a way this reader could be wrong while looking right, and the suite has to
     go red for each. A test that passes only because the fault was planted, and fails when you remove
     the plant, proves the check can see - so a plant that goes unseen fails this script. */
  const plants = [
    {
      name: 'the order and the wish treated the same way',
      from: "autostart: true, why: 'the sentence named the action and the thing'",
      to: "autostart: false, why: 'the sentence named the action and the thing'",
      expect: 'شغل الواي فاي'
    },
    {
      name: 'a bare noun takes the screen',
      from: "autostart: false, why: 'the sentence named the thing, not the action: the panel opens and waits for his press'",
      to: "autostart: true, why: 'the sentence named the thing, not the action: the panel opens and waits for his press'",
      expect: 'الواي فاي'
    },
    {
      name: 'a question is read as an order',
      from: "var question = /[?\\u061F]/.test(raw) || has(QUESTION, base, joined);",
      to: "var question = false;",
      expect: 'شغال'
    },
    {
      name: 'a negation is read as a request',
      from: "if (wifi && on && !off && !negation && !question) {",
      to: "if (wifi && on && !off && !question) {",
      expect: 'مش عايز'
    },
    {
      name: 'turning it off is run as turning it on',
      from: "if (wifi && off && !on) {",
      to: "if (false) {",
      expect: 'اقفل'
    },
    {
      /* The no-bridge case is checked directly below rather than planted: available() lying about the
         bridge cannot start a task, because the call itself throws and the catch refuses. That is the
         property, so the plant that matters is a refusal that says nothing - silence on screen is the
         one ending he cannot read. */
      name: 'a refusal that says nothing on screen',
      from: "if (c.kind === 'refuse') return { kind: 'refuse', text: s('refuse'), why: c.why };",
      to: "if (c.kind === 'refuse') return null;",
      expect: '\u0627\u0642\u0641\u0644'
    }
  ];
  let unseen = 0;
  for (const p of plants) {
    if (src.indexOf(p.from) < 0) {
      console.log(`COULD NOT MEASURE: the plant "${p.name}" no longer matches the reader, so it proves nothing`);
      unseen++;
      continue;
    }
    const broken = src.replace(p.from, p.to);
    const got = runSuite(broken);
    const caught = got.length > 0 && got.some((f) => f.indexOf(p.expect) >= 0);
    if (caught) console.log(`PASS: planted "${p.name}" -> the suite went red on ${JSON.stringify(p.expect)}`);
    else { console.log(`FAIL: planted "${p.name}" went unseen (${got.length} failure(s), none naming ${JSON.stringify(p.expect)})`); unseen++; }
  }
  if (unseen) { console.log(`FAIL: ${unseen} plant(s) went unseen`); process.exit(1); }
  console.log(`PASS: all ${plants.length} plants were caught, so this suite can see the faults it exists for`);
  return 0;
}

process.exit(main());
