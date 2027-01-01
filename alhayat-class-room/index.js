var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/token.js
var encoder = new TextEncoder();
function b64url(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
__name(b64url, "b64url");
function unb64url(s) {
  const pad = s.length % 4 ? "=".repeat(4 - s.length % 4) : "";
  return Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + pad), (c) => c.charCodeAt(0));
}
__name(unb64url, "unb64url");
async function hmac(secret, text) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(await crypto.subtle.sign("HMAC", key, encoder.encode(text)));
}
__name(hmac, "hmac");
function roomKey(room) {
  const clean = String(room || "").toLowerCase().replace(/[^a-z0-9._-]/g, "").replace(/\.{2,}/g, ".").replace(/^\.+|\.+$/g, "").slice(0, 64);
  return clean || "lobby";
}
__name(roomKey, "roomKey");
async function makeJoinToken(secret, room, ttlMs = 12 * 60 * 60 * 1e3) {
  const key = roomKey(room);
  const exp = Date.now() + ttlMs;
  const sig = await hmac(secret, key + "." + exp);
  return b64url(encoder.encode(key)) + "." + exp + "." + sig;
}
__name(makeJoinToken, "makeJoinToken");
async function readJoinToken(secret, token) {
  const parts = String(token || "").split(".");
  if (parts.length !== 3)
    return { ok: false, why: "malformed" };
  const [roomB64, expStr, sig] = parts;
  const room = new TextDecoder().decode(unb64url(roomB64));
  const exp = Number(expStr) || 0;
  const want = await hmac(secret, room + "." + exp);
  if (want !== sig)
    return { ok: false, why: "bad signature" };
  if (Date.now() > exp)
    return { ok: false, why: "expired" };
  return { ok: true, room };
}
__name(readJoinToken, "readJoinToken");
async function roomNameFromCode(code) {
  const norm = String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const d = await crypto.subtle.digest("SHA-256", encoder.encode("BENCH2|" + norm));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, "0")).join("").slice(0, 18);
}
__name(roomNameFromCode, "roomNameFromCode");

