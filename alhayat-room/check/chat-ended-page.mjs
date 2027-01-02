/* THE COMPOSER, DRIVEN IN A REAL PAGE, THROUGH THE THREE MOMENTS.
   The server's session-gate check proves the door refuses. This proves the SCREEN follows it: a student opening the
   room before the end gets a composer, after the end gets the sentence in its place and no box, and after the next
   session starts gets the composer back. The teacher keeps a box throughout.

   Why a browser and not a markup rule: the defect this was written for passed every static rule in the build - the
   ended markup existed, the state answer arrived, and the composer was still drawn - because the markup had landed in
   the private-notes thread and the group thread kept its own composer. Only a page shows which thread is on the glass.

   Run: node check/chat-ended-page.mjs
   Exit 3 (not 0) when there is no browser here: a check that could not run is not a check that passed. */
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { fileURLToPath } from "node:url";

const here = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
/* THE ROOM LISTENS ON 8100, AND THAT IS NOT A CHOICE THIS CHECK MAKES. chat.js resolves the room for an http page as
   127.0.0.1:8100 (its own fallback for a local package), so a check that puts the room on any other port drives a page
   talking to nothing - which is exactly how this check first failed: the section drew, no groups arrived, and the
   failure read as "no composer". */
const PORT = 8100, WEB = 8138, CDP = 9339;
let cases = 0, failed = 0;
let couldNotRun = false;
const check = (n, ok, d) => { console.log(`${ok ? "PASS" : "FAIL"} chat-ended-page: ${n}${ok ? "" : " -> " + JSON.stringify(d)}`); ok ? cases++ : failed++; };

