/* THE LANGUAGE PACKS AND THE PICKER ARE THE SAME PROMISE.
   app/i18n-LANGUAGES.md states the rule in the owner's words: the picker shows a language only when that
   language's key set is complete, because "a button that leads to English under a French label is worse than
   two honest buttons". The document named a build check as the promise; until 2026-12-25 there was no such
   check in this directory, so the promise was a sentence. This is the check.

   It reads the tree, not a claim:
     1. every language the picker lists has a block in i18n.js, and every block is a language the picker lists
        (a block nobody can reach is not a language, and a button with no block renders its own name);
     2. every block declares its direction (dir) - the page sets document.dir from the pack;
     3. every key the reference block (ar) carries, every other block carries too, named one by one when missing;
     4. every key the page asks for with t("...") exists in every block - a missing key renders as its own
        name to a student, which is how "nums" once appeared;
     5. every block carries a label for every language in the picker, so the picker never shows a raw key;
     6. no value is empty.

   Exit 3 when it read nothing: a checker that found no blocks and no keys must not print a green line.
   --self-test plants each defect in a scratch copy and requires the check to fail on it. A gate nobody has
   seen fail is the gate that lied to you.
   Run: node check/i18n-langs.mjs [--self-test] */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const here = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const APP = path.join(here, "app");

/* ---------- reading the packs ---------- */
function readPacks(dir) {
  const src = fs.readFileSync(path.join(dir, "i18n.js"), "utf8");
  const ctx = { window: {} };
  vm.createContext(ctx);
  vm.runInContext(src, ctx, { filename: "i18n.js" });
  const packs = ctx.window.I18N || {};
  return { packs, bytes: src.length };
}

function readPicker(dir) {
  const src = fs.readFileSync(path.join(dir, "app.js"), "utf8");
  const m = src.match(/const LANGS = \[([^\]]*)\]/);
  const langs = m ? [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]) : [];
  const keys = [...new Set([...src.matchAll(/\bt\("([A-Za-z0-9_]+)"\)/g)].map((x) => x[1]))].sort();
  return { langs, keys, bytes: src.length };
}

/* ---------- the rules ---------- */
function run(dir, reference = "ar") {
  const fails = [];
  const counts = {};
  let packs, picker;
  try {
    packs = readPacks(dir).packs;
    picker = readPicker(dir);
  } catch (e) {
    return { fails: [`could not read the tree: ${e.message}`], counts, read: 0, found: 0 };
  }
  const langs = Object.keys(packs);
  const read = picker.bytes + (fs.statSync(path.join(dir, "i18n.js")).size);
  const keyCount = langs.reduce((n, l) => n + Object.keys(packs[l] || {}).length, 0);
  counts.languages = langs.length;
  counts.keys = keyCount;
  counts.picker = picker.langs.length;
  counts.asked = picker.keys.length;
  if (langs.length < 2 || keyCount === 0 || picker.keys.length === 0) {
    return { fails, counts, read: 0, found: langs.length, empty: true };
  }

  /* 1. picker and packs are the same list, both directions */
  for (const l of picker.langs) if (!packs[l]) fails.push(`the picker lists "${l}" and i18n.js has no block for it`);
  for (const l of langs) if (!picker.langs.includes(l)) fails.push(`i18n.js carries "${l}" and the picker does not list it, so nobody can reach it`);

  /* 2. direction, 6. emptiness */
  for (const l of langs) {
    if (!packs[l].dir) fails.push(`"${l}" declares no dir`);
    for (const [k, v] of Object.entries(packs[l])) {
      if (typeof v !== "string" || v.trim() === "") fails.push(`"${l}" has an empty value for "${k}"`);
    }
  }

  /* 3. the reference's keys, in every block, named */
  const ref = packs[reference] ? Object.keys(packs[reference]).filter((k) => k !== "dir") : [];
  for (const l of langs) {
    if (l === reference) continue;
    const has = new Set(Object.keys(packs[l] || {}));
    for (const k of ref) if (!has.has(k)) fails.push(`"${l}" is missing "${k}", which ${reference} carries`);
  }

  /* 4. every key the page asks for, in every block */
  for (const l of langs) for (const k of picker.keys) {
    if (k === "dir") continue;
    if (!(k in (packs[l] || {}))) fails.push(`the page asks for t("${k}") and "${l}" has no such key`);
  }

  /* 5. a label for every language the picker draws */
  for (const l of langs) for (const other of picker.langs) {
    if (!(other in (packs[l] || {}))) fails.push(`"${l}" carries no label for the language "${other}", so the picker shows the raw key`);
  }

  return { fails, counts, read, found: langs.length, keys: keyCount };
}

