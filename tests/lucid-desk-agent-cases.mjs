#!/usr/bin/env node
/* The reader that decides whether a typed sentence is an order for the computer, and which of the
 * three answers it gets. Every case here is a sentence a person would actually type, in both registers,
 * and each one is planted because the branch it covers has a way of going wrong that is invisible from
 * outside: an order read as a question does nothing, and a question read as an order moves the machine.
 *
 *   node tests/lucid-desk-agent-cases.mjs
 */
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { classify } = require('../lucid-web/lucid-desk-agent.js');

const cases = [
  // A screen order, in the words a person uses, both registers.
  ['read my screen', 'task', 'en order, plain'],
  ['what is on my screen', 'chat', 'the same words as a question: a question is not an order'],
  ['what is on my screen?', 'chat', 'and with a question mark'],
  ['صوّر الشاشة', 'task', 'Arabic order'],
  ['صورلي الشاشة', 'task', 'Egyptian phrasing of the same order'],
  ['اقرأ الشاشة', 'task', 'Arabic, read the screen'],
  ['ايه اللي على الشاشة؟', 'chat', 'Arabic question about the screen is a question'],
  ['شوف الشاشة', 'task', 'Egyptian "look at the screen"'],
  // Orders the agent has no step for: refused, never sent to the model as if they happened.
  ['open settings', 'refuse', 'a machine order with no step behind it'],
  ['افتح الإعدادات', 'refuse', 'Arabic machine order with no step behind it'],
  // "اكتب رسالة لوالدتي" is a request to compose a message, not an order for the machine, and the
  // reader must not refuse to write. It was planted as a refusal first and that was the reader being
  // wrong about the person's meaning, not the app protecting him.
  ['اكتب رسالة لوالدتي', 'chat', 'Arabic: write a message is composing, not machine control'],
  ['اضغط على الزر', 'refuse', 'Arabic: click - no click step yet'],
  // Not about the machine at all.
  ['write me a poem about the sea', 'chat', 'ordinary chat'],
  ['ما هو الذكاء الاصطناعي؟', 'chat', 'ordinary Arabic question'],
  ['', 'chat', 'empty'],
  // A negation is not an order.
  ['do not read my screen', 'chat', 'negated order is not an order'],
  ['مش عايز تصور الشاشة', 'chat', 'Arabic negation of the same'],
  // The refuse sentence itself must not read as a claim that something happened.
  ['click the start button', 'refuse', 'en click order'],
];

let fail = 0;
for (const [text, want, label] of cases) {
  const got = classify(text).kind;
  if (got !== want) { console.log(`FAIL: ${label} - ${JSON.stringify(text)} wanted ${want}, got ${got}`); fail++; }
  else console.log(`ok   ${label} - ${JSON.stringify(text)} -> ${got}`);
}
/* The one shape that must never appear: a task for a sentence nobody ordered. If the reader ever says
 * "task" for a question, the machine moves because someone asked. */
const questions = ['what is on my screen?', 'ايه اللي على الشاشة؟', 'هل يمكنك قراءة الشاشة؟', 'why did you read my screen?'];
for (const q of questions) {
  const k = classify(q).kind;
  if (k === 'task') { console.log(`FAIL: a question became a task - ${JSON.stringify(q)}`); fail++; }
}
if (fail) { console.log(`FAIL: ${fail} case(s)`); process.exit(1); }
console.log(`passed: ${cases.length} sentences, none of them starting anything`);
