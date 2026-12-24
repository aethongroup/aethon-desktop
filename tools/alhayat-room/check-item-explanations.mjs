#!/usr/bin/env node
/* EVERY REFERENCE ITEM CAN CARRY A PLAIN-WORDS EXPLANATION, AND THIS SAYS WHETHER THAT EXPLANATION IS ONE.
 *
 * The owner, 25 December 2026: «وكل معلومة يكون ليها شرح في البرنامج ومبسط عشان لو حد مش فاهم». An item that states a
 * rule assumes the reader knows the words in it, which is the one thing a student who is stuck does not. So an item
 * may carry `plain`: one or two sentences, in the dialect, written for someone who did not understand the item.
 *
 * The four rules, and the failure each one exists to catch:
 *   1. present   - an empty or whitespace `plain` would draw a control that opens nothing.
 *   2. its own   - a `plain` equal to the item's `ar` repeats the thing the reader did not understand, and one under
 *                  25 characters is not an explanation.
 *   3. about IT  - a `plain` that shares no significant word with the item's own text could sit under any other item in
 *                  the same subject. That is the shape a bulk pass fails in: it restates the topic instead of the item.
 *                  The test is one shared token of three letters or more, after a stoplist of the words that appear in
 *                  every sentence.
 *   4. not wrong - where the item carries an answer (its English line, a fix, a key), a term the explanation puts in
 *                  quotes must be a term the item itself carries. An explanation that says "is" under an item whose
 *                  answer is "are" teaches the wrong thing, and a student cannot catch it later.
 *
 * usage: node tools/alhayat-room/check-item-explanations.mjs [--file ...] [--min-coverage 0.9] [--self-test]
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import os from "node:os";

const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i >= 0 ? process.argv[i + 1] : d; };
const has = (n) => process.argv.includes("--" + n);

const MIN = Number(arg("min-chars", "25"));
/* Words that appear in any sentence about anything. A shared stopword proves nothing about the item, so it does not
   count towards "this explanation is about this item". */
const STOP = new Set(("من في على عن الى إلى مع بعد قبل كل لو أو ثم كان بس زي عشان لما اللي إن ان ده دي دا هو هي هم مش مش عايز عاوز يكون تكون ليه ليها فيه فيها اللي اللي كذلك كده هنا هناك ايه إيه يعني يعنى او اي أي مين كيف امتى إمتى كان كأنه الذي التي هذا هذه ذلك تلك ما لا لم لن قد لقد و ف ب ل ك").split(/\s+/).filter(Boolean));
const tokens = (t) => String(t || "").toLowerCase().split(/[^0-9a-z\u0600-\u06FF]+/).filter((w) => w.length >= 3 && !STOP.has(w));
/* AN APOSTROPHE IS NOT A QUOTE. Arabic prose is full of them - the owner's own items carry "the teacher's room" -
   and reading every ' as the start of a quotation turned a good explanation into a false refusal on the first run.
   Only the pairs that are unmistakably quotations count. */
const quoted = (t) => [...String(t || "").matchAll(/["«»“”`]([^"»“”`]{2,40})["«»“”`]/g)].map((m) => m[1].trim()).filter(Boolean);

/* A WORD EVERY ITEM IN THE SUBJECT CARRIES IDENTIFIES NOTHING. "ctrl" is in every shortcut item, "word" in most of
   this subject's, so an explanation that shares only those could still sit under any of them. Before judging any
   explanation, each subject's own item texts are counted and a token in more than 15% of them is not evidence that an
   explanation is about its item. The threshold is a share, not a list, so it moves with the content. */
function commonTokens(items, subject) {
  const counts = new Map();
  let n = 0;
  for (const topic of Object.keys(items[subject])) {
    for (const it of items[subject][topic] || []) {
      n++;
      for (const w of new Set(tokens([it.ar, it.en, it.fix, it.keys].filter(Boolean).join(" ")))) counts.set(w, (counts.get(w) || 0) + 1);
    }
  }
  const common = new Set();
  /* A handful of items cannot tell a common word from a distinctive one: in a two-item fixture every word is in half
     the subject. The share test is only meaningful on a subject, so it is skipped below 20 items. */
  if (n < 20) return common;
  for (const [w, c] of counts) if (c / n > 0.15) common.add(w);
  return common;
}