/* ---------- the self-test: each defect must be caught ---------- */
function selfTest() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "i18n-langs-"));
  const mk = (name, mutate) => {
    const dir = path.join(base, name);
    fs.mkdirSync(dir, { recursive: true });
    let i18n = fs.readFileSync(path.join(APP, "i18n.js"), "utf8");
    let page = fs.readFileSync(path.join(APP, "app.js"), "utf8");
    const out = mutate({ i18n, page }) || {};
    if (typeof out.i18n === "string") i18n = out.i18n;
    if (typeof out.page === "string") page = out.page;
    fs.writeFileSync(path.join(dir, "i18n.js"), i18n);
    fs.writeFileSync(path.join(dir, "app.js"), page);
    return dir;
  };
  const cases = [];
  const expect = (name, dir, mustSay) => {
    const r = run(dir);
    const hit = r.fails.some((f) => f.includes(mustSay));
    cases.push({ name, ok: hit, said: r.fails.slice(0, 3) });
  };

  /* the clean tree passes */
  const clean = mk("clean", () => ({}));
  const rc = run(clean);
  cases.push({ name: "the tree as it stands passes", ok: rc.fails.length === 0 && rc.keys > 0, said: rc.fails.slice(0, 3) });

  /* a block missing a key the reference carries: fr loses nav_room */
  expect("a language missing a key the reference has", mk("missing-key", ({ i18n }) => ({
    i18n: i18n.replace(/(\n  fr: \{\n    dir: 'ltr',\n)    nav_room: '[^']*',\n/, "$1")
  })), "is missing");

  /* a picker language with no block */
  expect("a picker language with no block", mk("no-block", ({ page }) => ({
    page: page.replace('const LANGS = ["ar", "en", "fr"];', 'const LANGS = ["ar", "en", "fr", "de"];')
  })), 'the picker lists "de"');

  /* a block nobody can reach */
  expect("a block the picker does not list", mk("unreachable", ({ page }) => ({
    page: page.replace('const LANGS = ["ar", "en", "fr"];', 'const LANGS = ["ar", "en"];')
  })), "nobody can reach it");

  /* an empty value */
  expect("an empty value", mk("empty-value", ({ i18n }) => ({
    i18n: i18n.replace(/(\n  fr: \{\n    dir: 'ltr',\n)    nav_room: '[^']*',/, "$1    nav_room: '',")
  })), "empty value");

  /* no direction */
  expect("a block with no dir", mk("no-dir", ({ i18n }) => ({
    i18n: i18n.replace(/(\n  fr: \{\n)    dir: 'ltr',\n/, "$1")
  })), "declares no dir");

  /* a key the page asks for that a block lacks (the same plant as a missing key, but the sentence that
     names it is the one a student would see: their screen would show the raw key) */
  expect("a t() key a block lacks", mk("asked-key", ({ i18n }) => ({
    i18n: i18n.replace(/(\n  fr: \{\n    dir: 'ltr',\n(?:.*\n)*?)    about_name: '[^']*',\n/, "$1")
  })), 'the page asks for t("about_name")');

  /* a block with no label for a language the picker draws */
  expect("no label for a picker language", mk("no-label", ({ i18n }) => ({
    i18n: i18n.replace(/(\n  fr: \{\n    dir: 'ltr',\n(?:.*\n)*?)    fr: '[^']*',\n/, "$1")
  })), "carries no label for the language");

  /* nothing read at all: a pack with no blocks must exit 3, not print a green line */
  const bare = mk("bare", () => ({ i18n: "window.I18N = {};\n" }));
  const rb = run(bare);
  cases.push({ name: "an empty pack is refused, not passed", ok: rb.empty === true, said: rb.fails.slice(0, 3) });

  let failed = 0;
  for (const c of cases) {
    console.log(`${c.ok ? "PASS" : "FAIL"} i18n-langs self-test: ${c.name}${c.ok ? "" : " -> the check did not catch it: " + JSON.stringify(c.said)}`);
    if (!c.ok) failed++;
  }
  fs.rmSync(base, { recursive: true, force: true });
  console.log(`SELF-TEST CASES: ${cases.length}, failed: ${failed}`);
  return failed;
}

if (process.argv.includes("--self-test")) {
  const failed = selfTest();
  process.exit(failed ? 1 : 0);
}

const r = run(APP);
if (r.empty) {
  console.log(`COULD-NOT-RUN i18n-langs: it read ${r.read} bytes of the page and the packs and found ${r.found} language block(s) - ` +
    `nothing to compare, so this is not a pass`);
  process.exit(3);
}
const c = r.counts;
console.log(`i18n-langs: read ${r.read} bytes (app.js + i18n.js), found ${c.languages} language block(s) ` +
  `(${Object.keys(readPacks(APP).packs).join(", ")}), ${c.keys} keys in all, ${c.asked} keys the page asks for by name, ` +
  `${c.picker} language(s) in the picker`);
for (const f of r.fails) console.log(`FAIL i18n-langs: ${f}`);
if (!r.fails.length) console.log(`PASS i18n-langs: every one of the ${c.languages} languages carries every key the others carry and every key the page asks for`);
process.exit(r.fails.length ? 1 : 0);
