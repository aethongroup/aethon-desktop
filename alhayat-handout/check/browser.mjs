/* The hand-out page, seen the way a person sees it.
   Run:  node alhayat-handout/check/browser.mjs [--url https://alroom.pages.dev/]

   Why this exists next to page.mjs. That check renders the page in a small DOM shim, which proves the rows
   are built, the accent is written and the retry works - but it cannot see whether a row is *visible*. A row
   with display:none, height 0, opacity 0 or an ancestor that clips it exists in the DOM and is invisible on
   the screen, and invisible-but-present is the failure a person actually notices. This one uses a real
   browser and asks the computed style, then reads the accent twice from the same place a painter would.

   Nightly, not on every deploy: a browser on each publish buys little over the shim and costs a runner.
   Needs playwright + chromium:  npx playwright install --with-deps chromium */

import { chromium } from "playwright";

const URL = (() => {
  const i = process.argv.indexOf("--url");
  return i >= 0 ? process.argv[i + 1] : "https://alroom.pages.dev/";
})();
const FEED = "https://datum-dl.pages.dev/versions.json";
const WANTED = ["android", "windows", "mac", "mac-intel", "linux", "linux-deb"];
const DEVICES = [
  ["Mac", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15", 1440, 900],
  ["Windows", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36", 1440, 900],
  ["Android phone", "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36", 390, 844],
];

const fails = [];
const ok = [];

const feed = await (await fetch(FEED, { cache: "no-store" })).json();
const plats = ((feed.products || {})["alhayat-room"] || {}).platforms || {};
const declared = WANTED.filter((p) => plats[p] && plats[p].state === "build");

const browser = await chromium.launch();
try {
  for (const [name, ua, width, height] of DEVICES) {
    const context = await browser.newContext({ userAgent: ua, viewport: { width, height } });
    const page = await context.newPage();
    await page.goto(URL + (URL.includes("?") ? "&" : "?") + "cb=" + Date.now(), { waitUntil: "load", timeout: 45000 });
    await page.waitForFunction(() => document.querySelectorAll("#rows li").length > 0, null, { timeout: 20000 }).catch(() => {});

    /* every declared platform: present, visible by its computed style, and carrying the feed's version */
    const seen = await page.evaluate(() => {
      const visible = (el) => {
        if (!el) return false;
        const cs = getComputedStyle(el);
        const box = el.getBoundingClientRect();
        if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) === 0) return false;
        if (box.width < 1 || box.height < 1) return false;
        for (let p = el.parentElement; p; p = p.parentElement) {
          const ps = getComputedStyle(p);
          if (ps.display === "none" || ps.visibility === "hidden" || Number(ps.opacity) === 0) return false;
        }
        return true;
      };
      return [...document.querySelectorAll("#rows li")].map((li) => ({
        text: li.innerText.replace(/\s+/g, " ").trim(),
        href: li.querySelector("a")?.href || "",
        visible: visible(li),
        box: (() => { const b = li.getBoundingClientRect(); return { w: Math.round(b.width), h: Math.round(b.height), top: Math.round(b.top) }; })(),
      }));
    });

    for (const p of declared) {
      const f = plats[p];
      const row = seen.find((r) => r.href && r.href === (f.door || f.url));
      if (!row) { fails.push(`${name}: no row for ${p} (feed ${f.version})`); continue; }
      if (!row.visible) fails.push(`${name}: the ${p} row is in the DOM but not visible (box ${row.box.w}x${row.box.h})`);
      if (!row.text.includes(f.version)) fails.push(`${name}: the ${p} row reads "${row.text}" and not the feed's ${f.version}`);
      else ok.push(`${name}: ${p} ${f.version} visible at ${row.box.w}x${row.box.h}`);
    }

    /* the accent, read from the computed style - the value a painter would use - twice, five seconds apart */
    const h1 = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--h").trim());
    await page.waitForTimeout(5000);
    const h2 = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--h").trim());
    if (!h1 || !h2) fails.push(`${name}: --h is not on the document, so there is no accent to read`);
    else if (h1 === h2) fails.push(`${name}: the accent did not move in five seconds (--h stayed ${h1})`);
    else ok.push(`${name}: accent moved ${h1} -> ${h2} in 5s`);

    await context.close();
  }
} finally {
  await browser.close();
}

for (const line of ok) console.log("ok   " + line);
for (const line of fails) console.log("FAIL " + line);
console.log(fails.length ? `${fails.length} failure(s) on ${URL}` : `PASS: every declared platform is visible on screen for every device, and the accent moves (${URL})`);
process.exit(fails.length ? 1 : 0);
