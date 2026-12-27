/* The hand-out page, checked as a page and not as bytes.
   Run:  node alhayat-handout/check/page.mjs [--url https://alroom.pages.dev/] [--file alhayat-handout/index.html]
         node alhayat-handout/check/page.mjs --self-test

   Why this exists. Everything reported about this page tonight was proved by a read-back - a 200, a
   sha256, a cache-busted fetch - and that proves the bytes were right at the moment they were read. It
   does not fail tomorrow if a Mac row disappears from the feed, if the colour cycle stops advancing, or
   if the retry path goes back to a dead one. This does: it renders the page the way a browser does,
   drives its own script, and asserts the three things the page promises.

   No dependencies. The page's script needs a DOM, so this carries the small part of one the page uses,
   and requestAnimationFrame is a queue the check advances by hand - the colour assertion is a fact about
   the script's arithmetic, not about how fast this machine runs. */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const FEED_URL = "https://datum-dl.pages.dev/versions.json";
const WANTED = ["android", "windows", "mac", "mac-intel", "linux", "linux-deb"];

/* ---------- the smallest DOM the page actually uses ---------- */
function makeDom(userAgent, feed) {
  const rafQueue = [];
  let now = 0;

  const style = () => {
    const vars = new Map();
    return {
      setProperty: (k, v) => vars.set(k, String(v)),
      getPropertyValue: (k) => vars.get(k) || "",
      _vars: vars,
    };
  };

  const el = (tag) => {
    const node = {
      tagName: tag.toUpperCase(),
      children: [],
      textContent: "",
      className: "",
      hidden: false,
      href: "",
      _attrs: {},
      appendChild(child) { this.children.push(child); return child; },
      insertAdjacentHTML() {},
      setAttribute(k, v) { this._attrs[k] = String(v); },
      getAttribute(k) { return k in this._attrs ? this._attrs[k] : (k === "href" ? this.href : null); },
      removeAttribute(k) { delete this._attrs[k]; if (k === "href") this.href = ""; },
      addEventListener() {},
      classList: { add() {}, remove() {}, toggle() {} },
      style: style(),
    };
    Object.defineProperty(node, "innerHTML", { get() { return ""; }, set() {} });
    return node;
  };

  const byId = new Map();
  for (const id of ["title", "lang", "sub", "systems", "centre", "licence", "rows", "main", "mainLabel"]) {
    byId.set(id, el(id === "rows" ? "ul" : "div"));
  }

  const document = {
    title: "",
    documentElement: Object.assign(el("html"), { lang: "", dir: "" }),
    body: el("body"),
    getElementById: (id) => byId.get(id) || null,
    createElement: el,
    querySelectorAll(sel) {
      if (sel === "#rows li") return byId.get("rows").children;
      return [];
    },
    addEventListener() {},
  };

  const store = new Map();
  const win = {
    document,
    navigator: { userAgent },
    performance: { now: () => now },
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
    },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    requestAnimationFrame: (fn) => { rafQueue.push(fn); return rafQueue.length; },
    setTimeout: (fn, ms) => { pendingTimeouts.push({ fn, at: now + (ms || 0) }); return pendingTimeouts.length; },
    clearInterval() {},
    setInterval() { return 0; },
    fetch,
    console,
  };
  const pendingTimeouts = [];
  win.window = win;
  win.globalThis = win;

  return {
    win,
    document,
    root: document.documentElement,
    /* Advance the page's own clock and run whatever it queued. Awaiting a macrotask between ticks is what
       lets the page's fetch promise chains settle: a synchronous loop would run the timers but never the
       .then() callbacks, and every assertion below would read an empty page. */
    async step(ms) {
      const end = now + ms;
      while (now < end) {
        now += 16;
        while (pendingTimeouts.length && pendingTimeouts[0].at <= now) pendingTimeouts.shift().fn();
        const due = rafQueue.splice(0, rafQueue.length);
        for (const fn of due) fn(now);
        await new Promise((r) => setImmediate(r));
      }
    },
    rows() {
      /* the version sits three levels down (a > span.meta > small), so the text is collected by walking the
         whole subtree rather than by reading the first level and calling it the row */
      const textOf = (n) => ((n.textContent || "") + " " + (n.children || []).map(textOf).join(" ")).replace(/\s+/g, " ").trim();
      const hrefOf = (n) => {
        if (n.tagName === "A" && n.href) return n.href;
        for (const c of n.children || []) { const h = hrefOf(c); if (h) return h; }
        return "";
      };
      return byId.get("rows").children.map((li) => ({
        text: textOf(li),
        href: hrefOf(li),
        absent: li.className === "absent",
      }));
    },
    byId,
  };
}

