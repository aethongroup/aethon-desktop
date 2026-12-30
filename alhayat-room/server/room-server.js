/* Al-Hayat room server: real presence and a shared chat, no dependencies.
   GET  /events?name=&device=  → server-sent events: presence + chat + history
   POST /send  {name, text, group?} → a message from one client: to the whole room, or to one group's members
   GET  /groups?token=        → the groups this account is in, with their last message
   POST /group/create {token,title,link}   → a group owned by this account, carrying its WhatsApp/Telegram link
   POST /group/linked {token,id,members}   → the bridge reports the linked group's members; owner only
   POST /group/join   {token,id}           → this account joins a group
   POST /group/add    {token,id,name}      → a member puts another account in the group
   POST /group/leave  {token,id}           → this account leaves
   GET  /group/msgs?token=&id=             → that group's messages, members only
   POST /dm {token,name}                   → the two-person group with that account, made if it is not there
   POST /msg/state {token,id,state}        → open or done on a request, members only
   GET  /stats?token=                      → the numbers screen, computed from this account's groups
   GET  /state                 → what the server currently holds (for checks)          */
const http = require("http");
const { execFile } = require("child_process");
const crypto = require("crypto");
const PORT = process.env.PORT || 8100;

const clients = new Map();          // id -> {id, name, device, res, since, seen}
const ALIVE_MS = 120000;
const HAND_MS = 90000;         // the same window the Worker holds a raised hand for   // keeps the local mirror equal to deploy/src/room.js
const history = [];                 // last messages, replayed to anyone who joins
const groups = new Map();           // id -> {id, title, owner, members:[name], at}
const gmsgs = new Map();            // id -> that group's last messages, members only
const selfNotes = new Map();        // lower-cased account name -> that account's own notes, and nobody else's
const MAX_GMSGS = 200;
/* the same two windows the Worker carries: hidden at once, purged after thirty days, and the sender line of a
   deleted account's messages becomes this instead of the name */
/* AH_TEST_* because they are not settings: only a check sets them, and this server says so at startup when one is
   present, the same sentence the Worker's object logs on construction. */
const TEST_GRACE = Number(process.env.AH_TEST_DELETE_GRACE_MS || 0);
const TEST_SWEEP = Number(process.env.AH_TEST_SWEEP_MS || 0);
const DELETE_GRACE_MS = TEST_GRACE || 30 * 24 * 60 * 60 * 1000;
const SWEEP_MS = TEST_SWEEP || 24 * 60 * 60 * 1000;
if (TEST_GRACE || TEST_SWEEP) {
  console.log("[alhayat-room] TEST-ONLY window in use: AH_TEST_DELETE_GRACE_MS=" + (TEST_GRACE || "unset") +
    " AH_TEST_SWEEP_MS=" + (TEST_SWEEP || "unset") + " - this server is not running the production grace of " +
    DELETE_GRACE_MS + "ms");
}
const TOMBSTONE_NAME = "حساب محذوف";
let lastSweepAt = 0;
const auditAcct = [];
/* the same exemption the deployed room carries: the newest ten messages that hold a file are kept beside the
   window instead of inside it, so a shared recording does not vanish when the conversation moves on */
const MAX_ATT_KEEP = 10;

function trimBox(box, limit) {
  if (!Array.isArray(box) || box.length <= limit) return box;
  const exempt = new Set();
  for (let i = box.length - 1; i >= 0 && exempt.size < MAX_ATT_KEEP; i--) {
    if (box[i] && box[i].att) exempt.add(i);
  }
  const keep = new Set();
  let plain = 0;
  for (let i = box.length - 1; i >= 0; i--) {
    if (exempt.has(i)) { keep.add(i); continue; }
    if (plain < limit) { keep.add(i); plain++; }
  }
  return box.filter((m, i) => keep.has(i));
}
let gidN = 1;
let selfSeq = 0;
const names = new Map();            // device -> the name that student chose on first open
const accounts = new Map();

/* THE PURGE, THE ONE PLACE AN ACCOUNT LEAVES THIS SERVER FOR GOOD. Same rule as the Worker's daily sweep: only a
   staff delete marks deletedAt, only thirty days later does the record go, and the messages it wrote stay with the
   sender line tombstoned. Called on requests, throttled, so the standalone mirror ages an account the way the
   deployed room does without a timer of its own. */
function purgeDeleted() {
  const now = Date.now();
  if (now - lastSweepAt < SWEEP_MS) return 0;
  lastSweepAt = now;
  let purged = 0;
  for (const [name, acc] of accounts) {
    if (!acc || !acc.deletedAt || now - Number(acc.deletedAt) < DELETE_GRACE_MS) continue;
    accounts.delete(name);
    tokens.delete(acc.token);
    for (const [tk, who] of tokens) if (who === name) tokens.delete(tk);
    officeThreads.delete(String(name).toLowerCase());
    linkBy.delete(name);
    for (const g of groups.values()) {
      if ((g.members || []).indexOf(name) < 0) continue;
      g.members = g.members.filter((x) => x !== name);
    }
    purged++;
  }
  return purged;
}
const attachments = new Map();      // id -> the bytes of a chat attachment, the same two routes the deployed room carries         // name -> {name, salt, hash, token, progress}

/* WHO MAY ANSWER ENQUIRIES, decided here and only here. The section this unlocks is an inbox of people
   talking to the centre on WhatsApp, Messenger and Instagram, so a role kept on the device would be a
   role a student could set. AH_STAFF is "name=role" pairs - "منة=teacher,أ. محمد=admin" - read from the
   server's own environment; everyone not named there is a student, which is what everyone has been
   until now, so nothing changes for a single student.
   AH_MAKTAB=1 says the inbox's routes are actually served by this Worker. Until they are, the room must
   not draw a frame that points at nothing: the chat stays, and the office does not appear. */
const STAFF = new Map(String(process.env.AH_STAFF || "").split(",").map((x) => x.trim()).filter(Boolean)
  .map((x) => { const i = x.lastIndexOf("="); return i < 0 ? null : [x.slice(0, i).trim(), x.slice(i + 1).trim().toLowerCase()]; })
  .filter((x) => x && x[0] && (x[1] === "admin" || x[1] === "teacher")));
const roleOf = (name) => STAFF.get(String(name || "").trim()) || "student";
/* THE CLASS'S SESSION, mirroring the Worker's (deploy/src/room.js). A class ends when the teacher ends the session,
   not on a clock and not on a token: the gate is read here, at the write, so a token that outlives the end cannot
   post. No record means open, so a room nobody has closed behaves exactly as it did before this existed. */