export function validate(items) {
  const problems = [];
  let total = 0, explained = 0;
  const perSubject = [];
  for (const subject of Object.keys(items)) {
    const common = commonTokens(items, subject);
    let sTotal = 0, sDone = 0;
    for (const topic of Object.keys(items[subject])) {
      for (const [i, it] of (items[subject][topic] || []).entries()) {
        sTotal++; total++;
        const where = `${subject}/${topic}[${i}]`;
        const plain = typeof it.plain === "string" ? it.plain.trim() : "";
        if (!plain) continue;
        if (plain === String(it.ar || "").trim()) { problems.push(`${where}: the explanation repeats the item itself`); continue; }
        if (plain.length < MIN) { problems.push(`${where}: the explanation is ${plain.length} characters, under ${MIN}`); continue; }
        const own = [it.ar, it.en, it.fix, it.keys, it.where, it.path].filter(Boolean).join(" ");
        const ownTokens = new Set(tokens(own));
        const shared = tokens(plain).filter((w) => ownTokens.has(w) && !common.has(w));
        if (!shared.length) { problems.push(`${where}: the explanation shares no word with its own item, so it could sit under any other item in ${subject}`); continue; }
        const ownLower = own.toLowerCase();
        const stray = quoted(plain).filter((q) => !ownLower.includes(q.toLowerCase()));
        if (stray.length) { problems.push(`${where}: the explanation quotes ${stray.map((x) => `"${x}"`).join(", ")}, which the item does not carry`); continue; }
        sDone++;
      }
    }
    explained += sDone;
    perSubject.push({ subject, total: sTotal, explained: sDone, pct: sTotal ? Math.round((sDone / sTotal) * 1000) / 10 : 0 });
  }
  return { total, explained, perSubject, problems };
}

function main() {
  const file = arg("file", path.join("alhayat-room", "app", "content-items.js"));
  if (!fs.existsSync(file)) { console.error(`FAIL: ${file} is not here, so the items this counts were not read`); process.exit(2); }
  const sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(file, "utf8"), sandbox, { filename: file });
  const items = sandbox.window.CONTENT_ITEMS;
  if (!items || typeof items !== "object") { console.error(`FAIL: ${file} set no CONTENT_ITEMS`); process.exit(2); }
  const { total, explained, perSubject, problems } = validate(items);
  for (const r of perSubject) console.log(`${r.subject.padEnd(12)} ${String(r.explained).padStart(5)}/${String(r.total).padEnd(5)} ${String(r.pct).padStart(5)}%`);
  const pct = total ? explained / total : 0;
  console.log(`total        ${String(explained).padStart(5)}/${String(total).padEnd(5)} ${(Math.round(pct * 1000) / 10).toFixed(1).padStart(5)}% of the items carry a plain explanation`);
  if (problems.length) {
    console.error(`FAIL: ${problems.length} explanation(s) are not explanations:`);
    for (const p of problems.slice(0, 20)) console.error("  - " + p);
    if (problems.length > 20) console.error(`  ... and ${problems.length - 20} more`);
    process.exit(1);
  }
  const min = Number(arg("min-coverage", "0"));
  if (min > 0 && pct < min) { console.error(`FAIL: coverage is ${(pct * 100).toFixed(1)}% and this check was asked for at least ${(min * 100).toFixed(1)}%`); process.exit(1); }
  console.log("ok: every explanation present is about its own item, and none of them quotes a term the item does not carry");
}

function selfTest() {
  const ok = (name, got, want) => { const pass = got === want; console.log(`${pass ? "PASS" : "FAIL"} self-test: ${name}${pass ? "" : ` (got ${got}, wanted ${want})`}`); return pass; };
  let all = true;
  const base = () => ({ s: { t: [
    { ar: "Ctrl+S يحفظ الملف.", en: "Ctrl+S saves the file.", plain: "لو دوست Ctrl+S الملف بيتحفظ على طول من غير ما تفتح أي قايمة." },
    { ar: "الخلية B2 فيها الرقم.", en: "Cell B2 holds the number.", plain: "الخلية B2 هي المربع اللي في العمود B والسطر 2." },
  ] } });
  const v0 = validate(base());
  all = ok("two good explanations pass", v0.problems.length, 0) && all;
  const empty = base(); empty.s.t[0].plain = "   ";
  all = ok("an empty explanation is not counted", validate(empty).explained, 1) && all;
  const repeat = base(); repeat.s.t[0].plain = "Ctrl+S يحفظ الملف.";
  all = ok("an explanation that repeats the item is refused", validate(repeat).problems.length, 1) && all;
  const generic = base(); generic.s.t[0].plain = "المعلومة دي مهمة جداً في الشغل وهتفيدك في الحياة العملية كلها.";
  all = ok("an explanation that could sit under any item is refused", validate(generic).problems.length, 1) && all;
  const wrong = { s: { t: [{ ar: "الجمع بيتكتب are مع they.", en: "They are students.", plain: "خد بالك إن الفعل الصح هنا هو \"is\" مع they." }] } };
  all = ok("an explanation quoting a term the item does not carry is refused", validate(wrong).problems.length, 1) && all;
  const right = { s: { t: [{ ar: "الجمع بيتكتب are مع they.", en: "They are students.", plain: "مع they الفعل بيبقى are، مش is." }] } };
  all = ok("an explanation that quotes the item's own answer passes", validate(right).problems.length, 0) && all;
  const short = base(); short.s.t[0].plain = "Ctrl+S بيحفظ";
  all = ok("an explanation under 25 characters is refused", validate(short).problems.length, 1) && all;
  console.log(all ? "self-test: all cases as expected" : "self-test: at least one case disagrees");
  process.exit(all ? 0 : 1);
}

if (has("self-test")) selfTest();
else main();