/* ---------- render a page source against a feed ---------- */
function render(html, feed, opts = {}) {
  const dom = makeDom(opts.userAgent || "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15", feed);
  let fetches = 0;
  const failures = opts.failFirst || 0;
  dom.win.fetch = async () => {
    fetches += 1;
    if (fetches <= failures) throw new Error("network");
    return { ok: true, json: async () => feed };
  };
  /* every inline script, in the order the page carries them: the rows are drawn by the first and the
     colour cycle runs in the second, and a check that ran only one of them would miss half the page */
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  if (!scripts.length) throw new Error("the page carries no inline <script> block");
  const scriptErrors = [];
  for (const [i, body] of scripts.entries()) {
    try {
      const runner = new Function("window", "document", "navigator", "localStorage", "performance", "requestAnimationFrame", "setTimeout", "fetch", "matchMedia", body);
      runner(dom.win, dom.document, dom.win.navigator, dom.win.localStorage, dom.win.performance, dom.win.requestAnimationFrame, dom.win.setTimeout, dom.win.fetch, dom.win.matchMedia);
    } catch (e) {
      /* a script that throws is a defect the check has to name, not a stack trace it dies on */
      scriptErrors.push(`inline script ${i + 1} threw: ${e && e.message ? e.message : String(e)}`);
    }
  }
  return { dom, scriptErrors, get fetches() { return fetches; } };
}

/* ---------- the assertions ---------- */
/* ---------- the assertions ---------- */
const MAC_UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15";
const WIN_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36";
const ANDROID_UA = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36";

async function rowsFor(html, feed, userAgent) {
  const r = render(html, feed, { userAgent });
  await r.dom.step(60);
  return { rows: r.dom.rows(), errors: r.scriptErrors, dom: r.dom };
}

async function check(html, feed, label) {
  const fails = [];
  const feedPlats = ((feed.products || {})["alhayat-room"] || {}).platforms || {};
  const declared = WANTED.filter((p) => feedPlats[p] && feedPlats[p].state === "build");

  /* 1. A ROW FOR EVERY PLATFORM THE FEED DECLARES, SEEN FROM MORE THAN ONE DEVICE. The page puts the visitor's
        own platform first and keeps the rest below, so a row can be missing for one visitor and present for
        another - which is exactly how a Mac row disappears from a Windows visitor's list and nobody notices.
        Each device is its own render, and every declared platform has to be there in all of them. */
  for (const [who, ua] of [["a Mac visitor", MAC_UA], ["a Windows visitor", WIN_UA], ["an Android visitor", ANDROID_UA]]) {
    const { rows, errors } = await rowsFor(html, feed, ua);
    for (const e of errors) fails.push(`${label}: for ${who}, ${e}`);
    if (!rows.length) { fails.push(`${label}: for ${who}, the page drew no rows at all`); continue; }
    for (const p of declared) {
      const f = feedPlats[p];
      const row = rows.find((r) => r.href && r.href === (f.door || f.url));
      if (!row) { fails.push(`${label}: for ${who}, no row links to the ${p} build the feed declares (${f.version})`); continue; }
      if (!row.text.includes(f.version)) fails.push(`${label}: for ${who}, the ${p} row does not carry the feed's version ${f.version} (row reads "${row.text}")`);
      if (row.absent) fails.push(`${label}: for ${who}, the ${p} row is drawn as "no build" while the feed declares ${f.version}`);
    }
  }

  /* 2. THE ACCENT MOVES. Two reads of the cycle a few seconds of the page's own clock apart; the page holds
        its first write back for 100ms, so the first read is taken after a little time has passed. */
  const { dom } = await rowsFor(html, feed, MAC_UA);
  await dom.step(300);
  const before = dom.root.style.getPropertyValue("--h");
  await dom.step(4000);
  const after = dom.root.style.getPropertyValue("--h");
  if (!before || !after) fails.push(`${label}: the page never wrote --h, so there is no accent to watch`);
  else if (before === after) fails.push(`${label}: the accent did not move in 4s of the page's own clock (--h stayed ${before})`);

  /* 3. THE RETRY. One failed fetch then success still renders; a feed that never answers is asked exactly
        twice and then says so. */
  const retried = render(html, feed, { failFirst: 1 });
  await retried.dom.step(3000);
  if (retried.dom.rows().length === 0) fails.push(`${label}: one failed fetch left the page with no rows, so the retry is gone`);
  if (retried.fetches < 2) fails.push(`${label}: the page did not retry after a failed fetch (${retried.fetches} request)`);

  const dead = render(html, feed, { failFirst: 99 });
  await dead.dom.step(3000);
  if (dead.dom.rows().length !== 0) fails.push(`${label}: a feed that never answers still drew rows`);
  if (dead.fetches !== 2) fails.push(`${label}: a feed that never answers was asked ${dead.fetches} time(s); one retry means exactly 2`);

  return fails;
}