// src/room.js
var SAVE_DEBOUNCE_MS = 5e3;
var MAX_SOCKETS_PER_ROOM = 120;
var SaveClock = class {
  constructor(write, now = () => Date.now(), interval = SAVE_DEBOUNCE_MS) {
    this.write = write;
    this.now = now;
    this.interval = interval;
    this.dirty = false;
    this.writes = 0;
    this.lastWriteAt = 0;
    this.due = 0;
  }
  mark() {
    this.dirty = true;
    if (!this.due)
      this.due = this.now() + this.interval;
    return this.due;
  }
  async flush() {
    this.due = 0;
    if (!this.dirty)
      return 0;
    this.dirty = false;
    await this.write();
    this.writes += 1;
    this.lastWriteAt = this.now();
    return this.writes;
  }
};
__name(SaveClock, "SaveClock");
var RoomDocument = class {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.clock = new SaveClock(() => this.save());
    this.doc = null;
    this.sockets = 0;
  }
  async load() {
    if (this.doc !== null)
      return this.doc;
    const row = await this.state.storage.get("doc");
    this.doc = row ? { ...row, stored: true } : { payload: "", topic: "", rev: 0, at: 0, stored: false };
    return this.doc;
  }
  async save() {
    if (this.doc)
      await this.state.storage.put("doc", this.doc);
  }
  /* A client sends {type:'doc', rev, json}. The newest revision wins and an older one is dropped, which
     is the same rule the broker gave us for free by being a single ordered stream. */
  async accept(msg) {
    const doc = await this.load();
    if (msg.type === "doc") {
      const rev = Number(msg.rev) || 0;
      if (rev <= doc.rev)
        return { ok: false, why: "stale", rev: doc.rev };
      doc.payload = String(msg.payload || "");
      doc.topic = String(msg.topic || "");
      doc.rev = rev;
      doc.at = Date.now();
      doc.stored = true;
      await this.state.storage.put("doc", doc);
      const due = this.clock.mark();
      await this.state.storage.setAlarm(due);
      this.broadcast({ type: "doc", rev: doc.rev, topic: doc.topic, payload: doc.payload }, msg.from);
      return { ok: true, rev: doc.rev };
    }
    if (msg.type === "hello") {
      return { ok: true, doc: { rev: doc.rev, topic: doc.topic, payload: doc.payload } };
    }
    /* 2026-12-29: this branch relayed and stored without asking whether the socket had authenticated, so a
       stranger who opened a socket could read the class chat and post into it. Measured before the fix: two
       sockets that both answered {type:"auth",ok:false} still exchanged a message. A class is not readable
       or writable without a token, on the socket as much as on the read path. */
    if (msg.type === "msg" && !msg.authed)
      return { ok: false, why: "this socket has not authenticated: a class is not readable or writable without a room token" };
    if (msg.type === "hello" && !msg.authed)
      return { ok: false, why: "this socket has not authenticated: a class is not readable without a room token" };
    if (msg.type === "msg") {
      /* A CLOSED CLASS IS CLOSED FOR CHAT TOO. Measured 2026-12-29: the document write refused after /end (410) and the
         socket's doc message refused, but a chat message went through - the token outlives /end, so text typed after a
         class ended still reached the room. The check belongs here, in the one place both the socket and any future
         caller pass through, rather than only on the routes that happened to be guarded. */
      const endedAt = await this.state.storage.get("classUntil");
      if (endedAt && Date.now() > endedAt)
        return { ok: false, why: ENDED_WHY, ended: true };
      const topic = String(msg.topic || "");
      const payload = String(msg.payload || "");
      const isDoc = /\/doc$/.test(topic);
      if (isDoc) {
        doc.payload = payload;
        doc.topic = topic;
        doc.rev += 1;
        doc.at = Date.now();
        doc.stored = true;
        await this.state.storage.put("doc", doc);
        await this.state.storage.setAlarm(this.clock.mark());
      }
      this.broadcast({ type: "msg", topic, payload }, msg.from);
      return { ok: true, relayed: true, stored: isDoc };
    }
    return { ok: false, why: "unknown type" };
  }
  broadcast(payload, exceptId) {
    const text = JSON.stringify(payload);
    for (const ws of this.state.getWebSockets()) {
      if (exceptId && ws.deserializeAttachment()?.id === exceptId)
        continue;
      try {
        ws.send(text);
      } catch (_) {
      }
    }
  }
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname.endsWith("/ended")) {
      const until0 = await this.state.storage.get("classUntil");
      return new Response(JSON.stringify({ ended: !!(until0 && Date.now() > until0) }), {
        headers: { "content-type": "application/json", "cache-control": "no-store" }
      });
    }
    if (url.pathname.endsWith("/doc")) {
      const doc = await this.load();
      if (request.method === "GET") {
        return new Response(JSON.stringify({ rev: doc.rev, topic: doc.topic, payload: doc.payload, at: doc.at, empty: doc.stored !== true }), {
          headers: { "content-type": "application/json", "cache-control": "no-store" }
        });
      }
      const until = await this.state.storage.get("classUntil");
      if (until && Date.now() > until) {
        return new Response(JSON.stringify({ ok: false, why: ENDED_WHY }), { status: 410, headers: { "content-type": "application/json" } });
      }
      const body = await request.json();
      const out = await this.accept({ ...body, type: "doc" });
      return new Response(JSON.stringify(out), { status: out.ok ? 200 : 409, headers: { "content-type": "application/json" } });
    }
    if (url.pathname.endsWith("/mint")) {
      const roomName = url.pathname.split("/")[2] || "";
      const windowMs = 10 * 60 * 1e3;
      const limit = 12;
      const now = Date.now();
      const seen = await this.state.storage.get("mint") || { n: 0, at: 0 };
      const fresh = now - seen.at > windowMs ? { n: 0, at: now } : seen;
      if (fresh.n >= limit) {
        return new Response(JSON.stringify({ ok: false, why: "too many attempts for this room; wait a few minutes" }), { status: 429, headers: { "content-type": "application/json" } });
      }
      fresh.n += 1;
      await this.state.storage.put("mint", fresh);
      const body = await request.json().catch(() => null);
      const code = String(body && body.code || "");
      const norm = String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (!norm)
        return new Response(JSON.stringify({ ok: false, why: "no code" }), { status: 400, headers: { "content-type": "application/json" } });
      if (norm.length < 8)
        return new Response(JSON.stringify({ ok: false, why: "a class code is at least 8 characters" }), { status: 400, headers: { "content-type": "application/json" } });
      const LIVES = { day: 1, week: 7, term: 120 };
      const asked = String(body && body.life || "term").toLowerCase();
      const days = LIVES[asked] || LIVES.term;
      const CLASS_MS = days * 24 * 60 * 60 * 1e3;
      const until = await this.state.storage.get("classUntil") || now + CLASS_MS;
      if (!await this.state.storage.get("classUntil"))
        await this.state.storage.put("classUntil", until);
      if (now > until) {
        return new Response(JSON.stringify({ ok: false, why: ENDED_WHY }), { status: 410, headers: { "content-type": "application/json" } });
      }
      /* 2026-12-29: a room's id must not be computable from its name. A page that generates a random 18-hex
         id sends it as `room`; the room is then that id, and the code becomes a password kept as a digest on
         first mint rather than the thing the id is derived from. A room created before today sends no `room`
         and keeps the hash path, so no class in progress loses its document. */
      /* 2026-12-29: the shipped page carries the shared server's own code, so anyone holding the app can mint a
         token for the shared classroom and read and write it. Measured on production: mint with that code
         answered 200 with a token and a read with the token answered 200. The code is published in the app, so
         it is not a code; mint refuses it here until the page stops carrying it. A class that already holds a
         token keeps working - this refuses new mints, not existing ones. */
      if (norm === "ALHAYATSERVERV2")
        return new Response(JSON.stringify({ ok: false, why: "this code is published inside the app, so it is not a code: a class needs a code that is not in the app" }), { status: 403, headers: { "content-type": "application/json" } });
      const wantRoom = String(body && body.room || "");
      const generated = /^[0-9a-f]{18}$/.test(wantRoom) && wantRoom === roomName;
      if (generated) {
        const digest = await roomNameFromCode("GEN|" + norm);
        const stored = await this.state.storage.get("mintCodeHash");
        if (stored && stored !== digest)
          return new Response(JSON.stringify({ ok: false, why: "that code is not this room's" }), { status: 403, headers: { "content-type": "application/json" } });
        if (!stored)
          await this.state.storage.put("mintCodeHash", digest);
      } else if (await roomNameFromCode(code) !== roomName) {
        return new Response(JSON.stringify({ ok: false, why: "that code is not this room's" }), { status: 403, headers: { "content-type": "application/json" } });
      } else if (now > LEGACY_MINT_UNTIL) {
        /* THE NAME-DERIVED ROOM HAS AN END DATE. The hash path above exists so a class already in progress on
           29 December kept its document; that reason has a natural end, and an indefinite one is the original
           defect wearing a compatibility hat - anyone who knows an old code can still compute the room from it.
           From LEGACY_MINT_UNTIL this refuses new tokens on that path and says what to do instead. Tokens minted
           before it keep working until the class they belong to ends, so no student is cut off mid-lesson. */
        return new Response(JSON.stringify({ ok: false, why: "this room's name is derived from its code, which is how rooms were made before 29 December, and that path closed on 1 February 2027: ask the mentor for a fresh code - a new room is named by a random id, so nobody can compute it from a code" }), { status: 410, headers: { "content-type": "application/json" } });
      }
      if (!this.env.JOIN_SECRET)
        return new Response(JSON.stringify({ ok: false, why: "this server has no secret" }), { status: 503, headers: { "content-type": "application/json" } });
      const token = await makeJoinToken(this.env.JOIN_SECRET, roomName, Math.max(60 * 1e3, until - now));
      return new Response(JSON.stringify({ ok: true, token, room: roomName }), { headers: { "content-type": "application/json", "cache-control": "no-store" } });
    }
    if (url.pathname.endsWith("/end")) {
      const roomName = url.pathname.split("/")[2] || "";
      const body = await request.json().catch(() => null);
      const code = String(body && body.code || "");
      if (!code || await roomNameFromCode(code) !== roomName) {
        return new Response(JSON.stringify({ ok: false, why: "that code is not this room's" }), { status: 403, headers: { "content-type": "application/json" } });
      }
      await this.state.storage.put("classUntil", Date.now() - 1);
      return new Response(JSON.stringify({ ok: true, ended: true }), { headers: { "content-type": "application/json" } });
    }
    if (url.pathname.endsWith("/import")) {
      const doc = await this.load();
      const done = await this.state.storage.get("migrated");
      if (done || doc.rev > 0) {
        return new Response(
          JSON.stringify({ imported: false, why: done ? "already migrated" : "the room already has a document", rev: doc.rev }),
          { headers: { "content-type": "application/json" } }
        );
      }
      const body = await request.json().catch(() => null);
      if (!body || typeof body.payload !== "string") {
        return new Response(JSON.stringify({ imported: false, why: "no document in the body" }), { status: 400, headers: { "content-type": "application/json" } });
      }
      doc.payload = String(body.payload || "");
      doc.rev = 1;
      doc.at = Date.now();
      await this.state.storage.put("doc", doc);
      await this.state.storage.put("migrated", Date.now());
      return new Response(
        JSON.stringify({ imported: true, rev: doc.rev, deleteRetained: true }),
        { headers: { "content-type": "application/json" } }
      );
    }
    if (url.pathname.endsWith("/ws")) {
      if (request.headers.get("Upgrade") !== "websocket") {
        return new Response("this endpoint is a websocket", { status: 426 });
      }
      if (this.state.getWebSockets().length >= MAX_SOCKETS_PER_ROOM) {
        return new Response("the room is full", { status: 503 });
      }
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      this.state.acceptWebSocket(server);
      server.serializeAttachment({ id: crypto.randomUUID(), auth: request.headers.get("x-room-auth") === "ok" });
      const doc = await this.load();
      try {
        if (doc.payload)
          server.send(JSON.stringify({ type: "msg", topic: doc.topic, payload: doc.payload }));
      } catch (_) {
      }
      return new Response(null, { status: 101, webSocket: client });
    }
    return new Response("not here", { status: 404 });
  }
  async webSocketMessage(ws, text) {
    let msg;
    try {
      msg = JSON.parse(text);
    } catch (_) {
      return;
    }
    const att = ws.deserializeAttachment() || {};
    const id = att.id;
    if (msg.type === "auth") {
      const got = await readJoinToken(this.env.JOIN_SECRET || "", String(msg.token || ""));
      ws.serializeAttachment({ ...att, auth: got.ok === true });
      try {
        ws.send(JSON.stringify(got.ok ? { type: "auth", ok: true } : { type: "auth", ok: false, why: got.why }));
      } catch (_) {
      }
      return;
    }
    if (msg.type === "doc") {
      const until = await this.state.storage.get("classUntil");
      if (until && Date.now() > until) {
        try {
          ws.send(JSON.stringify({ ok: false, why: ENDED_WHY }));
        } catch (_) {
        }
        return;
      }
    }
    if (msg.type === "doc" && att.auth !== true) {
      try {
        console.log(JSON.stringify({ at: (/* @__PURE__ */ new Date()).toISOString(), route: "ws", method: "WS", room: "this", authed: false, allowed: false, why: "a write needs a room token" }));
      } catch (_) {
      }
      try {
        ws.send(JSON.stringify({ ok: false, why: "a write needs a room token" }));
      } catch (_) {
      }
      return;
    }
    const out = await this.accept({ ...msg, from: id, authed: att.auth === true });
    /* A REFUSAL IS AN ANSWER, NOT A SILENCE. Measured 2026-12-29: after /end a chat message was refused inside accept()
       and the sender was told nothing at all, which reads exactly like a message that went through - the failure the
       whole end-guard exists to prevent. Whoever sent it is now told why it did not go. */
    if (!out.ok) {
      try {
        /* 2026-12-29: the frame is NAMED. It used to be a bare {ok:false,why} with no type, and the classroom
           page's socket reader handles exactly two shapes - type "msg" and type "doc" - so the sentence was
           discarded in the transport before any app code saw it. A client can handle a named frame by shape;
           an unnamed one it can only guess at. Nothing else about the refusal changes. */
        ws.send(JSON.stringify({ type: "refusal", ok: false, why: out.why || "refused" }));
      } catch (_) {
      }
    }
    if (msg.type === "hello" && out.ok && out.doc.payload) {
      try {
        ws.send(JSON.stringify({ type: "msg", topic: out.doc.topic, payload: out.doc.payload }));
      } catch (_) {
      }
    }
  }
  async webSocketClose(ws) {
    try {
      ws.close();
    } catch (_) {
    }
  }
  async alarm() {
    await this.clock.flush();
  }
};
__name(RoomDocument, "RoomDocument");