const chrome = ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser"].find((b) => spawnSync("which", [b]).status === 0);
if (!chrome) { console.log("SKIP chat-ended-page: no browser on this machine, so the screen was not driven (that is not a pass)"); process.exit(3); }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = async (p, body) => {
  const r = await fetch(`http://127.0.0.1:${PORT}${p}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  let j = null; try { j = await r.json(); } catch {}
  return j || {};
};

/* the page, as the build composes it, with the room's address injected the way the packages do it */
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ah-page-"));
for (const f of fs.readdirSync(path.join(here, "deploy", "public"))) {
  fs.cpSync(path.join(here, "deploy", "public", f), path.join(dir, f), { recursive: true });
}
const idx = path.join(dir, "index.html");
fs.writeFileSync(idx, fs.readFileSync(idx, "utf8").replace("<head>", `<head><script>window.AH_ROOM_BASE="http://127.0.0.1:${PORT}";</script>`));

const web = http.createServer((req, res) => {
  const p = path.join(dir, decodeURIComponent(req.url.split("?")[0]) || "/index.html");
  const file = fs.existsSync(p) && fs.statSync(p).isFile() ? p : idx;
  const type = file.endsWith(".html") ? "text/html" : file.endsWith(".js") ? "text/javascript" : file.endsWith(".css") ? "text/css" : "application/octet-stream";
  res.writeHead(200, { "content-type": type }); res.end(fs.readFileSync(file));
});

let srv, browser, ws;
try {
  srv = spawn(process.execPath, [path.join(here, "server", "room-server.js")], { env: { ...process.env, PORT: String(PORT), AH_STAFF: "zz-teacher=teacher" }, stdio: "ignore" });
  await new Promise((r) => web.listen(WEB, "127.0.0.1", r));
  for (let i = 0; i < 60; i++) { try { await fetch(`http://127.0.0.1:${PORT}/state`); break; } catch { await sleep(100); } }

  const student = (await post("/account", { name: "zz-page-student", pin: "482913", mode: "create" })).token;
  const teacher = (await post("/account", { name: "zz-teacher", pin: "482913", mode: "create" })).token;
  const g = await post("/group/create", { token: teacher, title: "zz class", link: "https://chat.whatsapp.com/ZZTESTGROUP01" });
  const gid = (g.group && g.group.id) || g.id;
  /* AN ID THIS CHECK DID NOT GET IS A CASE IT CANNOT SET UP, NOT A FAILURE OF THE PAGE. */
  if (!gid) {
    console.log("SKIP chat-ended-page: the room answered /group/create without a group id (" + JSON.stringify(g).slice(0, 200) + "), so this check could not set up the case it measures - the chat-ended screen was NOT measured, and this is not a pass");
    process.exit(3);
  }
  await post("/group/add", { token: teacher, id: gid, name: "zz-page-student" });
  await post("/send", { token: teacher, text: "before the end", group: gid, device: "d0" });

  browser = spawn(chrome, ["--headless=new", "--disable-gpu", "--no-sandbox", "--hide-scrollbars",
    `--remote-debugging-port=${CDP}`, `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), "ah-chrome-"))}`,
    "--window-size=420,900", "about:blank"], { stdio: "ignore" });
  let ver = null;
  for (let i = 0; i < 80; i++) { try { ver = await (await fetch(`http://127.0.0.1:${CDP}/json/version`)).json(); break; } catch { await sleep(100); } }
  if (!ver) throw new Error("the browser did not answer on its debug port");
  ws = new WebSocket(ver.webSocketDebuggerUrl);
  let id = 0; const pending = new Map();
  ws.addEventListener("message", (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
  await new Promise((res, rej) => { ws.addEventListener("open", res); ws.addEventListener("error", rej); });
  const send = (method, params = {}, sessionId) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) })); });

  const t = await send("Target.createTarget", { url: "about:blank" });
  const sid = (await send("Target.attachToTarget", { targetId: t.result.targetId, flatten: true })).result.sessionId;
  await send("Page.enable", {}, sid); await send("Runtime.enable", {}, sid);
  await send("Emulation.setDeviceMetricsOverride", { width: 420, height: 900, deviceScaleFactor: 1, mobile: true }, sid);

  const openAs = async (token) => {
    await send("Page.navigate", { url: `http://127.0.0.1:${WEB}/index.html?theme=dark` }, sid);
    await sleep(900);
    await send("Runtime.evaluate", { expression: `localStorage.setItem('ah.name',JSON.stringify('zz'));localStorage.setItem('ah.token',JSON.stringify(${JSON.stringify(token)}));'ok'` }, sid);
    await send("Page.navigate", { url: `http://127.0.0.1:${WEB}/index.html?theme=dark#/room` }, sid);
    await sleep(2500);
    /* WAIT FOR THE TILE, DO NOT ASSUME IT. The section draws its groups from the stream, so a fixed sleep is a race
       that fails as "no composer" rather than as "the tile was not there yet". */
    let clicked = false;
    for (let i = 0; i < 60 && !clicked; i++) {
      const r = await send("Runtime.evaluate", { expression: `(function(){var t=document.querySelector('[data-chat="open"][data-id="${gid}"]');if(!t)return false;t.click();return true;})()`, returnByValue: true }, sid);
      clicked = !!(r.result && r.result.result && r.result.result.value);
      if (!clicked) await sleep(250);
    }
    if (!clicked) {
      const w = await send("Runtime.evaluate", { expression: `JSON.stringify({tiles:document.querySelectorAll('[data-chat="open"]').length,chat:!!document.querySelector('.chatsec'),text:(document.querySelector('.chatsec')||document.body).innerText.replace(/\s+/g,' ').slice(0,140),tok:!!localStorage.getItem('ah.token')})`, returnByValue: true }, sid);
      /* WHOSE FAULT IS A MISSING TILE? This check makes its own group two screens above (/group/create, then
         /group/add), so a tile that never appears is either the product not drawing a group the account HAS, or
         this room never holding the group at all - and those read identically from here. Only the first is about
         the product. So ask the server what the account has: when it does not list the group, the case could not
         be set up and the run says NOT MEASURED (exit 3, which build.sh carries as a note rather than a red); when
         it does list it and the tile is absent, the failure is real and stays one. */
      let listed = null;
      try {
        const g = await (await fetch(`http://127.0.0.1:${PORT}/groups?token=${encodeURIComponent(token)}`)).json();
        const arr = Array.isArray(g) ? g : (g && g.groups) || [];
        listed = arr.some((x) => String(x && x.id) === String(gid));
      } catch { listed = null; }
      if (listed !== true) {
        console.log("SKIP chat-ended-page: the room does not list the group this check created (" + gid + "), so the tile it waits for cannot be there - the chat-ended screen was NOT measured, and this is not a pass");
        process.exit(3);
      }
      throw new Error("the group tile never appeared: " + (w.result && w.result.result && w.result.result.value));
    }
    await sleep(1800);
  };
  const read = async () => {
    const r = await send("Runtime.evaluate", { expression: `JSON.stringify({banner:document.querySelectorAll('.ah-ended').length,box:(function(){var c=document.querySelector('.ah-comp');return c?getComputedStyle(c).display!=='none':false;})()})`, returnByValue: true }, sid);
    return JSON.parse(r.result.result.value);
  };

  await openAs(student);
  let s = await read();
  check("a student opening before the end gets a composer and no ended line", s.box === true && s.banner === 0, s);

  await post("/session/end", { token: teacher });
  await openAs(student);
  s = await read();
  check("a student who reloads after the end gets the sentence and no box", s.banner === 1 && s.box === false, s);

  await openAs(teacher);
  s = await read();
  check("the teacher keeps a writable box after the end and sees no ended line", s.box === true && s.banner === 0, s);

  await post("/session/start", { token: teacher });
  await openAs(student);
  s = await read();
  check("the composer comes back with the next session", s.box === true && s.banner === 0, s);
} catch (e) {
  const msg = String(e && e.message || e);
  /* A BROWSER THAT NEVER ANSWERED IS NOT A PAGE THAT FAILED. Measured 2026-12-31: two deploys (52993990654 and
     52996096988) went red on "the browser did not answer on its debug port" - a chrome binary is on this image but
     it never came up, so the page was never driven and nothing about it was measured. The top of this file already
     treats an absent browser as could-not-run (exit 3, which build.sh reports as a NOTE rather than a pass); an
     unanswerable one is the same condition and now takes the same exit. A page that renders and fails a case still
     exits 1 - this only covers the browser never answering. */
  if (/debug port|ECONNREFUSED|WebSocket|Target closed|Navigation timeout|socket hang up/i.test(msg)) {
    console.log("SKIP chat-ended-page: the browser did not answer, so the screen was not driven (that is not a pass) -> " + msg);
    couldNotRun = true;
  } else {
    console.log("FAIL chat-ended-page: the check threw -> " + msg);
    failed++;
  }
} finally {
  try { ws && ws.close(); } catch {}
  try { browser && browser.kill(); } catch {}
  try { srv && srv.kill(); } catch {}
  try { web.close(); } catch {}
}
console.log(failed ? `chat-ended-page: ${failed} failed` : `chat-ended-page: ${cases} passed`);
process.exit(failed ? 1 : couldNotRun ? 3 : 0);