/* ---------- self-test: the same check, on pages that are deliberately broken ---------- */
async function selfTest(html, feed) {
  const mutants = [
    ["a page with the Windows row removed",
      (s) => s.replace("'windows', ", "")],
    ["a page with the Mac rows removed for every visitor",
      (s) => s.replace("var mine = os && plats[os] && plats[os].state === 'build' ? os : '';", "var mine = '';").replace("'mac', 'mac-intel', ", "")],
    ["a page whose colour cycle never runs",
      (s) => s.replace("  requestAnimationFrame(tick);\n})();", "})();")],
    ["a page whose retry is disabled",
      (s) => s.replace("if (attempt < 1) { setTimeout(function () { load(attempt + 1); }, 1200); return; }", "if (false) { return; }")],
  ];
  let bad = 0;
  for (const [label, mutate] of mutants) {
    const broken = mutate(html);
    if (broken === html) { console.log(`SELF-TEST FAIL: the mutation "${label}" changed nothing, so it proves nothing`); bad += 1; continue; }
    const fails = await check(broken, feed, label);
    if (fails.length === 0) { console.log(`SELF-TEST FAIL: ${label} still passed the check`); bad += 1; }
    else {
      console.log(`SELF-TEST PASS (red as it should be): ${label}`);
      for (const f of fails.slice(0, 3)) console.log(`    ${f}`);
      if (fails.length > 3) console.log(`    ... and ${fails.length - 3} more`);
    }
  }
  return bad;
}

/* ---------- main ---------- */
const args = process.argv.slice(2);
const arg = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };

const feed = await (await fetch(FEED_URL, { cache: "no-store" })).json();
let html;
const file = arg("--file");
const url = arg("--url") || "https://alroom.pages.dev/";
if (file) html = fs.readFileSync(file, "utf8");
else {
  const res = await fetch(url + (url.includes("?") ? "&" : "?") + "cb=" + Date.now(), { cache: "no-store" });
  if (!res.ok) { console.log(`FAIL: ${url} answered ${res.status}`); process.exit(1); }
  html = await res.text();
  // CHARACTERS ARE NOT BYTES. html.length counts UTF-16 code units, and this page is Arabic, so it reported
  // 155,485 "bytes" for a page that is 155,939 bytes on the host - two numbers for one page, which is the shape
  // that bites a month later. Both numbers are printed with their names so the next reader never has to guess.
  console.log(`read ${url} (${Buffer.byteLength(html, 'utf8')} bytes, ${html.length} characters)`);
}

if (args.includes("--self-test")) {
  const bad = await selfTest(html, feed);
  console.log(bad === 0 ? "SELF-TEST OK: every mutant went red" : `SELF-TEST FAILED: ${bad} mutant(s) did not go red`);
  process.exit(bad === 0 ? 0 : 1);
}

const fails = await check(html, feed, file ? path.basename(file) : url);
if (fails.length) { for (const f of fails) console.log("FAIL " + f); process.exit(1); }
console.log(`PASS: ${WANTED.filter((p) => feed.products["alhayat-room"].platforms[p]?.state === "build").join(", ")} all have a row at the feed's version, the accent moved, and the retry is present`);