const session = { open: true, at: null, by: null };
const isStaff = (name) => roleOf(name) !== "student";
const OFFICE = String(process.env.AH_MAKTAB || "") === "1";         // name -> {name, salt, hash, token, progress}
const tokens = new Map();           // token -> name
const officeThreads = new Map();     // lower-cased name -> the student's office thread
let officeSeq = 0;
const linkCodes = new Map();        // code -> {name, exp}: the one-time code the app shows and the bot redeems
const linkBy = new Map();           // name -> the one live code for that account
const linkFails = new Map();        // key -> {n, at}: one counter per caller, never one for the room
const failsOf = (key) => {
  const f = linkFails.get(key) || { n: 0, at: 0 };
  return f.at && Date.now() - f.at < 3600000 ? f : { n: 0, at: 0 };
};
function mergeView(oldV, newV) {
  // one store keyed by section; the newer entry wins, so a device that only knows
  // some sections can never wipe the others
  const out = Object.assign({}, oldV || {});
  for (const [sec, nv] of Object.entries(newV || {})) {
    if (!nv || typeof nv !== "object") continue;
    const ov = out[sec];
    if (!ov || (Number(nv.at) || 0) >= (Number(ov.at) || 0)) out[sec] = nv;
  }
  return out;
}

function mergeProgress(oldP, newP) {
  const out = Object.assign({}, oldP || {});
  for (const [lesson, np] of Object.entries(newP || {})) {
    const op = out[lesson] || { ex: {}, done: false };
    const ex = Object.assign({}, op.ex || {});
    for (const [i, v] of Object.entries((np && np.ex) || {})) if (v) ex[i] = true;
    out[lesson] = { ex, done: !!(op.done || (np && np.done)) };
  }
  return out;
}
const hashPin = (pin, salt) => crypto.createHash("sha256").update(salt + "|" + pin).digest("hex");
let nextId = 1;
const MAX_HISTORY = 60;

function presence() {
  const seen = new Set();
  const out = [];
  for (const c of clients.values()) {
    const key = c.device || c.id;
    if (seen.has(key)) continue;
    seen.add(key);
    /* THE HAND IS PRESENCE, AND IT EXPIRES BY BEING OLD. The Worker has carried this since the classroom app
       (deploy/src/room.js): the raise is applied to the device's record, a stale one is simply not reported, and the
       broadcast that already exists carries it. This mirror had drifted and reported no hand at all. */
    const hand = c.hand && (Date.now() - c.hand) <= HAND_MS ? c.hand : null;
    out.push({ id: c.device || c.id, name: c.name, since: c.since, pic: c.pic || null, hand });
  }
  return out;
}

function send(res, event, data) {
  try { res.write("event: " + event + "\ndata: " + JSON.stringify(data) + "\n\n"); } catch {}
}
function broadcast(event, data) {
  for (const c of clients.values()) send(c.res, event, data);
}
function prune() {
  const now = Date.now();
  let changed = false;
  for (const [id, c] of clients) if (now - c.seen > ALIVE_MS) { clients.delete(id); changed = true; }
  if (changed) broadcastPresence();
}
setInterval(prune, 10000);
function broadcastPresence() { broadcast("presence", { people: presence(), count: clients.size }); }

/* GROUPS ARE CHANNELS, NOT LABELS. A message posted to a group is delivered only to the connections whose
   account is a member of it, and its history is kept per group - filtering on the client would hand every
   student every other group's messages and call it privacy. Membership is the account name, never the
   device: a student who opens the app on a second phone is in the same groups. */
function groupView(g, viewer) {
  const ms = gmsgs.get(g.id) || [];
  /* the link is an invite, so only the owner is given it back; everyone else sees the state */
  const out = { id: g.id, title: g.title, owner: g.owner, members: g.members.slice(),
                count: ms.length, last: ms.length ? ms[ms.length - 1] : null,
                state: g.state || "app" };
  if (viewer && viewer === g.owner) out.link = g.link || null;
  return out;
}
function groupsFor(name) {
  const out = [];
  for (const g of groups.values()) if (g.members.indexOf(name) >= 0) out.push(groupView(g, name));
  out.sort(function (a, b) { return String((b.last && b.last.at) || "").localeCompare(String((a.last && a.last.at) || "")); });
  return out;
}
/* THE NUMBERS ARE COUNTED, NOT DECORATED. Every figure on the screen is computed here from the messages
   this account's groups actually hold: first-reply time is the gap from a message to the first answer by
   somebody else, resolution is done requests over all requests, and the AI share counts messages that
   carry an ai flag - which nothing in this room sets, so it reads zero rather than a flattering number. */
function statsFor(name) {
  const mine = [];
  for (const g of groups.values()) if (g.members.indexOf(name) >= 0) mine.push(g);
  const days = {};
  const now = Date.now();
  for (let i = 0; i < 7; i++) {
    const k = new Date(now - (6 - i) * 864e5).toISOString().slice(0, 10);
    days[k] = { day: k, msgs: 0, asks: 0 };
  }
  let messages = 0, requests = 0, done = 0, aiN = 0, firstSum = 0, firstN = 0;
  const byKind = new Map();
  const load = new Map();
  for (const g of mine) {
    const list = gmsgs.get(g.id) || [];
    for (let k = 0; k < list.length; k++) {
      const m = list[k];
      messages++;
      const kind = m.kind || "msg";
      byKind.set(kind, (byKind.get(kind) || 0) + 1);
      if (kind !== "msg") { requests++; if (m.state === "done") done++; }
      if (m.ai) aiN++;
      const p = load.get(m.from) || { name: m.from, groups: new Set(), messages: 0, replySum: 0, replyN: 0 };
      p.messages++;
      p.groups.add(g.id);
      const prev = list[k - 1];
      if (prev && prev.from !== m.from) {
        const gap = (new Date(m.at).getTime() - new Date(prev.at).getTime()) / 1000;
        if (gap >= 0 && gap < 86400) { p.replySum += gap; p.replyN++; }
      }
      load.set(m.from, p);
      const dk = String(m.at).slice(0, 10);
      if (days[dk]) { days[dk].msgs++; if (kind !== "msg") days[dk].asks++; }
    }
    for (let k = 1; k < list.length; k++) {
      if (list[k].from !== list[k - 1].from) {
        const gap = (new Date(list[k].at).getTime() - new Date(list[k - 1].at).getTime()) / 1000;
        if (gap >= 0 && gap < 86400) { firstSum += gap; firstN++; }
        break;
      }
    }
  }
  const agents = [];
  for (const p of load.values()) {
    agents.push({ name: p.name, groups: p.groups.size, messages: p.messages,
                  avg: p.replyN ? Math.round(p.replySum / p.replyN) : 0 });
  }
  agents.sort((a, b) => b.messages - a.messages);
  return { ok: true, groups: mine.length, messages: messages, requests: requests, open: requests - done,
           done: done, aiReplies: aiN, share: messages ? Math.round((aiN / messages) * 100) : 0,
           avgFirst: firstN ? Math.round(firstSum / firstN) : 0,
           resolution: requests ? Math.round((done / requests) * 100) : 0,
           series: Object.keys(days).sort().map((k) => days[k]),
           byKind: Array.from(byKind.entries()).map(([kind, count]) => ({ kind: kind, count: count }))
                     .sort((a, b) => b.count - a.count),
           agents: agents };
}
function broadcastGroups() {
  for (const c of clients.values()) if (c.acc) send(c.res, "groups", { groups: groupsFor(c.acc) });
}

