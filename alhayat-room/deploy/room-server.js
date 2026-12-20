/* Al-Hayat room server: real presence and a shared chat, no dependencies.
   GET  /events?name=&device=  → server-sent events: presence + chat + history
   POST /send  {name, text}    → a message from one client, delivered to every client
   GET  /state                 → what the server currently holds (for checks)          */
const http = require("http");
const { execFile } = require("child_process");
const crypto = require("crypto");
const PORT = process.env.PORT || 8100;

const clients = new Map();          // id -> {id, name, device, res, since, seen}
const ALIVE_MS = 40000;
const history = [];                 // last messages, replayed to anyone who joins
const names = new Map();            // device -> the name that student chose on first open
const accounts = new Map();         // name -> {name, salt, hash, token, progress}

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
const OFFICE = String(process.env.AH_MAKTAB || "") === "1";         // name -> {name, salt, hash, token, progress}
const tokens = new Map();           // token -> name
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
    out.push({ id: c.device || c.id, name: c.name, since: c.since, pic: c.pic || null });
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

const server = http.createServer((req, res) => {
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
    const client = { id, name, device, res, since: new Date().toISOString(), seen: Date.now(), pic: myPic };
    clients.set(id, client);
    send(res, "hello", { you: device || id, people: presence(), history });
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
      const entry = { id: "m" + nextId++, from, text, at: new Date().toISOString(), clientId,
                      pic: accS && accS.pic ? accS.pic.data : null };
      history.push(entry);
      if (history.length > MAX_HISTORY) history.shift();
      broadcast("message", entry);
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, id: entry.id, delivered: clients.size }));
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
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ ok: !!acc, name: acc ? acc.name : null,
                                    role: acc ? roleOf(acc.name) : null, office: OFFICE,
                                    progress: acc ? acc.progress : null,
                                    view: acc ? (acc.view || {}) : null,
                                    pic: acc && acc.pic ? acc.pic.data : null,
                                    picAt: acc && acc.pic ? acc.pic.at : 0 }));
  }

  /* his picture belongs to the account: one small square, replaced only when it is newer */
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

  if (url.pathname === "/state") {
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ count: clients.size, people: presence(), history }, null, 1));
  }

  res.writeHead(404); res.end("not found");
});

server.listen(PORT, () => console.log("room server on " + PORT));
