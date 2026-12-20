/* One Durable Object per room: who is present, and the last messages.
   Clients hold an SSE stream open on /events and post to /send. */
import { ROOM_HANDLERS, routeOf } from "./routes.js";

const MAX_HISTORY = 60;
const ALIVE_MS = 40000;

/* a device that worked offline must not wipe what another device did */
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

export class Room {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.clients = new Map();   // id -> {id, name, write}
    this.nextId = 1;
    this.history = null;
  }

  async ensure() {
    if (this.history === null) this.history = (await this.ctx.storage.get("history")) || [];
  }

  prune() {
    const now = Date.now();
    let changed = false;
    for (const [id, c] of this.clients) if (now - (c.seen || 0) > ALIVE_MS) { this.clients.delete(id); changed = true; }
    if (changed) this.broadcastPresence();
  }

  presence() {
    const seenDev = new Set();
    const out = [];
    for (const c of this.clients.values()) {
      const key = c.device || c.id;
      if (seenDev.has(key)) continue;
      seenDev.add(key);
      out.push({ id: c.device || c.id, name: c.name, pic: c.pic || null });
    }
    return out;
  }

  send(c, event, data) {
    try { c.write("event: " + event + "\ndata: " + JSON.stringify(data) + "\n\n"); } catch {}
  }

  broadcast(event, data) {
    for (const c of this.clients.values()) this.send(c, event, data);
  }

  broadcastPresence() {
    this.broadcast("presence", { people: this.presence(), count: this.clients.size });
  }

  cors(headers = {}) {
    return { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type",
             "Access-Control-Allow-Methods": "GET,POST,OPTIONS", ...headers };
  }

  async fetch(request) {
    await this.ensure();
    this.prune();
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: this.cors() });
    /* dispatch is keyed on the one route list, never on a hand-written chain */
    const route = routeOf(url.pathname);
    const handler = route ? ROOM_HANDLERS[route] : null;
    if (handler) return this[handler](request, url);
    return new Response("not found", { status: 404, headers: this.cors() });
  }

  async events(request, url) {
    let name = (url.searchParams.get("name") || "طالب").slice(0, 40);
    const device = (url.searchParams.get("device") || "").slice(0, 40);
    const tok = String(url.searchParams.get("token") || "");
    if (tok) { const accName = await this.ctx.storage.get("tok:" + tok); if (accName) name = accName; }
    const acc0 = await this.ctx.storage.get("acc:" + String(name).toLowerCase());
    const myPic = acc0 && acc0.pic ? acc0.pic.data : null;
    const self = this;
    const id = String(this.nextId++);
    const enc = new TextEncoder();
    const stream = new ReadableStream({
      start(controller) {
        /* one row per device: a reconnect replaces the old row instead of adding a second */
        for (const [oldId, c] of self.clients) if (device && c.device === device) { self.clients.delete(oldId); }
        const client = { id, name, device, seen: Date.now(), pic: myPic,
                         write: (s) => controller.enqueue(enc.encode(s)) };
        self.clients.set(id, client);
        client.write("retry: 2000\n\n");
        self.send(client, "hello", { you: device || id, people: self.presence(), history: self.history });
        self.broadcastPresence();
      },
      cancel() {
        self.clients.delete(id);
        self.broadcastPresence();
      }
    });
    return new Response(stream, {
      headers: this.cors({ "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform" })
    });
  }

  /* the student's name lives on the server, keyed by their device */
  async name(request, url) {
    const json = { "content-type": "application/json" };
    if (request.method === "POST") {
      let body = {};
      try { body = await request.json(); } catch {}
      const device = String(body.device || "").slice(0, 40);
      const name = String(body.name || "").trim().slice(0, 40);
      if (!device || !name) return new Response(JSON.stringify({ ok: false }), { status: 400, headers: this.cors(json) });
      await this.ctx.storage.put("name:" + device, name);
      const me = [...this.clients.values()].find((c) => c.device === device);
      if (me) { me.name = name; this.broadcastPresence(); }
      return new Response(JSON.stringify({ ok: true, name }), { headers: this.cors(json) });
    }
    const device = String(url.searchParams.get("device") || "").slice(0, 40);
    const name = (await this.ctx.storage.get("name:" + device)) || null;
    return new Response(JSON.stringify({ name }), { headers: this.cors(json) });
  }

  /* WHO MAY ANSWER ENQUIRIES, decided here and only here. What the role unlocks is an inbox of people
     talking to the centre on WhatsApp, Messenger and Instagram, so a role kept on the device would be a
     role a student could set. AH_STAFF is "name=role" pairs in the Worker's own environment -
     "منة=teacher,أ. محمد=admin" - and everyone not named there is a student, which is what every account
     has been until now, so nothing changes for a single student.
     AH_MAKTAB says whether this Worker actually serves the inbox's routes and assets. Until it does, the
     room must not draw a frame pointing at nothing: the chat stays, and the office does not appear. */
  roleOf(name) {
    const raw = String((this.env && this.env.AH_STAFF) || "");
    const want = String(name || "").trim();
    for (const pair of raw.split(",")) {
      const i = pair.lastIndexOf("=");
      if (i < 0) continue;
      const n = pair.slice(0, i).trim();
      const r = pair.slice(i + 1).trim().toLowerCase();
      if (n && n === want && (r === "admin" || r === "teacher")) return r;
    }
    return "student";
  }

  officeServed() {
    return String((this.env && this.env.AH_MAKTAB) || "") === "1";
  }

  /* accounts: a name and a PIN, hashed, and the progress that belongs to them */
  async hash(salt, pin) {
    const data = new TextEncoder().encode(salt + "|" + pin);
    const buf = await crypto.subtle.digest("SHA-256", data);
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  async account(request) {
    const json = { "content-type": "application/json" };
    let body = {};
    try { body = await request.json(); } catch {}
    const name = String(body.name || "").trim().slice(0, 40);
    const pin = String(body.pin || "").trim();
    if (name.length < 2 || !/^[0-9]{4,8}$/.test(pin))
      return new Response(JSON.stringify({ ok: false, error: "bad_input" }), { status: 400, headers: this.cors(json) });
    const key = "acc:" + name.toLowerCase();
    const existing = await this.ctx.storage.get(key);
    if (body.mode === "create") {
      if (existing) return new Response(JSON.stringify({ ok: false, error: "taken" }), { headers: this.cors(json) });
      const salt = crypto.randomUUID().slice(0, 16);
      const token = crypto.randomUUID();
      const acc = { name, salt, hash: await this.hash(salt, pin), token, progress: {}, view: {} };
      await this.ctx.storage.put(key, acc);
      await this.ctx.storage.put("tok:" + token, name);
      return new Response(JSON.stringify({ ok: true, created: true, token, name, role: this.roleOf(name), office: this.officeServed(), progress: {}, view: {}, pic: null, picAt: 0 }), { headers: this.cors(json) });
    }
    if (!existing) return new Response(JSON.stringify({ ok: false, error: "no_account" }), { headers: this.cors(json) });
    if (existing.hash !== (await this.hash(existing.salt, pin)))
      return new Response(JSON.stringify({ ok: false, error: "wrong_pin" }), { headers: this.cors(json) });
    return new Response(JSON.stringify({ ok: true, token: existing.token, name: existing.name,
      role: this.roleOf(existing.name), office: this.officeServed(),
      progress: existing.progress || {}, view: existing.view || {},
      pic: (existing.pic && existing.pic.data) || null, picAt: (existing.pic && existing.pic.at) || 0 }),
      { headers: this.cors(json) });
  }

  /* his picture belongs to the account: one small square, replaced only when it is newer */
  async pic(request) {
    const json = { "content-type": "application/json" };
    let body = {};
    try { body = await request.json(); } catch {}
    const name = await this.ctx.storage.get("tok:" + String(body.token || ""));
    if (!name) return new Response(JSON.stringify({ ok: false }), { status: 403, headers: this.cors(json) });
    const key = "acc:" + String(name).toLowerCase();
    const acc = (await this.ctx.storage.get(key)) || {};
    const p = body.pic && typeof body.pic === "object" ? body.pic : {};
    const data = String(p.data || "");
    const at = Number(p.at) || 0;
    if (!/^data:image\/(png|jpeg|webp|svg\+xml);/.test(data) || data.length > 200000)
      return new Response(JSON.stringify({ ok: false, error: "bad_pic" }), { status: 400, headers: this.cors(json) });
    if (acc.pic && Number(acc.pic.at) > at)
      return new Response(JSON.stringify({ ok: true, kept: true }), { headers: this.cors(json) });
    acc.pic = { data, at };
    await this.ctx.storage.put(key, acc);
    for (const c of this.clients.values()) if (c.name === acc.name) c.pic = data;
    this.broadcastPresence();
    return new Response(JSON.stringify({ ok: true }), { headers: this.cors(json) });
  }

  async progress(request) {
    const json = { "content-type": "application/json" };
    if (request.method === "POST") {
      let body = {};
      try { body = await request.json(); } catch {}
      const name = await this.ctx.storage.get("tok:" + String(body.token || ""));
      if (!name) return new Response(JSON.stringify({ ok: false }), { headers: this.cors(json) });
      const key = "acc:" + String(name).toLowerCase();
      const acc = (await this.ctx.storage.get(key)) || {};
      acc.progress = mergeProgress(acc.progress, body.progress);
      if (body.view && typeof body.view === "object") acc.view = mergeView(acc.view, body.view);
      await this.ctx.storage.put(key, acc);
      return new Response(JSON.stringify({ ok: true }), { headers: this.cors(json) });
    }
    const url = new URL(request.url);
    const name = await this.ctx.storage.get("tok:" + String(url.searchParams.get("token") || ""));
    const acc = name ? await this.ctx.storage.get("acc:" + String(name).toLowerCase()) : null;
    return new Response(JSON.stringify({ ok: !!acc, name: acc ? acc.name : null,
      role: acc ? this.roleOf(acc.name) : null, office: this.officeServed(),
      progress: acc ? acc.progress : null, view: acc ? (acc.view || {}) : null,
      pic: acc && acc.pic ? acc.pic.data : null, picAt: acc && acc.pic ? acc.pic.at : 0 }),
      { headers: this.cors(json) });
  }

  /* WebRTC signalling: relay only, the media never touches the server */
  async signal(request) {
    let body = {};
    try { body = await request.json(); } catch {}
    const from = String(body.from || "");
    const to = body.to ? String(body.to) : null;
    for (const c of this.clients.values()) if (c.device === from) c.seen = Date.now();
    let sent = 0;
    for (const c of this.clients.values()) {
      if (c.device === from) continue;
      if (to && c.device !== to) continue;
      this.send(c, "signal", { from, data: body.data });
      sent++;
    }
    return new Response(JSON.stringify({ ok: true, sent }),
      { headers: this.cors({ "content-type": "application/json" }) });
  }

  async ping(request) {
    let body = {};
    try { body = await request.json(); } catch {}
    const device = String(body.device || "");
    for (const c of this.clients.values()) if (c.device === device) c.seen = Date.now();
    this.prune();
    return new Response(JSON.stringify({ ok: true, count: this.clients.size }),
      { headers: this.cors({ "content-type": "application/json" }) });
  }

  /* a Worker cannot compile or interpret most languages; it answers honestly */
  async run(request) {
    return new Response(JSON.stringify({ available: false }),
      { headers: this.cors({ "content-type": "application/json" }) });
  }

  async post(request) {
    let body = {};
    try { body = await request.json(); } catch {}
    const text = String(body.text || "").trim().slice(0, 500);
    let from = String(body.name || "?").slice(0, 40);
    if (body.token) { const accName = await this.ctx.storage.get("tok:" + String(body.token)); if (accName) from = accName; }
    if (!text) return new Response(JSON.stringify({ ok: false, error: "empty" }),
      { status: 400, headers: this.cors({ "content-type": "application/json" }) });
    const accS = await this.ctx.storage.get("acc:" + String(from).toLowerCase());
    const entry = { id: "m" + this.nextId++, from, text, at: new Date().toISOString(), clientId: String(body.device || ""),
                    pic: accS && accS.pic ? accS.pic.data : null };
    this.history.push(entry);
    if (this.history.length > MAX_HISTORY) this.history.shift();
    await this.ctx.storage.put("history", this.history);
    this.broadcast("message", entry);
    return new Response(JSON.stringify({ ok: true, id: entry.id, delivered: this.clients.size }),
      { headers: this.cors({ "content-type": "application/json" }) });
  }
}