const server = http.createServer((req, res) => {
  /* WHAT WAS ASKED, SO A FRAME CAN BE READ WITH IT. A screen cannot say whether a page had no token or a token
     this server refused; this line and the answer below can. The token is counted, never printed. */
  try {
    const u = new URL(req.url, "http://room.invalid");
    console.log(new Date().toISOString(), req.method, u.pathname,
      u.searchParams.has("token") ? "token=" + String(u.searchParams.get("token")).length + "ch" : "");
  } catch (_) {}
  purgeDeleted();
  const url = new URL(req.url, "http://localhost");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "content-type");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }

  if (url.pathname === "/events") {
    let name = (url.searchParams.get("name") || "طالب").slice(0, 40);
    const device = (url.searchParams.get("device") || "device").slice(0, 40);
    const tok = String(url.searchParams.get("token") || "");
    const accName = tok ? tokens.get(tok) : null;
    if (accName) name = accName;            // the account is the identity, not the typed label
    const acc0 = accName ? accounts.get(accName) : null;
    const myPic = acc0 && acc0.pic ? acc0.pic.data : null;
    const id = String(nextId++);
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no"
    });
    res.write("retry: 2000\n\n");
    /* one row per device: a reconnect replaces the old row instead of adding a second */
    for (const [oldId, c] of clients) if (device && c.device === device) { try { c.res.end(); } catch {} clients.delete(oldId); }
    const client = { id, name, device, res, since: new Date().toISOString(), seen: Date.now(), pic: myPic, acc: accName || null };
    clients.set(id, client);
    send(res, "hello", { you: device || id, people: presence(), history,
                         groups: accName ? groupsFor(accName) : [] });
    broadcastPresence();
    const beat = setInterval(() => { try { res.write(": ping\n\n"); } catch {} }, 15000);
    req.on("close", () => {
      clearInterval(beat);
      clients.delete(id);
      broadcastPresence();
    });
    return;
  }

  if (url.pathname === "/send" && req.method === "POST") {
    let body = "";
    req.on("data", (d) => { body += d; if (body.length > 4000) req.destroy(); });
    req.on("end", () => {
      let msg;
      try { msg = JSON.parse(body || "{}"); } catch { msg = {}; }
      const text = String(msg.text || "").trim().slice(0, 500);
      let from = String(msg.name || "?").slice(0, 40);
      const accName = msg.token ? tokens.get(String(msg.token)) : null;
      if (accName) from = accName;
      const clientId = String(msg.device || "");
      if (!text) { res.writeHead(400); return res.end(JSON.stringify({ ok: false, error: "empty" })); }
      const accS = accName ? accounts.get(accName) : null;
      const gid = String(msg.group || "");
      const g = gid ? groups.get(gid) : null;
      if (gid && !g) { res.writeHead(404); return res.end(JSON.stringify({ ok: false, error: "no_group" })); }
      if (g && g.members.indexOf(from) < 0) { res.writeHead(403); return res.end(JSON.stringify({ ok: false, error: "not_member" })); }
      /* THE SESSION DECIDES WHETHER THIS WRITE LANDS. A student is refused with a sentence after the end; the
         teacher may still post a closing note until the next session starts. */
      if (!session.open && !isStaff(from)) {
        res.writeHead(403, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({ ok: false, error: "class_ended", sayKey: "class_ended",
          say: "This class has ended, so the message was not posted. It opens again when the teacher starts the next one." }));
      }
      const kind = String(msg.kind || "msg").slice(0, 12);
      const entry = { id: "m" + nextId++, from, text, at: new Date().toISOString(), clientId,
                      pic: accS && accS.pic ? accS.pic.data : null };
      if (kind && kind !== "msg") { entry.kind = kind; entry.state = "open"; }
      /* WHAT KIND OF THING IT IS: code, a link, a table, a number, a date or an image. The sender names it, the
         message carries it, and every phone draws the same card instead of re-guessing from the text. */
      if (msg.fmt && msg.fmt !== "plain") entry.fmt = String(msg.fmt).slice(0, 8);
      if (msg.ai) entry.ai = true;
      if (g) entry.group = g.id;
      let delivered = 0;
      if (g) {
        const box = gmsgs.get(g.id) || [];
        box.push(entry);
        gmsgs.set(g.id, trimBox(box, MAX_GMSGS));
        for (const c of clients.values()) {
          if (c.acc && g.members.indexOf(c.acc) >= 0) { send(c.res, "message", entry); delivered++; }
        }
      } else {
        history.push(entry);
        { const kept = trimBox(history, MAX_HISTORY); history.length = 0; history.push(...kept); }
        broadcast("message", entry);
        delivered = clients.size;
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, id: entry.id, delivered }));
    });
    return;
  }

  if (url.pathname === "/stats") {
    const acc = accounts.get(tokens.get(String(url.searchParams.get("token") || "")) || "");
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify(acc ? statsFor(acc.name) : { ok: false }));
  }

  /* THE NODE SERVER ANSWERS EVERY ROUTE THE WORKER DOES, because check/routes.mjs walks the Worker's route
     list and fails the build for a route this server does not serve. Same rule as the Worker: the author or
     the centre's staff may take a message back, and nobody else. */
  if (url.pathname === "/group/delete" && req.method === "POST") {
    let body = "";
    req.on("data", (d) => { body += d; if (body.length > 4000) req.destroy(); });
    req.on("end", () => {
      let m = {}; try { m = JSON.parse(body || "{}"); } catch { m = {}; }
      const reply = (o, code) => { res.writeHead(code || 200, { "Content-Type": "application/json" }); res.end(JSON.stringify(o)); };
      const acc = accounts.get(tokens.get(String(m.token || "")) || "");
      if (!acc) return reply({ ok: false, error: "no_account" }, 401);
      const g = groups.get(String(m.id || ""));
      if (!g) return reply({ ok: true, removed: 0 });
      const staff = acc.role === "admin" || acc.role === "teacher";
      if (g.owner !== acc.name && !staff) return reply({ ok: false, error: "not_owner" }, 403);
      groups.delete(g.id);
      gmsgs.delete(g.id);
      return reply({ ok: true, removed: 1 });
    });
    return;
  }

  if (url.pathname === "/msg/delete" && req.method === "POST") {
    let body = "";
    req.on("data", (d) => { body += d; if (body.length > 4000) req.destroy(); });
    req.on("end", () => {
      let m = {}; try { m = JSON.parse(body || "{}"); } catch { m = {}; }
      const reply = (o, code) => { res.writeHead(code || 200, { "Content-Type": "application/json" }); res.end(JSON.stringify(o)); };
      const acc = accounts.get(tokens.get(String(m.token || "")) || "");
      if (!acc) return reply({ ok: false, error: "no_account" }, 401);
      const want = String(m.id || "");
      const staff = acc.role === "admin" || acc.role === "teacher";
      const gid = String(m.group || "");
      if (gid) {
        const list = gmsgs.get(gid) || [];
        const i = list.findIndex((x) => x.id === want);
        if (i < 0) return reply({ ok: true, removed: 0 });
        if (list[i].from !== acc.name && !staff) return reply({ ok: false, error: "not_owner" }, 403);
        list.splice(i, 1);
        gmsgs.set(gid, list);
        return reply({ ok: true, removed: 1 });
      }
      const j = history.findIndex((x) => x.id === want);
      if (j < 0) return reply({ ok: true, removed: 0 });
      if (history[j].from !== acc.name && !staff) return reply({ ok: false, error: "not_owner" }, 403);
      history.splice(j, 1);
      return reply({ ok: true, removed: 1 });
    });
    return;
  }

  if (url.pathname === "/msg/state" && req.method === "POST") {
    let body = "";
    req.on("data", (d) => { body += d; if (body.length > 4000) req.destroy(); });
    req.on("end", () => {
      let m = {}; try { m = JSON.parse(body || "{}"); } catch { m = {}; }
      const reply = (o, code) => { res.writeHead(code || 200, { "Content-Type": "application/json" }); res.end(JSON.stringify(o)); };
      const acc = accounts.get(tokens.get(String(m.token || "")) || "");
      if (!acc) return reply({ ok: false, error: "no_account" }, 401);
      const want = String(m.id || "");
      for (const g of groups.values()) {
        if (g.members.indexOf(acc.name) < 0) continue;
        const list = gmsgs.get(g.id) || [];
        const hit = list.find((x) => x.id === want);
        if (hit) { hit.state = String(m.state || "open") === "done" ? "done" : "open"; return reply({ ok: true, message: hit }); }
      }
      return reply({ ok: false, error: "no_message" }, 404);
    });
    return;
  }

  /* NOTES TO YOURSELF, mirrored for the build check and for local work: the same three routes the Worker carries,
     and the same rule - the account in the token is the whole audience, so no request can name another account's
     notes. Kept at the top of the file's routes rather than with the groups, because it is not a group. */
  if (url.pathname === "/self" && req.method !== "POST") {
    const acc = accounts.get(tokens.get(String(url.searchParams.get("token") || "")) || "");
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ ok: !!acc, notes: acc ? (selfNotes.get(acc.name.toLowerCase()) || []) : [] }));
  }

  if (url.pathname === "/self/send" && req.method === "POST") {
    let body = "";
    req.on("data", (d) => { body += d; if (body.length > 200000) req.destroy(); });
    req.on("end", () => {
      let m = {}; try { m = JSON.parse(body || "{}"); } catch { m = {}; }
      const reply = (o, code) => { res.writeHead(code || 200, { "Content-Type": "application/json" }); res.end(JSON.stringify(o)); };
      const acc = accounts.get(tokens.get(String(m.token || "")) || "");
      if (!acc) return reply({ ok: false, error: "no_account" }, 401);
      const text = String(m.text || "").trim().slice(0, 4000);
      if (!text) return reply({ ok: false, error: "empty" }, 400);
      const key = acc.name.toLowerCase();
      const notes = selfNotes.get(key) || [];
      const note = { id: "s" + (++selfSeq), text, at: new Date().toISOString() };
      notes.push(note);
      selfNotes.set(key, notes.slice(-500));
      for (const c of clients.values()) if (c.name === acc.name) send(c.res, "self", { note });
      return reply({ ok: true, note });
    });
    return;
  }

  if (url.pathname === "/self/delete" && req.method === "POST") {
    let body = "";
    req.on("data", (d) => { body += d; if (body.length > 4000) req.destroy(); });
    req.on("end", () => {
      let m = {}; try { m = JSON.parse(body || "{}"); } catch { m = {}; }
      const reply = (o, code) => { res.writeHead(code || 200, { "Content-Type": "application/json" }); res.end(JSON.stringify(o)); };
      const acc = accounts.get(tokens.get(String(m.token || "")) || "");
      if (!acc) return reply({ ok: false, error: "no_account" }, 401);
      const key = acc.name.toLowerCase();
      const notes = selfNotes.get(key) || [];
      const left = notes.filter((n) => n && n.id !== String(m.id || ""));
      if (left.length !== notes.length) selfNotes.set(key, left);
      for (const c of clients.values()) if (c.name === acc.name) send(c.res, "self-gone", { id: String(m.id || "") });
      return reply({ ok: true, removed: notes.length - left.length });
    });
    return;
  }

  if (url.pathname === "/dm" && req.method === "POST") {
    let body = "";
    req.on("data", (d) => { body += d; if (body.length > 4000) req.destroy(); });
    req.on("end", () => {
      let m = {}; try { m = JSON.parse(body || "{}"); } catch { m = {}; }
      const reply = (o, code) => { res.writeHead(code || 200, { "Content-Type": "application/json" }); res.end(JSON.stringify(o)); };
      const acc = accounts.get(tokens.get(String(m.token || "")) || "");
      if (!acc) return reply({ ok: false, error: "no_account" }, 401);
      const other = String(m.name || "").trim().slice(0, 40);
      if (!accounts.get(other) || other === acc.name) return reply({ ok: false, error: "no_account" }, 404);
      for (const g of groups.values()) {
        if (g.members.length === 2 && g.members.indexOf(acc.name) >= 0 && g.members.indexOf(other) >= 0 && g.dm) return reply({ ok: true, group: groupView(g) });
      }
      const g = { id: "g" + (gidN++), title: other, owner: acc.name, members: [acc.name, other], at: new Date().toISOString(), dm: true };
      groups.set(g.id, g);
      gmsgs.set(g.id, []);
      broadcastGroups();
      return reply({ ok: true, group: groupView(g) });
    });
    return;
  }

  if (url.pathname === "/groups") {
    const acc = accounts.get(tokens.get(String(url.searchParams.get("token") || "")) || "");
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ ok: !!acc, groups: acc ? groupsFor(acc.name) : [] }));
  }

  if (url.pathname === "/group/msgs") {
    const acc = accounts.get(tokens.get(String(url.searchParams.get("token") || "")) || "");
    const g = groups.get(String(url.searchParams.get("id") || ""));
    res.writeHead(200, { "Content-Type": "application/json" });
    if (!acc || !g || g.members.indexOf(acc.name) < 0) return res.end(JSON.stringify({ ok: false, groups: [] }));
    return res.end(JSON.stringify({ ok: true, group: groupView(g), messages: (gmsgs.get(g.id) || []).slice(-60) }));
  }

  if (url.pathname.indexOf("/group/") === 0 && req.method === "POST") {
    let body = "";
    req.on("data", (d) => { body += d; if (body.length > 8000) req.destroy(); });
    req.on("end", () => {
      let m = {}; try { m = JSON.parse(body || "{}"); } catch { m = {}; }
      const reply = (o, code) => { res.writeHead(code || 200, { "Content-Type": "application/json" }); res.end(JSON.stringify(o)); };
      const acc = accounts.get(tokens.get(String(m.token || "")) || "");
      if (!acc) return reply({ ok: false, error: "no_account" }, 401);
      const me = acc.name;
      if (url.pathname === "/group/create") {
        const title = String(m.title || "").trim().slice(0, 60);
        if (title.length < 2) return reply({ ok: false, error: "bad_title" }, 400);
        /* THE LINK IS THE GROUP'S IDENTITY, NOT A DECORATION. He said it on 26 December: a group is made by naming it
           and supplying that group's link from WhatsApp or Telegram, and everyone in the linked group is in it. So the
           link is validated here (a WhatsApp invite or a t.me group) and stored on the group. A group whose link the
           bridge cannot read yet is still created, and it carries state "waiting" until the bridge reports the
           members through /group/linked - the alternative, a group that silently becomes a list only inside this app,
           would break the one promise the action makes. */
        const link = String(m.link || "").trim().slice(0, 300);
        const okLink = (() => {
          if (!/^https?:\/\//i.test(link)) return false;
          let u; try { u = new URL(link); } catch (e) { return false; }
          const host = u.hostname.toLowerCase().replace(/^www\./, "");
          if (host === "chat.whatsapp.com") return u.pathname.replace(/\//g, "").length >= 8;
          if (host === "t.me" || host === "telegram.me") return u.pathname.replace(/\//g, "").length >= 3;
          return false;
        })();
        if (!okLink) return reply({ ok: false, error: "bad_link" }, 400);
        const g = { id: "g" + (gidN++), title: title, owner: me, members: [me], link: link, state: "waiting", at: new Date().toISOString() };
        groups.set(g.id, g);
        gmsgs.set(g.id, []);
        broadcastGroups();
        return reply({ ok: true, group: groupView(g) });
      }
      if (url.pathname === "/group/linked") {
        const g0 = groups.get(String(m.id || ""));
        if (!g0) return reply({ ok: false, error: "no_group" }, 404);
        if (g0.owner !== me) return reply({ ok: false, error: "not_owner" }, 403);
        if (!g0.link) return reply({ ok: false, error: "no_link" }, 400);
        const names = Array.isArray(m.members) ? m.members.map((x) => String(x || "").trim()).filter(Boolean).slice(0, 500) : [];
        names.forEach((n) => { if (g0.members.indexOf(n) < 0) g0.members.push(n); });
        g0.state = "linked";
        g0.linkedAt = new Date().toISOString();
        broadcastGroups();
        return reply({ ok: true, group: groupView(g0, me) });
      }
      const g = groups.get(String(m.id || ""));
      if (!g) return reply({ ok: false, error: "no_group" }, 404);
      if (url.pathname === "/group/join" || url.pathname === "/group/add") {
        let who = me;
        if (url.pathname === "/group/add") {
          if (g.members.indexOf(me) < 0) return reply({ ok: false, error: "not_member" }, 403);
          who = String(m.name || "").trim().slice(0, 40);
          if (!accounts.get(who)) return reply({ ok: false, error: "no_account" }, 404);
        }
        if (g.members.indexOf(who) < 0) g.members.push(who);
        broadcastGroups();
        return reply({ ok: true, group: groupView(g) });
      }
      if (url.pathname === "/group/leave") {
        const i = g.members.indexOf(me);
        if (i >= 0) g.members.splice(i, 1);
        broadcastGroups();
        return reply({ ok: true, group: groupView(g) });
      }
      return reply({ ok: false, error: "bad_route" }, 404);
    });
    return;
  }

  if (url.pathname === "/signal" && req.method === "POST") {
    let body = "";
    req.on("data", (d) => { body += d; if (body.length > 200000) req.destroy(); });
    req.on("end", () => {
      let m = {}; try { m = JSON.parse(body || "{}"); } catch {}
      const from = String(m.from || "");
      for (const c of clients.values()) if (c.device === from) c.seen = Date.now();
      /* THE HAND IS SET HERE AND NOT RELAYED, exactly as the Worker does it: a raise or a lower is a change to this
         person's presence, answered with the presence broadcast, so a client that does not know the type has nothing
         to ignore. */
      const kind = m.data && m.data.type;
      if (kind === "raise-hand" || kind === "lower-hand") {
        for (const c of clients.values()) if (c.device === from) c.hand = kind === "raise-hand" ? Date.now() : null;
        broadcastPresence();
        res.writeHead(200, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({ ok: true, hand: kind === "raise-hand" }));
      }
      const to = m.to ? String(m.to) : null;
      for (const c of clients.values()) {
        if (c.device === from) continue;
        if (to && c.device !== to) continue;
        send(c.res, "signal", { from, data: m.data });
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, sent: clients.size - 1 }));
    });
    return;
  }

  if (url.pathname === "/ping" && req.method === "POST") {
    let body = "";
    req.on("data", (d) => { body += d; });
    req.on("end", () => {
      let m = {}; try { m = JSON.parse(body || "{}"); } catch {}
      const device = String(m.device || "");
      for (const c of clients.values()) if (c.device === device) c.seen = Date.now();
      prune();
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, count: clients.size }));
    });
    return;
  }

  /* THE ONE-TIME CODE, SAME RULES AS THE WORKER. Six digits, ten minutes, one live code per account,
     single use, 30 misses an hour, and a code that is not six digits is bad input rather than a guess. */
  if (url.pathname === "/link/code" && req.method === "POST") {
    let body = "";
    req.on("data", (d) => { body += d; if (body.length > 100000) req.destroy(); });
    req.on("end", () => {
      let m = {}; try { m = JSON.parse(body || "{}"); } catch {}
      const reply = (o, code) => { res.writeHead(code || 200, { "Content-Type": "application/json" }); res.end(JSON.stringify(o)); };
      const me = tokens.get(String(m.token || ""));
      if (!me) return reply({ ok: false, error: "no_account" }, 401);
      const key = "acc:" + me.toLowerCase();
      const spent = failsOf(key);
      if (spent.n >= 30) return reply({ ok: false, error: "too_many" }, 429);
      linkFails.set(key, { n: spent.n + 1, at: spent.at || Date.now() });
      const old = linkBy.get(me.toLowerCase());
      if (old) linkCodes.delete(old);
      let code = "";
      for (let i = 0; i < 5; i++) {
        const c = String(Math.floor(100000 + Math.random() * 900000));
        if (!linkCodes.has(c)) { code = c; break; }
      }
      if (!code) return reply({ ok: false, error: "busy" }, 503);
      const exp = Date.now() + 10 * 60 * 1000;
      linkCodes.set(code, { name: me, exp });
      linkBy.set(me.toLowerCase(), code);
      return reply({ ok: true, code, exp });
    });
    return;
  }

  if (url.pathname === "/link/redeem" && req.method === "POST") {
    let body = "";
    req.on("data", (d) => { body += d; if (body.length > 100000) req.destroy(); });
    req.on("end", () => {
      let m = {}; try { m = JSON.parse(body || "{}"); } catch {}
      const reply = (o, code) => { res.writeHead(code || 200, { "Content-Type": "application/json" }); res.end(JSON.stringify(o)); };
      const raw = String(m.code == null ? "" : m.code).replace(/\s/g, "");
      if (!/^[0-9]{6}$/.test(raw)) return reply({ ok: false, error: "bad_code" }, 400);
      const ipKey = "ip:" + (String(req.socket.remoteAddress || "").replace(/^::ffff:/, "") || "unknown");
      const spent = failsOf(ipKey);
      if (spent.n >= 30) return reply({ ok: false, error: "too_many" }, 429);
      const hit = linkCodes.get(raw);
      if (!hit || Number(hit.exp) < Date.now()) {
        linkFails.set(ipKey, { n: spent.n + 1, at: spent.at || Date.now() });
        return reply({ ok: false, error: "bad_code" }, 404);
      }
      const acc = accounts.get(hit.name);
      if (!acc) return reply({ ok: false, error: "no_account" }, 404);
      linkCodes.delete(raw);
      linkBy.delete(String(hit.name).toLowerCase());
      linkFails.delete(ipKey);
      linkFails.delete("acc:" + String(acc.name).toLowerCase());
      return reply({ ok: true, name: acc.name, token: acc.token });
    });
    return;
  }

  /* WHO IS THIS TOKEN, mirrored for the build check the same way every other route is. */
  if (url.pathname === "/whoami" && req.method === "POST") {
    let body = "";
    req.on("data", (d) => { body += d; if (body.length > 100000) req.destroy(); });
    req.on("end", () => {
      let m = {}; try { m = JSON.parse(body || "{}"); } catch {}
      const reply = (o, code) => { res.writeHead(code || 200, { "Content-Type": "application/json" }); res.end(JSON.stringify(o)); };
      const me = tokens.get(String(m.token || ""));
      if (!me) return reply({ ok: false, error: "no_account" }, 401);
      return reply({ ok: true, name: me, role: roleOf(me), office: OFFICE });
    });
    return;
  }

  /* THE STUDENT'S DOOR TO THE OFFICE, mirrored here for the same reason every other route is: the build
     check asks the local server for every route the Worker exposes, so a route that exists only in the
     Worker fails the build. POST only, a token and no text reads the thread, text appends one message,
     capped at 200 and rate-limited to 20 a minute per account - the Worker's numbers, not new ones. */
  if (url.pathname === "/office") {
    if (req.method !== "POST") { res.writeHead(405, { "Content-Type": "application/json" }); res.end(JSON.stringify({ ok: false, error: "post_only" })); return; }
    let body = "";
    req.on("data", (d) => { body += d; if (body.length > 100000) req.destroy(); });
    req.on("end", () => {
      let m = {}; try { m = JSON.parse(body || "{}"); } catch {}
      const reply = (o, code) => { res.writeHead(code || 200, { "Content-Type": "application/json" }); res.end(JSON.stringify(o)); };
      const me = tokens.get(String(m.token || ""));
      if (!me) return reply({ ok: false, error: "no_account" }, 401);
      const key = String(me).toLowerCase();
      const thread = officeThreads.get(key) || [];
      if (typeof m.text === "undefined" || m.text === null) {
        return reply({ ok: true, messages: thread.slice(Number(m.since) || 0), count: thread.length });
      }
      const text = String(m.text || "").trim().slice(0, 2000);
      if (!text) return reply({ ok: false, error: "bad_text" }, 400);
      const hourAgo = Date.now() - 60 * 60 * 1000;
      const recent = thread.filter((x) => x.from === "student" && Number(x.at) > hourAgo).length;
      if (recent >= 20) return reply({ ok: false, error: "slow_down" }, 429);
      const msg = { id: "ofc" + (officeSeq++), at: Date.now(), from: "student", text };
      thread.push(msg);
      while (thread.length > 200) thread.shift();
      officeThreads.set(key, thread);
      return reply({ ok: true, id: msg.id, at: msg.at, count: thread.length });
    });
    return;
  }

  /* the staff's delete, the same route, answers and audit line the Worker carries */
  if (url.pathname === "/account/delete" && req.method === "POST") {
    let body = "";
    req.on("data", (d) => { body += d; if (body.length > 4000) req.destroy(); });
    req.on("end", () => {
      let m = {}; try { m = JSON.parse(body || "{}"); } catch { m = {}; }
      const reply = (o, code) => { res.writeHead(code || 200, { "Content-Type": "application/json" }); res.end(JSON.stringify(o)); };
      const me = tokens.get(String(m.token || ""));
      if (!me) return reply({ ok: false, error: "no_account" }, 401);
      const role = roleOf(me);
      if (role !== "admin" && role !== "teacher") return reply({ ok: false, error: "not_staff" }, 403);
      const target = String(m.name || "").trim();
      const confirm = String(m.confirm || "").trim();
      if (!target || confirm.toLowerCase() !== target.toLowerCase()) return reply({ ok: false, error: "confirm_mismatch" }, 400);
      const acc = accounts.get(target) || accounts.get([...accounts.keys()].find((k) => k.toLowerCase() === target.toLowerCase()) || "");
      if (!acc || acc.deletedAt) return reply({ ok: true, already: true });
      const at = Date.now();
      acc.deletedAt = at; acc.deletedBy = me; acc.dormant = true; acc.dormantAt = acc.dormantAt || at;
      tokens.delete(acc.token);
      for (const [tk, who] of tokens) if (who === acc.name) tokens.delete(tk);
      linkBy.delete(acc.name);
      for (const m2 of history) if (m2 && m2.from === acc.name) { m2.from = TOMBSTONE_NAME; m2.tomb = 1; }
      for (const [gid, box] of gmsgs) {
        let changed = false;
        for (const m2 of box) if (m2 && m2.from === acc.name) { m2.from = TOMBSTONE_NAME; m2.tomb = 1; changed = true; }
        if (changed) gmsgs.set(gid, box);
      }
      for (const g of groups.values()) if ((g.members || []).indexOf(acc.name) >= 0) g.members = g.members.filter((x) => x !== acc.name);
      officeThreads.delete(String(acc.name).toLowerCase());
      for (const [id, c] of clients) if (c.name === acc.name) { try { c.res.end(); } catch {} clients.delete(id); }
      auditAcct.push({ at: new Date(at).toISOString(), who: me, name: acc.name, action: "delete" });
      while (auditAcct.length > 500) auditAcct.shift();
      return reply({ ok: true, deleted: true, at });
    });
    return;
  }

  /* THE ACCOUNT'S OWN DOOR OUT, mirrored for the build check and for local work: the target comes from the token,
     never from the body, so this route can only ever delete the caller, and the confirmation is the caller's own name
     typed back. The notes go with the account for the same reason they do in the Worker. */
  if (url.pathname === "/account/self-delete" && req.method === "POST") {
    let body = "";
    req.on("data", (d) => { body += d; if (body.length > 4000) req.destroy(); });
    req.on("end", () => {
      let m = {}; try { m = JSON.parse(body || "{}"); } catch { m = {}; }
      const reply = (o, code) => { res.writeHead(code || 200, { "Content-Type": "application/json" }); res.end(JSON.stringify(o)); };
      const me = tokens.get(String(m.token || ""));
      if (!me) return reply({ ok: false, error: "no_account" }, 401);
      const confirm = String(m.confirm || "").trim();
      if (confirm.toLowerCase() !== String(me).trim().toLowerCase()) return reply({ ok: false, error: "confirm_mismatch" }, 400);
      const acc = accounts.get(me);
      if (!acc || acc.deletedAt) return reply({ ok: true, already: true });
      const at = Date.now();
      acc.deletedAt = at; acc.deletedBy = me; acc.dormant = true; acc.dormantAt = acc.dormantAt || at;
      tokens.delete(acc.token);
      for (const [tk, who] of tokens) if (who === acc.name) tokens.delete(tk);
      linkBy.delete(acc.name);
      for (const m2 of history) if (m2 && m2.from === acc.name) { m2.from = TOMBSTONE_NAME; m2.tomb = 1; }
      for (const [gid, box] of gmsgs) {
        let changed = false;
        for (const m2 of box) if (m2 && m2.from === acc.name) { m2.from = TOMBSTONE_NAME; m2.tomb = 1; changed = true; }
        if (changed) gmsgs.set(gid, box);
      }
      for (const g of groups.values()) if ((g.members || []).indexOf(acc.name) >= 0) g.members = g.members.filter((x) => x !== acc.name);
      officeThreads.delete(String(acc.name).toLowerCase());
      selfNotes.delete(String(acc.name).toLowerCase());
      for (const [id, c] of clients) if (c.name === acc.name) { try { c.res.end(); } catch {} clients.delete(id); }
      auditAcct.push({ at: new Date(at).toISOString(), who: me, name: acc.name, action: "self-delete" });
      while (auditAcct.length > 500) auditAcct.shift();
      return reply({ ok: true, deleted: true, at });
    });
    return;
  }

  /* THE SOCKET ROUTE, mirrored for the build check and for local work. The Worker checks the account BEFORE it looks
     at the upgrade header, so a tokenless call answers 401 like its neighbours; this process has no sockets and no
     accounts it can trust, so it gives the same refusal for the same reason. A route exempt from the probe would be a
     route nobody checks - main's words, 2026-12-27. */
  if (url.pathname === "/ws") {
    const acc = tokens.get(String(url.searchParams.get("token") || ""));
    res.writeHead(acc ? 426 : 401, { "Content-Type": "application/json" });
    return res.end(JSON.stringify(acc ? { ok: false, error: "websocket_required" } : { ok: false, error: "no_account" }));
  }

  /* THE RELAY ROUTE, mirrored for the build check and for local work. The Worker mints credentials from a key in its
     environment; this process has no such key, so it answers the unconfigured shape honestly instead of pretending. */
  if (url.pathname === "/turn/ice") {
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ ok: false, error: "turn_not_configured" }));
  }

  /* THE RELAY, mirrored for the build check and for local work: a frame with no account is refused here exactly as
     the Worker refuses it, which is the only answer this process can give without the room's live clients. */
  if (url.pathname === "/relay" && req.method === "POST") {
    let body = "";
    req.on("data", (d) => { body += d; if (body.length > 200000) req.destroy(); });
    req.on("end", () => {
      let m = {}; try { m = JSON.parse(body || "{}"); } catch { m = {}; }
      const acc = tokens.get(String(m.token || ""));
      res.writeHead(acc ? 200 : 401, { "Content-Type": "application/json" });
      return res.end(JSON.stringify(acc ? { ok: true, sent: 0, speakers: 0 } : { ok: false, error: "no_account" }));
    });
    return;
  }

  if (url.pathname === "/account" && req.method === "POST") {
    let body = "";
    req.on("data", (d) => { body += d; if (body.length > 100000) req.destroy(); });
    req.on("end", () => {
      let m = {}; try { m = JSON.parse(body || "{}"); } catch {}
      const name = String(m.name || "").trim().slice(0, 40);
      const pin = String(m.pin || "").trim();
      const reply = (o, code) => { res.writeHead(code || 200, { "Content-Type": "application/json" }); res.end(JSON.stringify(o)); };
      if (name.length < 2 || !/^[0-9]{4,8}$/.test(pin)) return reply({ ok: false, error: "bad_input" }, 400);
      const existing = accounts.get(name);
      if (m.mode === "create") {
        if (existing) return reply({ ok: false, error: "taken" });
        const salt = crypto.randomBytes(8).toString("hex");
        const token = crypto.randomBytes(16).toString("hex");
        const acc = { name, salt, hash: hashPin(pin, salt), token, progress: {}, view: {} };
        accounts.set(name, acc); tokens.set(token, name);
        return reply({ ok: true, created: true, token, name, role: roleOf(name), office: OFFICE, progress: {}, view: {}, pic: null, picAt: 0 });
      }
      if (!existing) return reply({ ok: false, error: "no_account" });
      /* a deleted account answers exactly like one that never existed */
      if (existing.deletedAt) return reply({ ok: false, error: "no_account" });
      if (existing.hash !== hashPin(pin, existing.salt)) return reply({ ok: false, error: "wrong_pin" });
      tokens.set(existing.token, name);
      return reply({ ok: true, token: existing.token, name, role: roleOf(name), office: OFFICE,
                     progress: existing.progress || {},
                     view: existing.view || {},
                     pic: (existing.pic && existing.pic.data) || null,
                     picAt: (existing.pic && existing.pic.at) || 0 });
    });
    return;
  }

  if (url.pathname === "/progress") {
    if (req.method === "POST") {
      let body = "";
      req.on("data", (d) => { body += d; if (body.length > 400000) req.destroy(); });
      req.on("end", () => {
        let m = {}; try { m = JSON.parse(body || "{}"); } catch {}
        const acc = accounts.get(tokens.get(String(m.token || "")) || "");
        res.writeHead(200, { "Content-Type": "application/json" });
        if (!acc) return res.end(JSON.stringify({ ok: false }));
        acc.progress = mergeProgress(acc.progress, m.progress);
        if (m.view && typeof m.view === "object") acc.view = mergeView(acc.view, m.view);
        res.end(JSON.stringify({ ok: true }));
      });
      return;
    }
    const acc = accounts.get(tokens.get(String(url.searchParams.get("token") || "")) || "");
    console.log(new Date().toISOString(), "progress answer ok=" + !!acc + " tokens=" + tokens.size + " accounts=" + accounts.size);
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ ok: !!acc, name: acc ? acc.name : null,
                                    role: acc ? roleOf(acc.name) : null, office: OFFICE,
                                    progress: acc ? acc.progress : null,
                                    view: acc ? (acc.view || {}) : null,
                                    pic: acc && acc.pic ? acc.pic.data : null,
                                    picAt: acc && acc.pic ? acc.pic.at : 0 }));
  }

  /* his picture belongs to the account: one small square, replaced only when it is newer */
  /* FILES IN THE CHAT, the same two routes the deployed room carries (/upload and /attach in deploy/src/room.js).
     This mirror is what the route check spawns, so it has to answer them or the check reports a route with no answer -
     and the check is the thing that refuses a deploy. The bytes live in a Map here; the deployed room keeps them in its
     own Durable Object storage. Same limits, same membership test. */
  if (url.pathname === "/upload" && req.method === "POST") {
    let body = "";
    req.on("data", (d) => { body += d; if (body.length > 40 * 1024 * 1024) req.destroy(); });
    req.on("end", () => {
      let m = {}; try { m = JSON.parse(body || "{}"); } catch {}
      const reply = (o, code) => { res.writeHead(code || 200, { "Content-Type": "application/json" }); res.end(JSON.stringify(o)); };
      const accName = tokens.get(String(m.token || ""));
      if (!accName) return reply({ ok: false, error: "no_account" }, 401);
      /* 25 MiB and video, the same number the page and the deployed room carry: a screen recording from a
         computer is what this route now has to take. The body guard above is 40 MiB because base64 is a third
         larger than the bytes it carries. */
      const MAX = 25 * 1024 * 1024;
      const TYPES = ["image/jpeg", "image/png", "image/webp", "audio/webm", "audio/mp4", "audio/mpeg", "audio/ogg",
                     "video/mp4", "video/webm",
                     "application/pdf", "text/plain"];
      const type = String(m.type || "").toLowerCase();
      if (TYPES.indexOf(type) < 0) return reply({ ok: false, error: "bad_type", allowed: TYPES, max: MAX }, 415);
      const data = String(m.data || "").replace(/^data:[^,]*,/, "");
      if (!data) return reply({ ok: false, error: "empty", max: MAX }, 400);
      const size = Math.floor(data.length * 3 / 4);
      if (size > MAX) return reply({ ok: false, error: "too_big", max: MAX, size }, 413);
      const gid = String(m.group || "");
      if (gid) {
        const g = groups.get(gid);
        if (!g) return reply({ ok: false, error: "no_group" }, 404);
        if (g.members.indexOf(accName) < 0) return reply({ ok: false, error: "not_member" }, 403);
      }
      const id = "f" + crypto.randomBytes(10).toString("hex");
      attachments.set(id, { id, from: accName, group: gid || null, type, size, data,
                            name: String(m.name || "").slice(0, 120), at: Date.now() });
      return reply({ ok: true, id, size, type, max: MAX });
    });
    return;
  }

  if (url.pathname === "/attach" && req.method === "GET") {
    const id = String(url.searchParams.get("id") || "").replace(/[^a-zA-Z0-9]/g, "").slice(0, 32);
    const accName = tokens.get(String(url.searchParams.get("token") || ""));
    if (!accName) { res.writeHead(401, { "Content-Type": "application/json" }); return res.end(JSON.stringify({ ok: false, error: "no_account" })); }
    const meta = attachments.get(id);
    if (!meta) { res.writeHead(404); return res.end("not found"); }
    if (meta.group) {
      const g = groups.get(meta.group);
      if (!g || g.members.indexOf(accName) < 0) { res.writeHead(403); return res.end("forbidden"); }
    }
    const bytes = Buffer.from(meta.data, "base64");
    res.writeHead(200, { "Content-Type": meta.type, "Content-Length": bytes.length, "Cache-Control": "private, no-store" });
    return res.end(bytes);
  }

  if (url.pathname === "/pic" && req.method === "POST") {
    let body = "";
    req.on("data", (d) => { body += d; if (body.length > 300000) req.destroy(); });
    req.on("end", () => {
      let m = {}; try { m = JSON.parse(body || "{}"); } catch {}
      const reply = (o, code) => { res.writeHead(code || 200, { "Content-Type": "application/json" }); res.end(JSON.stringify(o)); };
      const acc = accounts.get(tokens.get(String(m.token || "")) || "");
      if (!acc) return reply({ ok: false }, 403);
      const pic = m.pic && typeof m.pic === "object" ? m.pic : null;
      const data = pic ? String(pic.data || "") : "";
      const at = pic ? Number(pic.at) || 0 : 0;
      if (!/^data:image\/(png|jpeg|webp|svg\+xml);/.test(data) || data.length > 200000)
        return reply({ ok: false, error: "bad_pic" }, 400);
      if (acc.pic && Number(acc.pic.at) > at) return reply({ ok: true, kept: true });
      acc.pic = { data, at };
      for (const c of clients.values()) if (c.name === acc.name) c.pic = data;
      broadcastPresence();
      return reply({ ok: true });
    });
    return;
  }

  if (url.pathname === "/name") {
    if (req.method === "POST") {
      let body = "";
      req.on("data", (d) => { body += d; });
      req.on("end", () => {
        let msg = {}; try { msg = JSON.parse(body || "{}"); } catch {}
        const device = String(msg.device || "").slice(0, 40);
        const name = String(msg.name || "").trim().slice(0, 40);
        if (!device || !name) { res.writeHead(400); return res.end(JSON.stringify({ ok: false })); }
        names.set(device, name);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: true, name }));
      });
      return;
    }
    const device = String(url.searchParams.get("device") || "").slice(0, 40);
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ name: names.get(device) || null }));
  }

  if (url.pathname === "/run" && req.method === "POST") {
    let body = "";
    req.on("data", (d) => { body += d; if (body.length > 200000) req.destroy(); });
    req.on("end", () => {
      let m = {}; try { m = JSON.parse(body || "{}"); } catch {}
      const RUN = {
        javascript: ["node", ["-e"]], python: ["python3", ["-c"]], bash: ["bash", ["-c"]],
        php: ["php", ["-r"]], ruby: ["ruby", ["-e"]], r: ["Rscript", ["-e"]],
        sql: ["sqlite3", [":memory:"]]
      };
      const spec = RUN[m.lang];
      const reply = (o) => { res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify(o)); };
      if (!spec) return reply({ available: false });
      const code = String(m.code || "");
      if (m.lang === "sql") {
        // a tiny students table so a SELECT has something to read
        execFile("sqlite3", [":memory:", "CREATE TABLE students(name TEXT, mark INT); INSERT INTO students VALUES('منة',88),('يوسف',72),('سلمى',45); " + code],
          { timeout: 5000 }, (e, out, err) => reply({ available: true, out: out || "", err: err || (e ? String(e.message) : ""), code: e ? 1 : 0 }));
        return;
      }
      execFile(spec[0], spec[1].concat([code]), { timeout: 5000 }, (e, out, err) => {
        if (e && e.code === "ENOENT") return reply({ available: false });
        reply({ available: true, out: out || "", err: err || "", code: e && e.code ? e.code : (e ? 1 : 0) });
      });
    });
    return;
  }

  /* START OR END A CLASS. Staff only: a student closing the room for everyone is the same defect as a student
     posting as someone else, one step further out. */
  if ((url.pathname === "/session/start" || url.pathname === "/session/end") && req.method === "POST") {
    let body = "";
    req.on("data", (d) => { body += d; if (body.length > 4000) req.destroy(); });
    req.on("end", () => {
      let msg = {};
      try { msg = JSON.parse(body || "{}"); } catch { msg = {}; }
      const who = msg.token ? tokens.get(String(msg.token)) : null;
      if (!who) { res.writeHead(401); return res.end(JSON.stringify({ ok: false, error: "no_account" })); }
      if (!isStaff(who)) {
        res.writeHead(403);
        return res.end(JSON.stringify({ ok: false, error: "not_staff", sayKey: "not_staff",
          say: "Only the teacher can start or end a class." }));
      }
      session.open = url.pathname === "/session/start";
      session.at = new Date().toISOString();
      session.by = who;
      broadcast("session", { ...session });
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, session }));
    });
    return;
  }

  if (url.pathname === "/state") {
    const who = url.searchParams.get("token") ? tokens.get(String(url.searchParams.get("token"))) : null;
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ count: clients.size, people: presence(), history, session,
      staff: !!(who && isStaff(who)) }, null, 1));
  }

  res.writeHead(404); res.end("not found");
});

server.listen(PORT, () => console.log("room server on " + PORT));