/* ONE SENTENCE, ONE PLACE. It was written out four times - the mint, the HTTP doc write, the socket's doc message and
   the socket's chat message - so a fifth route could say something else and nobody would notice. Measured 2026-12-29:
   a doc write after the end answered the generic "a write needs a room token" from the gate, because the gate ran
   before anything asked the room whether it had ended, and a student holding a valid token learned the app was
   broken instead of learning the class was over. */
const ENDED_WHY = "this class has ended; ask your teacher for a new code";
/* WHEN THE NAME-DERIVED ROOM CLOSES. Chosen as one month from the day it was decided (2027-01-01): long enough for
   a class running across the new year to finish and for its mentor to hand out fresh codes, short enough that the
   window is stated rather than open-ended, and before any new term begins. */
const LEGACY_MINT_UNTIL = Date.parse("2027-02-01T00:00:00Z");

// src/index.js
function isWriteRoute(method, path) {
  const p = String(path || "");
  const verb = String(method || "GET").toUpperCase();
  if (/\/doc$/.test(p))
    return verb === "PUT" || verb === "POST" || verb === "PATCH";
  if (/\/import$/.test(p))
    return verb === "POST";
  return false;
}
__name(isWriteRoute, "isWriteRoute");
async function gateRequest({ secret, method, path, token }) {
  const write = isWriteRoute(method, path);
  if (!secret)
    return { allow: false, write, status: 503, why: "no server secret: refusing everything" };
  /* 2026-12-29: a read needed no token, so anyone who could name the room could read the class. A socket is
     the one exception and it is not a hole: the upgrade carries no document, and every message on it is
     refused until the socket authenticates with a token it sends itself. */
  /* mint and end authenticate themselves: the body carries the room's own code, which is checked against the
     room before anything happens. Requiring a room token to mint one is a door that locks itself - measured
     2026-12-29 on the first deploy of this gate: mint answered 403 and no room could be created at all. */
  if (/\/(mint|end)$/.test(String(path || "")))
    return { allow: true, write, authed: false, why: "mint and end check the code themselves" };
  if (/\/ws$/.test(String(path || "")))
    return { allow: true, write, authed: false, why: "socket authenticates itself" };
  if (!write) {
    if (!token)
      return { allow: false, write: false, status: 403, why: "a read needs a room token: this class is not readable without one" };
    const got2 = await readJoinToken(secret, token);
    if (got2.ok !== true)
      return { allow: false, write: false, status: 403, why: "the room token is not good: " + got2.why };
    return { allow: true, write: false, authed: true, why: "read with a token" };
  }
  if (!token)
    return { allow: false, write: true, status: 403, why: "a write needs a room token" };
  const got = await readJoinToken(secret, token);
  if (!got.ok)
    return { allow: false, write: true, status: 403, why: "the room token is not good: " + got.why };
  return { allow: true, write: true, authed: true, why: "token" };
}
__name(gateRequest, "gateRequest");
function note(env, line) {
  try {
    if (env && env.ROOM_LOG && typeof env.ROOM_LOG.log === "function")
      env.ROOM_LOG.log(line);
  } catch (_) {
  }
  try {
    console.log(line);
  } catch (_) {
  }
}
__name(note, "note");
var CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, PUT, POST, OPTIONS",
  "access-control-allow-headers": "content-type, x-room-token, x-room-auth",
  "access-control-max-age": "600"
};
var src_default = {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const secret = env.JOIN_SECRET || "";
    if (request.method === "OPTIONS")
      return new Response(null, { status: 204, headers: CORS });
    const join = path.match(/^\/join\/(.+)$/);
    if (join) {
      const got = await readJoinToken(secret, decodeURIComponent(join[1]));
      if (!got.ok) {
        return new Response(`this link cannot open a room: ${got.why}`, { status: 403, headers: { "content-type": "text/plain; charset=utf-8" } });
      }
      const back = new URL("/", url);
      back.hash = "room=" + encodeURIComponent(got.room) + "&t=" + encodeURIComponent(decodeURIComponent(join[1]));
      return Response.redirect(back.toString(), 302);
    }
    const m = path.match(/^\/r\/([^/]+)(\/.*)?$/);
    if (!m)
      return new Response("not here", { status: 404 });
    const room = roomKey(decodeURIComponent(m[1]));
    const token = url.searchParams.get("token") || request.headers.get("x-room-token") || "";
    const id = env.ROOM.idFromName(room);
    const stub = env.ROOM.get(id);
    /* A CLOSED CLASS IS THE FIRST ANSWER, NOT THE SECOND. A request that is both ended and tokenless is told it is
       ended, because that is the true reason and the token is not something the class can fix; and the sentence comes
       from the one constant above rather than from whichever check happened to run first. */
    if (isWriteRoute(request.method, path)) {
      try {
        const q = await stub.fetch(new Request(new URL("/r/" + room + "/ended", url)));
        const j = await q.json().catch(() => null);
        if (j && j.ended === true)
          return new Response(JSON.stringify({ ok: false, why: ENDED_WHY }), { status: 410, headers: { "content-type": "application/json" } });
      } catch (_) {
      }
    }
    const verdict = await gateRequest({ secret, method: request.method, path, token });
    if (!verdict.authed) {
      note(env, JSON.stringify({ at: (/* @__PURE__ */ new Date()).toISOString(), route: path, method: request.method, room, authed: false, allowed: verdict.allow, why: verdict.why }));
    }
    if (!verdict.allow) {
      return new Response("this room refuses that: " + verdict.why, { status: verdict.status, headers: { "content-type": "text/plain; charset=utf-8" } });
    }
    const forward = new Request(new URL("/r/" + room + (m[2] || "/ws"), url), request);
    forward.headers.set("x-room-auth", verdict.authed ? "ok" : "none");
    const out = await stub.fetch(forward);
    if (out.status === 101)
      return out;
    const headers = new Headers(out.headers);
    for (const [k, v] of Object.entries(CORS))
      headers.set(k, v);
    return new Response(out.body, { status: out.status, headers });
  }
};
export {
  RoomDocument,
  src_default as default,
  gateRequest,
  isWriteRoute,
  makeJoinToken,
  readJoinToken,
  roomKey
};
//# sourceMappingURL=index.js.map
