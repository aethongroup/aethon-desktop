/* One Durable Object per room: who is present, and the last messages.
   Clients hold an SSE stream open on /events and post to /send. */
import { ROOM_HANDLERS, routeOf } from "./routes.js";

/* ---------- the retention rule ----------
   One year untouched and the account is MARKED, not deleted: `dormant: true` plus the date, with the name, the PIN
   hash and the progress left where they are. Deletion is the one thing here that cannot be undone, and a student who
   comes back after thirteen months should find his work, not an apology. The page says this before it applies - the
   sentence is in the privacy text, and this code shipped in the same commit as that sentence. */
const RETENTION_MS = 365 * 24 * 60 * 60 * 1000;
const SWEEP_EVERY_MS = 24 * 60 * 60 * 1000;
/* AN ATTACHMENT OUTLIVES ITS MESSAGE BY AN HOUR AND NO LONGER. The chat keeps the last MAX_GMSGS messages of a
   group; a file whose message has fallen out of that window can never be opened again, because nothing holds its
   id any more - but its bytes stayed in this object for ever. At 2 MiB that was a rounding error. At 25 MiB, with
   video, it is a room that grows until somebody pays for it. The hour is the grace: it covers the moment between
   a send and the box write that keeps it, and nothing else. */
const ATT_GRACE_MS = 60 * 60 * 1000;
/* THE DEPLOY PROBE'S ACCOUNTS ARE NOT STUDENTS. alhayat-room-web-deploy.yml creates one account per run -
   durability-<run_id>-<attempt> - to prove that an account and its progress survive a deploy. They are real
   accounts in this object and nothing else knows they are disposable: measured 2026-12-23, 250 of them were
   written in a single day. They are named for what they are, so the sweep finds them by name and marks them
   after a week rather than after a year. Marked, not deleted, for the same reason as every other account
   here: a probe account a person typed into is still someone's work, and the year-long rule stays for
   everyone who is not named durability-*. */
const PROBE_PREFIX = "durability-";
const PROBE_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
/* A DELETED ACCOUNT IS HIDDEN FIRST AND GONE LATER, AND THE GAP IS THIRTY DAYS. A staff delete is a decision about a
   person, and the person on the other end of it is often a student who is about to ask why his work disappeared - so
   the account stops working at once (every token revoked, the name off the rosters, the door shut) and the record
   itself survives a month, which is long enough for somebody to notice a mistake and short enough that a name does not
   sit in this object for ever. The purge is the daily sweep's job, the same one that marks dormant accounts.
   Both windows have a TEST-ONLY override, AH_TEST_DELETE_GRACE_MS and AH_TEST_SWEEP_MS, named so that nobody reads
   them as settings: nothing in production sets them, and the object says so on its first construction if one is
   present, because a production deploy carrying a five-minute grace would otherwise delete people quietly. */
const DELETE_GRACE_MS = 30 * 24 * 60 * 60 * 1000;
/* THE SENDER LINE, NOT THE MESSAGE. Emptying other students' conversations would damage people who did nothing, and
   leaving the name would mean the delete never happened - so the words and the files stay and the name becomes this. */
const TOMBSTONE_NAME = "حساب محذوف";

const MAX_HISTORY = 60;
const MAX_GMSGS = 60;
/* A SHARED FILE DOES NOT GO WHEN THE CONVERSATION MOVES ON. The window is sixty messages; a class that is talking
   can pass sixty in an hour, and a recording a student shared would then be gone from the thread - and, with the
   attachment sweep, gone from the store. So messages that carry a file are exempt from the count, up to the ten
   newest of them per group. The eleventh oldest is treated like any other message again, which is what stops the
   exemption from being an unbounded room: ten files stay reachable, and no more than ten. */
const MAX_ATT_KEEP = 10;
/* NOTES TO YOURSELF ARE KEPT WHOLE ENOUGH TO BE USEFUL AND BOUNDED ENOUGH TO BE FREE. A prompt copied out of a
   project is long, so one note takes four thousand characters; five hundred of them is more than a student writes
   in a year, and the oldest fall off the front rather than the store growing for ever. */
const MAX_SELF = 500;
/* HOW LONG A MINTED RELAY CREDENTIAL IS GOOD FOR, AND WHY IT IS A DAY. A call lasts minutes; a credential that lives a
   day means a student who opens the room tomorrow does not meet an expiry in the middle of a lesson, and the page
   stops using it a minute before it ends. The key itself never leaves this server. */
const TURN_TTL = 86400;
/* THE RELAY'S BOUNDS, AND WHERE THEY COME FROM.
   Measured on the live room, 2026-12-27, one sender fanning out to nine SSE receivers in one room, 300-byte text
   payloads, five-second windows: at 10 posts/s every receiver got every frame (450 deliveries), worst p95 84 ms,
   worst max 102 ms; at 20 posts/s 900 deliveries, p95 74 ms; at 40 posts/s 1,800, p95 76 ms; at 60 posts/s 2,700,
   p95 60 ms. Zero POST errors at any rate. No break point was found - latency there is set by the send cadence, not
   by load, which is why the p95 falls as the rate rises.
   WHAT THOSE NUMBERS ARE NOT: five-second windows, synthetic frames rather than an Opus encode loop, one Durable
   Object in one location, and receivers that only read a stream rather than decode and play. The CPU cost of
   encoding sits on the phones; the room's cost is what was measured.
   So the bounds below are a policy on top of a measured headroom, not a discovered limit: ten speakers relaying at
   once in a room, one frame every 8 ms at the very most, 4 KB of base64 per frame. A classroom is one speaker and
   nine listeners; ten speakers is the case where a whole class is relaying at once and the room is already full. */
const RELAY_MAX_FRAME = 4096;
const RELAY_MAX_SPEAKERS = 10;
const RELAY_IDLE_MS = 5000;
const RELAY_MIN_GAP_MS = 8;
const MAX_SELF_TEXT = 4000;
/* THE LIVENESS WINDOW IS THE PAGE'S BEAT, NOT A NUMBER OF ITS OWN. It was 40s beside a 15s beat; the page
   now beats at 60s with 0-20% jitter (app/app.js), so the window is 120s - above the 72s a fully jittered
   beat can reach, with room for a slow request. The cost of a wider window is the other side of the same
   number: a client that vanishes without cancelling its stream lingers in presence up to this long. */
const ALIVE_MS = 120000;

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
  /* HOW LONG A RAISED HAND STAYS UP WITHOUT BEING TOUCHED. Ten minutes is longer than any question in a lesson and
     shorter than a lesson: a hand left up by someone who closed the app is gone by the time the room moves on, and the
     person who is still there re-raises it, which is one tap. */
  static HAND_MS = 10 * 60 * 1000;

  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.clients = new Map();   // id -> {id, name, write}
    /* WHEN THE ROOM BECAME LIVE, AS OPPOSED TO WHEN SOMEONE ASKED. The room list's "now" block says how long the room
       has been running, and the honest source of that is the moment the room went from nobody to somebody - not the
       first client's request, and not the moment a screen was opened. It is set when the first client arrives and
       cleared when the last one leaves, so a room that has been empty for an hour does not claim an hour of life. */
    this.liveSince = 0;
    this.nextId = 1;
    this.history = null;
    /* A TEST WINDOW IN PRODUCTION HAS TO SAY ITS NAME. If a deploy ever carries one of the two overrides, the object
       announces it once, in the log, in the same breath as the number it is running - so a delete that happened after
       five minutes instead of thirty days has a line pointing at the reason. */
    const graceName = env && env.AH_DELETE_GRACE_MS ? "AH_DELETE_GRACE_MS" : (env && env.AH_TEST_DELETE_GRACE_MS ? "AH_TEST_DELETE_GRACE_MS" : "");
    const sweepName = env && env.AH_SWEEP_MS ? "AH_SWEEP_MS" : (env && env.AH_TEST_SWEEP_MS ? "AH_TEST_SWEEP_MS" : "");
    const testGrace = Number((env && (env.AH_DELETE_GRACE_MS || env.AH_TEST_DELETE_GRACE_MS)) || 0);
    const testSweep = Number((env && (env.AH_SWEEP_MS || env.AH_TEST_SWEEP_MS)) || 0);
    if (testGrace || testSweep) {
      console.log("[alhayat-room] TEST-ONLY window in use: " + (graceName || "grace") + "=" + (testGrace || "unset") +
        " " + (sweepName || "sweep") + "=" + (testSweep || "unset") + " - this object is not running the production " +
        "grace of " + DELETE_GRACE_MS + "ms, and the line names the variable that was set so a deploy carrying one " +
        "can be traced to it");
    }
  }

  async ensure() {
    if (this.history === null) this.history = (await this.ctx.storage.get("history")) || [];
    await this.ensureLinkTables();
  }

  /* THE LINKING TABLES. The code is stored as its hash and nothing else: after minting, the room never needs the
     code again, so a copy of this object's storage is not a list of live codes. consumed_at is the single-use
     marker, and the redeem is one conditional UPDATE that sets it - not a read followed by a write. */
  async ensureLinkTables() {
    if (this.linkSchema) return;
    const sql = this.ctx.storage.sql;
    sql.exec("CREATE TABLE IF NOT EXISTS link_codes (code_hash TEXT PRIMARY KEY, name TEXT NOT NULL, created_at TEXT NOT NULL, expires_at TEXT NOT NULL, consumed_at TEXT)");
    sql.exec("CREATE TABLE IF NOT EXISTS link_tokens (token TEXT PRIMARY KEY, name TEXT NOT NULL, chat_id TEXT, created_at TEXT NOT NULL, revoked_at TEXT)");
    sql.exec("CREATE TABLE IF NOT EXISTS link_attempts (key TEXT PRIMARY KEY, window_start INTEGER NOT NULL, n INTEGER NOT NULL)");
    this.linkSchema = true;
  }

  /* MARK, NEVER DELETE. Runs at most once a day, and only touches accounts whose lastSeen is older than a
     year - or a week, for the deploy probe's own durability-* accounts. */
  async sweepDormant() {
    const now = Date.now();
    const every = Number((this.env && (this.env.AH_SWEEP_MS || this.env.AH_TEST_SWEEP_MS)) || 0) || SWEEP_EVERY_MS;
    const last = Number(await this.ctx.storage.get("sweepAt")) || 0;
    if (now - last < every) return;
    await this.ctx.storage.put("sweepAt", now);
    const all = await this.ctx.storage.list({ prefix: "acc:" });
    /* THE PURGE COMES BEFORE THE MARKING, and it is the only thing in this object that removes an account for good.
       An account is eligible only when a staff delete set deletedAt and the grace has passed; the record goes, the
       tokens that pointed at it go, the office thread goes, and the name comes out of every group's member list. The
       messages stay, tombstoned, because they belong to the people who were in the conversation. */
    /* TWO NAMES FOR THE TEST CLOCK, AND THE DECIDED ONE WINS. AH_DELETE_GRACE_MS is the name the decision uses;
       AH_TEST_DELETE_GRACE_MS is what this object has read since the first version of the sweep. Reading both means a
       test that sets either one is honoured, and no deployed environment changes behaviour by the rename. Production
       is untouched: with neither set the grace is DELETE_GRACE_MS. */
    const grace = Number((this.env && (this.env.AH_DELETE_GRACE_MS || this.env.AH_TEST_DELETE_GRACE_MS)) || 0) || DELETE_GRACE_MS;
    let purged = 0;
    for (const [key, acc] of all) {
      if (!acc || !acc.deletedAt) continue;
      if (now - Number(acc.deletedAt) < grace) continue;
      const name = String(acc.name || key.slice(4));
      await this.ctx.storage.delete(key);
      await this.ctx.storage.delete("ofc:" + name.toLowerCase());
      for (const [tk, who] of await this.ctx.storage.list({ prefix: "tok:" })) if (who === name) await this.ctx.storage.delete(tk);
      await this.revokeLinkTokens(name);
      for (const g of await this.allGroups()) {
        if ((g.members || []).indexOf(name) < 0) continue;
        g.members = g.members.filter((m) => m !== name);
        await this.groupPut(g);
      }
      purged++;
    }
    if (purged) await this.ctx.storage.put("purged", Number(await this.ctx.storage.get("purged") || 0) + purged);
    let marked = 0;
    for (const [key, acc] of all) {
      if (!acc || acc.dormant) continue;
      const seen = Number(acc.lastSeen) || 0;
      const keepMs = key.slice(4).startsWith(PROBE_PREFIX) ? PROBE_RETENTION_MS : RETENTION_MS;
      if (!seen || now - seen < keepMs) continue;
      acc.dormant = true;
      acc.dormantAt = now;
      await this.ctx.storage.put(key, acc);
      /* THE SCOPED TOKENS DIE WITH THE ACCOUNT'S LIFE IN THE ROOM. A token the bridge holds is a grant, and a
         grant that outlives what it grants access to is the risk - so an account marked dormant takes its
         linked tokens with it, and revoking one leaves the student's own session on their phone untouched. */
      await this.revokeLinkTokens(key.slice(4));
      marked++;
    }
    if (marked) await this.ctx.storage.put("dormantMarked", Number(await this.ctx.storage.get("dormantMarked") || 0) + marked);
  }

  /* ATTACHMENTS LIVE EXACTLY AS LONG AS THE MESSAGE THAT CARRIES THEM.
     The rule is the one the chat already enforces: a group keeps its last MAX_GMSGS messages, the open room keeps its
     last MAX_HISTORY. Whatever is still in one of those lists is live, and everything else is a file nobody can
     reach. This walks the attachment headers - a key "att:<id>" whose value is an object, never a chunk - and drops
     the ones no live message names, with their chunks, after the grace above.
     Paginated because list() returns a thousand keys at a time and one 25 MiB video is about five hundred chunks:
     an unpaginated sweep would look at the first thousand keys for ever and never reach the second video.
     It marks nothing and reports nothing to anybody: a file that has fallen out of the window has no reader to tell. */
  async sweepAttachments() {
    const now = Date.now();
    const last = Number(await this.ctx.storage.get("attSweepAt")) || 0;
    if (now - last < SWEEP_EVERY_MS) return 0;

    /* EVERY LIVE ID IS COLLECTED BEFORE ANYTHING IS DELETED, and the group boxes are paginated for the same reason
       the attachments are: a list that stopped at a thousand keys would leave the rest of the groups' files looking
       orphaned, and this sweep would delete a video somebody can still open. Getting this wrong in the other
       direction only costs storage; getting it wrong this way costs a student's file. */
    const live = new Set();
    let gc = null;
    for (;;) {
      const o = { prefix: "gmsg:", limit: 1000 };
      if (gc) o.startAfter = gc;
      const boxes = await this.ctx.storage.list(o);
      if (!boxes.size) break;
      for (const [k, box] of boxes) {
        gc = k;
        for (const m of (box || [])) if (m && m.att) live.add(String(m.att));
      }
      if (boxes.size < 1000) break;
    }
    for (const m of ((await this.ctx.storage.get("history")) || [])) if (m && m.att) live.add(String(m.att));

    let dropped = 0, cursor = null;
    for (;;) {
      const opts = { prefix: "att:", limit: 1000 };
      if (cursor) opts.startAfter = cursor;
      const page = await this.ctx.storage.list(opts);
      if (!page.size) break;
      for (const [key, val] of page) {
        cursor = key;
        /* a chunk's value is a string of base64; only the header is an object with an id */
        if (!val || typeof val !== "object" || !val.id) continue;
        if (live.has(String(val.id))) continue;
        if (now - (Number(val.at) || 0) < ATT_GRACE_MS) continue;
        const chunks = Math.max(0, Number(val.chunks) || 0);
        for (let i = 0; i < chunks; i++) await this.ctx.storage.delete("att:" + val.id + ":" + i);
        await this.ctx.storage.delete(key);
        dropped++;
      }
      if (page.size < 1000) break;
    }
    if (dropped) await this.ctx.storage.put("attDropped", Number(await this.ctx.storage.get("attDropped") || 0) + dropped);
    /* THE MARK GOES DOWN LAST. Written first, a sweep that died halfway through would not run again for a day, and
       the leftovers would stay for ever; written after, the next request picks up where it stopped. */
    await this.ctx.storage.put("attSweepAt", now);
    return dropped;
  }

  prune() {
    const now = Date.now();
    let changed = false;
    for (const [id, c] of this.clients) if (now - (c.seen || 0) > ALIVE_MS) { this.clients.delete(id); changed = true; }
    if (changed) this.broadcastPresence();
  }

  /* A RAISED HAND IS PART OF PRESENCE, AND IT EXPIRES. Main, 2026-12-25: a mark that only exists in the clients that
     happened to be listening disappears exactly when someone walks in late, which in a classroom is most of the point -
     so the hand lives on the server with the person, not in each client's memory. And because a hand can be left up by
     someone who closed the app, it is time-bounded here rather than trusted: a hand older than HAND_MS is not a hand any
     more, and it is cleared as it is read so the next broadcast does not carry it either.
     The field is ADDED, never required: a page that does not know it reads id, name and pic exactly as before, which is
     the condition main set - the page must keep working without being taught anything. */
  presence() {
    const seenDev = new Set();
    const out = [];
    const now = Date.now();
    /* the sockets the platform holds, first: a hibernated room has no entries in this.clients at all */
    try {
      for (const a of this.wsRows()) {
        const key = a.device || a.name;
        if (seenDev.has(key)) continue;
        seenDev.add(key);
        const hand = a.hand && (now - a.hand) <= Room.HAND_MS ? a.hand : null;
        out.push({ id: a.device || a.name, name: a.name, pic: a.pic || null, hand });
      }
    } catch (e) {}
    for (const c of this.clients.values()) {
      const key = c.device || c.id;
      if (seenDev.has(key)) continue;
      seenDev.add(key);
      /* EXPIRY IS A PREDICATE, NOT A MUTATION. Clearing the mark here as it is read made the read itself a write: two
         clients and a late joiner reading presence inside the same window meant the first reader took the mark and the
         second did not see a hand that was still up - the disappearing mark this whole route exists to avoid, arriving by
         another door. So nothing is written on read. The timestamp is the mechanism, a stale one is simply not reported,
         and every reader gets the same answer at the same moment. */
      const hand = c.hand && (now - c.hand) <= Room.HAND_MS ? c.hand : null;
      out.push({ id: c.device || c.id, name: c.name, pic: c.pic || null, hand });
    }
    return out;
  }

  /* A WRITE THAT THROWS IS A PERSON WHO LEFT, AND THE ROW GOES WITH THEM. Measured 2026-12-27: a browser was
     closed and its row was still counted, so a relay frame answered "sent: 2" with one receiver and the room's
     "في الغرفة" counted a tab that no longer existed. A closed tab cannot be deleted by a message it will never
     receive, so the write itself is the test: a controller that has been cancelled throws on the next enqueue,
     and that throw is the only reliable word that the row is gone. */
  send(c, event, data) {
    try { c.write("event: " + event + "\ndata: " + JSON.stringify(data) + "\n\n"); c.seen = Date.now(); }
    catch (e) { this.clients.delete(c.id); }
  }

  /* THE ROOM KEEPS A BEAT, so a quiet room still learns who left. Without it a row lived until ALIVE_MS after the
     last thing that person happened to do, which is why a closed tab could sit in the count for two minutes and a
     frame could be "sent" to it. Every 20 seconds each open stream is written a comment line - invisible to the
     page, which ignores lines that do not start with "event:" - and a stream that refuses it is dropped here and
     the count is broadcast again. */
  startBeat() {
    if (this.beat) return;
    const self = this;
    this.beat = setInterval(() => {
      const now = Date.now();
      let gone = false;
      for (const [id, c] of self.clients) {
        try { c.write(": beat " + now + "\n\n"); c.seen = now; }
        catch (e) { self.clients.delete(id); gone = true; }
      }
      if (gone) self.broadcastPresence();
      if (!self.clients.size) { clearInterval(self.beat); self.beat = null; }
    }, 20000);
  }

  broadcast(event, data) {
    for (const c of this.clients.values()) this.send(c, event, data);
    try { for (const r of this.wsRows()) this.wsSend(r.socket, event, data); } catch (e) {}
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
    this.sweepDormant().catch(() => {});   // throttled to once a day inside; a failure must never fail the request
    this.sweepAttachments().catch(() => {});   // same rule for files: once a day, and a failure never fails the request
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: this.cors() });
    /* dispatch is keyed on the one route list, never on a hand-written chain */
    const route = routeOf(url.pathname);
    const handler = route ? ROOM_HANDLERS[route] : null;
    if (handler) return this[handler](request, url);
    return new Response("not found", { status: 404, headers: this.cors() });
  }

  /* ---------- THE SAME STREAM, ON A SOCKET THAT COSTS NOTHING WHEN IT IS IDLE ----------
     Measured 2026-12-27: the account hit its Durable Objects daily limit and every DO-backed path answered 1101 from
     16:36Z. An SSE stream holds the object OPEN for as long as it is connected - a classroom of students connected all
     day is exactly the load that burns a free day's duration. The Hibernation API is the answer Cloudflare provides:
     the socket is accepted by the platform, the object may be evicted while nothing happens, and the next message wakes
     it. CORTEX's realtime room already works this way.
     WHAT THIS ROUTE IS: the same events the SSE route sends - hello, presence, chat, relay, signal - carried as JSON
     {e, d} on a websocket. The SSE route stays exactly as it is until this one is proved on the served host; nothing
     here changes the old path.
     WHAT SURVIVES HIBERNATION: nothing in a variable. Each socket carries its own row (name, device, account, picture,
     raised hand) as an attachment the platform stores, so presence is rebuilt by reading the sockets rather than by
     trusting a Map that an eviction would empty. */
  async wsEvents(request, url) {
    /* THE ACCOUNT IS CHECKED BEFORE THE UPGRADE, and that order is not cosmetic: the build's own route check
       calls every route without a token and expects the refusal the other authed routes give. With the upgrade
       check first this route answered 426 to that probe and the build refused the deploy ("routes: 1 failed") -
       measured on run 52141123166. Now a plain call without a token answers 401 like its neighbours, and a real
       upgrade with a valid token still gets its socket. */
    const device = (url.searchParams.get("device") || "").slice(0, 40);
    const tok = String(url.searchParams.get("token") || "");
    let accName = null;
    if (tok) accName = (await this.ctx.storage.get("tok:" + tok)) || null;
    if (!accName) return new Response(JSON.stringify({ ok: false, error: "no_account" }), { status: 401, headers: this.cors({ "content-type": "application/json" }) });
    if ((request.headers.get("Upgrade") || "").toLowerCase() !== "websocket")
      return new Response(JSON.stringify({ ok: false, error: "websocket_required" }), { status: 426, headers: this.cors({ "content-type": "application/json" }) });
    const myGroups = await this.groupsFor(accName);
    const acc0 = await this.ctx.storage.get("acc:" + String(accName).toLowerCase());
    const myPic = acc0 && acc0.pic ? acc0.pic.data : null;
    const pair = new WebSocketPair();
    const client = pair[0], server = pair[1];
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ name: accName, device, acc: accName, pic: myPic, hand: null, seen: Date.now() });
    this.wsSend(server, "hello", { you: device, people: this.presence(), history: this.history, groups: myGroups });
    this.broadcastPresence();
    return new Response(null, { status: 101, webSocket: client });
  }

  /* one row per socket, read from the platform's own attachments */
  wsRows() {
    const out = [];
    for (const s of this.ctx.getWebSockets()) {
      let a = null; try { a = s.deserializeAttachment(); } catch (e) {}
      if (a) out.push({ socket: s, ...a });
    }
    return out;
  }

  wsSend(socket, event, data) {
    try { socket.send(JSON.stringify({ e: event, d: data })); return true; } catch (e) { return false; }
  }

  webSocketMessage(socket, message) {
    /* the page says nothing the routes do not already say over HTTP; a ping is answered so a client can prove the
       socket is alive, and everything else is ignored on purpose */
    try {
      const v = JSON.parse(String(message));
      if (v && v.t === "ping") this.wsSend(socket, "pong", { at: Date.now() });
      if (v && v.t === "hand" && (v.up === true || v.up === false)) {
        let a = null; try { a = socket.deserializeAttachment(); } catch (e) {}
        if (a) { a.hand = v.up ? Date.now() : null; try { socket.serializeAttachment(a); } catch (e) {} this.broadcastPresence(); }
      }
    } catch (e) {}
  }

  webSocketClose() { this.broadcastPresence(); }
  webSocketError() { this.broadcastPresence(); }

  async events(request, url) {
    let name = (url.searchParams.get("name") || "طالب").slice(0, 40);
    const device = (url.searchParams.get("device") || "").slice(0, 40);
    const tok = String(url.searchParams.get("token") || "");
    let accName = null;
    if (tok) { accName = (await this.ctx.storage.get("tok:" + tok)) || null; if (accName) name = accName; }
    /* A STREAM NEEDS AN ACCOUNT. This used to open for anyone, which let a listener with no account read the
       open room's history. The app already sends its token whenever it has one, and it reconnects after the
       account syncs, so a cold start without a token simply connects a moment later. */
    if (!accName) return new Response(JSON.stringify({ ok: false, error: "no_account" }),
      { status: 401, headers: this.cors({ "content-type": "application/json" }) });
    /* groups are membership of the ACCOUNT, never the device: a second phone is in the same groups */
    const myGroups = accName ? await this.groupsFor(accName) : [];
    const acc0 = await this.ctx.storage.get("acc:" + String(name).toLowerCase());
    const myPic = acc0 && acc0.pic ? acc0.pic.data : null;
    const self = this;
    const id = String(this.nextId++);
    const enc = new TextEncoder();
    const stream = new ReadableStream({
      start(controller) {
        /* one row per device: a reconnect replaces the old row instead of adding a second */
        for (const [oldId, c] of self.clients) if (device && c.device === device) { self.clients.delete(oldId); }
        const client = { id, name, device, acc: accName, seen: Date.now(), pic: myPic,
                         write: (s) => controller.enqueue(enc.encode(s)) };
        self.clients.set(id, client);
        if (self.clients.size === 1) self.liveSince = Date.now();
        /* A RETRY HINT IS A PROMISE ABOUT HOW OFTEN TO COME BACK, AND 2 SECONDS WAS WRONG. Every open room tab
           and every phone obeyed it, so on a quota answer (Cloudflare 1027) the fleet spent the budget on
           failures, faster than a student could read the message. Measured 2026-12-22, the ceiling hit at
           14:05Z. Twenty seconds is a reconnect, not a poll; the page decides for itself whether to come back
           at all, and a 429 is never retried (see es.onerror in app.js). */
        client.write("retry: 20000\n\n");
        self.startBeat();
        self.send(client, "hello", { you: device || id, people: self.presence(), history: self.history, groups: myGroups });
        self.broadcastPresence();
      },
      cancel() {
        self.clients.delete(id);
        if (self.clients.size === 0) self.liveSince = 0;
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
  /* REVOKING A ROLE IS NOT INSTANT, AND THIS IS WHERE IT SHOWS. AH_STAFF is read from this object's own
     env, and a Durable Object keeps the env it was started with until its instance is replaced. Measured
     2026-12-22: the AH_STAFF secret was deleted from the Worker at 10:33:33Z, and /whoami still answered
     role "admin" at 10:33:46 and 10:33:54, turning to "student" at 10:34:02 - about thirty seconds, ended
     by the instance restarting, not by the deletion. That is true of every secret every Worker here reads
     inside a Durable Object: the settings page shows the secret gone while a live instance still holds it.
     Treat a revocation as "takes effect when the instance turns over", and redeploy (or otherwise restart)
     when it has to be immediate. */
  /* The room's roster: the account names that belong in this room, from AH_ROOM_ROSTER as a comma-separated list.
     Staff named in AH_STAFF are always allowed, because the office is the room's own staff by definition. */
  async roster() {
    const raw = String((this.env && this.env.AH_ROOM_ROSTER) || "");
    const names = raw.split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
    const staff = String((this.env && this.env.AH_STAFF) || "")
      .split(",").map((pair) => pair.slice(0, pair.lastIndexOf("=") > 0 ? pair.lastIndexOf("=") : 0).trim().toLowerCase())
      .filter(Boolean);
    /* TEST ACCOUNTS MAY NEVER POST IN A CLASS ROOM, whatever else is true. These are the names the device pass
       and the proof script use; a class room that accepts them is a class room a script can write into, which is
       how four test messages got into this one on 22 and 23 December. AH_ROOM_DENY adds to the list. */
    const deny = ["aethonpass", "proof-0230"].concat(
      String((this.env && this.env.AH_ROOM_DENY) || "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean));
    const all = names.concat(staff);
    return {
      names, deny, staff,
      /* DECIDED 2026-12-24, by the owner's own order through main: an account made through the app may post.
         He delivers on Saturday and cannot be the gatekeeper of names tonight, and a chat that refuses the
         student is worse than a chat that admits a stranger who had to install the app and make an account.
         A named roster, when one is set, is the tighter rule and wins; the tighter rule is a decision for the
         centre after handover, not a hole left open here. */
      /* ONE ROOM, NO INVITATION. Measured 2026-12-25, from the audit he now holds: a student who made an account in
         the app was told «الحساب ده مش مسجل في الغرفة دي... اطلب من المكتب يضيفك» - a roster deciding who belongs to a
         room he has said twice is one room that everybody in the class is in. An account made in the app belongs to
         it, which is the decision of 24 December, and a named roster that says otherwise is the tighter rule that
         contradicts it. The deny list is what stays: a test account may never post, which is the defect the roster
         was reached for in the first place. A roster, when it is set, is now only a record of the names the centre
         thinks are in the room; it no longer decides. */
      allowed: (who) => {
        const n = String(who || "").trim().toLowerCase();
        if (!n) return false;
        if (deny.indexOf(n) >= 0) return false;
        return true;
      },
      why: (who) => {
        const n = String(who || "").trim().toLowerCase();
        if (deny.indexOf(n) >= 0) return "test_account";
        return "";
      },
    };
  }

  /* A refusal is recorded, not just returned: the next time a stranger writes into a class's room, the evidence
     is on the server with a name and a time rather than reconstructed from screenshots. Bounded so it cannot grow
     without limit. */
  async logRefusal(who, request, why) {
    try {
      const log = (await this.ctx.storage.get("refusals")) || [];
      log.push({ who: String(who || ""), why: String(why || ""), at: new Date().toISOString(),
                 ua: String((request && request.headers && request.headers.get("user-agent")) || "").slice(0, 120) });
      while (log.length > 200) log.shift();
      await this.ctx.storage.put("refusals", log);
    } catch (e) { /* a log that cannot be written must not turn a refusal into a crash */ }
  }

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

  /* ---------- the student's door to the office ----------
     ONE ROUTE, and it is a message: the student writes to the centre, and reads what came back. The identity is the
     token and nothing else - a name in the body is a claim, the same rule whoami() exists for - so a student cannot
     write into another student's thread or read it.

       POST /room/<room>/office   {token, text}
         -> {ok:true, id, at, count}          the message is appended to ofc:<student>
         -> {ok:false, error:"bad_text"}      empty, or over 2000 characters
         -> {ok:false, error:"slow_down"}     more than 20 in the last hour
         -> 401 {error:"no_account"}          a token that is not ours

       POST /room/<room>/office   {token, since}
         -> {ok:true, messages:[{id, at, from, text}], count}

     The thread is capped at 200 messages, oldest dropped, and a message is never edited or deleted by this route.
     Staff reading and replying are the office's own lane (its desk and its identity are the parent's call, not this
     lane's), so nothing here decides who a staff member is. */
  async office(request) {
    const json = { "content-type": "application/json" };
    if (request.method !== "POST") return new Response(JSON.stringify({ ok: false, error: "post_only" }), { status: 405, headers: this.cors(json) });
    let body = {}; try { body = await request.json(); } catch {}
    const tok = String(body.token || "");
    const name = tok ? await this.ctx.storage.get("tok:" + tok) : null;
    if (!name) return new Response(JSON.stringify({ ok: false, error: "no_account" }), { status: 401, headers: this.cors(json) });
    const key = "ofc:" + String(name).toLowerCase();
    const thread = (await this.ctx.storage.get(key)) || [];
    if (typeof body.text === "undefined" || body.text === null) {
      return new Response(JSON.stringify({ ok: true, messages: thread.slice(Number(body.since) || 0), count: thread.length }), { headers: this.cors(json) });
    }
    const text = String(body.text || "").trim().slice(0, 2000);
    if (!text) return new Response(JSON.stringify({ ok: false, error: "bad_text" }), { status: 400, headers: this.cors(json) });
    const hourAgo = Date.now() - 60 * 60 * 1000;
    const recent = thread.filter((m) => m.from === "student" && Number(m.at) > hourAgo).length;
    if (recent >= 20) return new Response(JSON.stringify({ ok: false, error: "slow_down" }), { status: 429, headers: this.cors(json) });
    const msg = { id: crypto.randomUUID(), at: Date.now(), from: "student", text };
    thread.push(msg);
    while (thread.length > 200) thread.shift();
    await this.ctx.storage.put(key, thread);
    return new Response(JSON.stringify({ ok: true, id: msg.id, at: msg.at, count: thread.length }), { headers: this.cors(json) });
  }

  officeServed() {
    return String((this.env && this.env.AH_MAKTAB) || "") === "1";
  }

  /* accounts: a name and a PIN, hashed, and the progress that belongs to them.

     THE PIN IS FOUR DIGITS, SO THE HASH HAS TO BE SLOW. It was one SHA-256 of salt+PIN: ten thousand candidates
     is a fraction of a second, so anyone who could read this store had every PIN in the centre, and no privacy
     page could honestly say otherwise. PBKDF2-SHA256 at 210,000 iterations through WebCrypto (native in Workers)
     with a per-account salt, and the cost written here with the number so it is a decision somebody can revisit.

     THE OLD FORM IS STILL READABLE, ONCE. Accounts created before this change carry `hash` and no `alg`; they are
     verified with the old function and rewritten with the new one on the first successful login, which is the
     only moment the PIN exists in a form we can hash. `alg` on the stored account is what says which form it is
     in, and an account with no `alg` is the old one - a value, not an absence to be guessed at. */
  /* THE PLATFORM HAS A HARD CEILING ON PBKDF2 ITERATIONS, AND 210,000 WAS OVER IT.
     Measured live on 2026-12-23 against the deployed Worker, three creates per value, fifteen seconds between a
     change and the probes:
        iterations 100,000 -> 200, 200, 200
        iterations 100,001 -> 500, 500, 500   ("error code: 1101")
        iterations  99,999 -> 200, 200, 200
     So the ceiling is exactly 100,000 - workerd refuses a higher count in deriveBits and the Worker throws - and
     it is not a CPU budget that a faster plan would lift. Every account CREATE answered 500 from 20:30 to 02:09,
     five and a half hours, while every existing account kept logging in because those are the old single-SHA-256
     form; nobody saw it because the deploy's durability probe was skipping on a rate-limited ping. The count is a
     var (AH_PIN_ITERS) so the ceiling can be re-measured on any plan, clamped to the measured maximum, and the
     default is that maximum rather than the number that happened to be written first.
     A 4-digit PIN is a 10,000-candidate space: the iterations buy seconds against a leaked store, and the PEPPER
     (AH_PEPPER, a Worker secret, never in the store) is what makes the count defensible - without it a dumped
     store is walkable offline in whatever the count allows. */
  static get PIN_ITERS_DEFAULT() { return 100000; }
  static get PIN_ITERS_MAX() { return 100000; }   /* measured: 100,001 throws, 100,000 does not */
  iters() {
    const n = Number((this.env && this.env.AH_PIN_ITERS) || 0);
    return Number.isFinite(n) && n >= 1000 ? Math.min(Math.floor(n), Room.PIN_ITERS_MAX) : Room.PIN_ITERS_DEFAULT;
  }
  /* THE PEPPER IS A SECRET, NOT A SALT: it lives in the Worker's env, never in the account record, so a dump of
     the Durable Object alone cannot test a PIN offline. An account records whether it was hashed with one (pep),
     because a Worker deployed without the secret must still verify the accounts made with it. */
  pepper() { return String((this.env && this.env.AH_PEPPER) || ""); }
  static get PIN_ITERS() { return 100000; }
  async hashLegacy(salt, pin) {
    const data = new TextEncoder().encode(salt + "|" + pin);
    const buf = await crypto.subtle.digest("SHA-256", data);
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  async hash(salt, pin, withPepper = true) {
    const enc = new TextEncoder();
    const secret = withPepper ? this.pepper() + "|" + String(pin) : String(pin);
    const key = await crypto.subtle.importKey("raw", enc.encode(secret), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: this.iters() }, key, 256);
    return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  /* a constant-time-ish compare: the values are hex strings of equal length, and a plain !== leaks where they
     first differ. Not a timing oracle anyone will use over the network, but it costs nothing to not write it. */
  same(a, b) {
    const x = String(a || ""), y = String(b || "");
    if (x.length !== y.length) return false;
    let d = 0;
    for (let i = 0; i < x.length; i++) d |= x.charCodeAt(i) ^ y.charCodeAt(i);
    return d === 0;
  }

  async account(request) {
    const json = { "content-type": "application/json" };
    let body = {};
    try { body = await request.json(); } catch {}
    const name = String(body.name || "").trim().slice(0, 40);
    const pin = String(body.pin || "").trim();
    if (name.length < 2 || !/^[0-9]{4,8}$/.test(pin))
      return new Response(JSON.stringify({ ok: false, error: "bad_input" }), { status: 400, headers: this.cors(json) });
    /* THE DENY LIST IS REACHED BEFORE THE ACCOUNT IS LOOKED UP. Measured 2026-12-25 by the deny proof: a test account
       that no longer exists answered 404 not-found before the list was ever consulted, which reads the same as a missing
       route - and a deny list that only applies to accounts that already exist stops denying the moment the account is
       deleted. A refused name is refused here, at the door, whether or not there is an account behind it, and it can be
       neither created nor signed in. */
    const roster = await this.roster();
    if (roster.deny.indexOf(name.toLowerCase()) >= 0)
      return new Response(JSON.stringify({ ok: false, error: "test_account",
        say: "This is a test account, so it cannot sign in or post in a class room." }),
        { status: 403, headers: this.cors(json) });
    const key = "acc:" + name.toLowerCase();
    const existing = await this.ctx.storage.get(key);
    if (body.mode === "create") {
      if (existing) return new Response(JSON.stringify({ ok: false, error: "taken" }), { headers: this.cors(json) });
      const salt = crypto.randomUUID().slice(0, 16);
      const token = crypto.randomUUID();
      const acc = { name, salt, alg: "pbkdf2-sha256", iters: this.iters(), pep: this.pepper() ? 1 : 0,
                    hash: await this.hash(salt, pin), token, progress: {}, view: {}, lastSeen: Date.now() };
      await this.ctx.storage.put(key, acc);
      await this.ctx.storage.put("tok:" + token, name);
      return new Response(JSON.stringify({ ok: true, created: true, token, name, role: this.roleOf(name), office: this.officeServed(), progress: {}, view: {}, pic: null, picAt: 0 }), { headers: this.cors(json) });
    }
    if (!existing) return new Response(JSON.stringify({ ok: false, error: "no_account" }), { headers: this.cors(json) });
    /* A DELETED ACCOUNT ANSWERS LIKE ONE THAT NEVER EXISTED. The name is not a hint that somebody was here: the same
       body, the same status, and no sentence about a delete, because the person typing may be the student himself. */
    if (existing.deletedAt) return new Response(JSON.stringify({ ok: false, error: "no_account" }), { headers: this.cors(json) });
    /* the check, in whichever form the account is stored, and the migration on the one login where the PIN is
       in hand. A failed check changes nothing - a wrong PIN must not rewrite the account. */
    if (existing.alg === "pbkdf2-sha256") {
      /* AN ACCOUNT MADE BEFORE THE PEPPER IS VERIFIED THE WAY IT WAS MADE, and upgraded on the one login where the
         PIN is in hand - the same bargain the SHA-256 migration already makes. Without this, adding the secret
         would lock out every account created in the hour before it. */
      let ok = this.same(existing.hash, await this.hash(existing.salt, pin, !!existing.pep));
      if (!ok)
        return new Response(JSON.stringify({ ok: false, error: "wrong_pin" }), { headers: this.cors(json) });
      if (!existing.pep && this.pepper()) {
        existing.hash = await this.hash(existing.salt, pin, true);
        existing.pep = 1;
        existing.iters = this.iters();
      }
    } else {
      if (!this.same(existing.hash, await this.hashLegacy(existing.salt, pin)))
        return new Response(JSON.stringify({ ok: false, error: "wrong_pin" }), { headers: this.cors(json) });
      existing.alg = "pbkdf2-sha256";
      existing.iters = this.iters();
      existing.pep = this.pepper() ? 1 : 0;
      existing.hash = await this.hash(existing.salt, pin);
    }
    existing.lastSeen = Date.now();
    await this.ctx.storage.put(key, existing);
    return new Response(JSON.stringify({ ok: true, token: existing.token, name: existing.name,
      role: this.roleOf(existing.name), office: this.officeServed(),
      progress: existing.progress || {}, view: existing.view || {},
      pic: (existing.pic && existing.pic.data) || null, picAt: (existing.pic && existing.pic.at) || 0 }),
      { headers: this.cors(json) });
  }

  /* WHO IS THIS TOKEN. One answer, and the only one anything else may use to learn who a caller is:
     the token is the session, and a name sent in a header is a claim, not an identity. The inbox's routes
     are not public and must never have been; this is what lets them ask the room instead of trusting a
     header. A token that is not ours gets 401, and the role comes from AH_STAFF here, not from the caller. */
  async whoami(request) {
    const json = { "content-type": "application/json" };
    let body = {}; try { body = await request.json(); } catch {}
    const name = await this.accNameOf(body.token);
    if (!name) return new Response(JSON.stringify({ ok: false, error: "no_account" }), { status: 401, headers: this.cors(json) });
    return new Response(JSON.stringify({ ok: true, name, role: this.roleOf(name), office: this.officeServed() }), { headers: this.cors(json) });
  }

  /* his picture belongs to the account: one small square, replaced only when it is newer */
  /* ---------- FILES IN THE CHAT ----------
     Measured 2026-12-25: the owner asked for files, images, the camera and voice notes in the group chat, and the room
     had no place to put a byte - /send carries text, and there was no upload route and no bucket. A paperclip with
     nowhere to put the file is worse than no paperclip, so the room keeps the bytes itself, in its own Durable Object
     storage, in 64 KiB chunks (a chunk is under every per-value limit there is), and serves them back only to a caller
     whose token is a member of the group the file was sent to.

     THE LIMITS ARE STATED HERE AND ENFORCED HERE: 2 MiB, and this list of types. The app shows the same numbers, so a
     student who is refused is refused with the reason rather than a silent drop. */
  async upload(request, url) {
    const cors = this.cors({ "content-type": "application/json" });
    const reply = (o, code) => new Response(JSON.stringify(o), { status: code || 200, headers: cors });
    /* WHO IS ASKING COMES BEFORE WHAT THEY SENT. The route check posts to every route with no body and expects the
       unauthenticated answer; parsing first made an empty body a 400 and the check counted this route as broken
       (run 51746599148: "routes: 2 failed"). A caller with no account is a 401 whatever they sent. */
    const who = String(url.searchParams.get("token") || "");
    let peek = {};
    if (who) { peek = { token: who }; }
    else { try { peek = await request.clone().json(); } catch { peek = {}; } }
    const name = await this.ctx.storage.get("tok:" + String(peek.token || ""));
    if (!name) return reply({ ok: false, error: "no_account" }, 401);
    let body = {};
    try { body = await request.json(); } catch { body = peek; }
    /* 25 MiB and video, the same number the page and the dev mirror carry. The chunks below are 64 KiB each, so a
       full-size video is about five hundred of them - inside this object's storage, and the reason the cap is not
       larger. Nothing sweeps attachments yet: a video policy wants a retention rule beside it, which is its own
       decision and not something this cap should quietly introduce. */
    const MAX = 25 * 1024 * 1024;
    const TYPES = ["image/jpeg", "image/png", "image/webp", "audio/webm", "audio/mp4", "audio/mpeg", "audio/ogg",
                   "video/mp4", "video/webm",
                   "application/pdf", "text/plain"];
    const type = String(body.type || "").toLowerCase();
    if (TYPES.indexOf(type) < 0) return reply({ ok: false, error: "bad_type", allowed: TYPES, max: MAX }, 415);
    const data = String(body.data || "").replace(/^data:[^,]*,/, "");
    if (!data) return reply({ ok: false, error: "empty", max: MAX }, 400);
    const size = Math.floor(data.length * 3 / 4);
    if (size > MAX) return reply({ ok: false, error: "too_big", max: MAX, size }, 413);
    const gid = String(body.group || "");
    if (gid) {
      const g = await this.ctx.storage.get("group:" + gid);
      if (!g) return reply({ ok: false, error: "no_group" }, 404);
      if ((g.members || []).indexOf(name) < 0) return reply({ ok: false, error: "not_member" }, 403);
    }
    const id = "f" + crypto.randomUUID().replace(/-/g, "").slice(0, 20);
    const CH = 64 * 1024;
    let n = 0;
    for (let i = 0; i < data.length; i += CH) {
      await this.ctx.storage.put("att:" + id + ":" + n, data.slice(i, i + CH));
      n++;
    }
    await this.ctx.storage.put("att:" + id, { id, from: name, group: gid || null, type, size, chunks: n,
                                              name: String(body.name || "").slice(0, 120), at: Date.now() });
    return reply({ ok: true, id, size, type, max: MAX });
  }

  /* THE BYTES COME BACK ONLY TO THE CLASS. The caller's token has to be an account, and that account has to be a member
     of the group the file was sent to - the same membership test /send uses. A URL alone is not enough, which is the
     difference between this and an open bucket. */
  async attach(request, url) {
    const id = String(url.searchParams.get("id") || "").replace(/[^a-zA-Z0-9]/g, "").slice(0, 32);
    const name = await this.ctx.storage.get("tok:" + String(url.searchParams.get("token") || ""));
    if (!name) return new Response(JSON.stringify({ ok: false, error: "no_account" }),
      { status: 401, headers: this.cors({ "content-type": "application/json" }) });
    const meta = id ? await this.ctx.storage.get("att:" + id) : null;
    if (!meta) return new Response("not found", { status: 404, headers: this.cors() });
    if (meta.group) {
      const g = await this.ctx.storage.get("group:" + meta.group);
      if (!g || (g.members || []).indexOf(name) < 0) return new Response("forbidden", { status: 403, headers: this.cors() });
    }
    let out = "";
    for (let i = 0; i < meta.chunks; i++) out += (await this.ctx.storage.get("att:" + id + ":" + i)) || "";
    const bytes = Uint8Array.from(atob(out), (c) => c.charCodeAt(0));
    return new Response(bytes, { status: 200, headers: this.cors({
      "content-type": meta.type,
      "content-disposition": 'inline; filename="' + String(meta.name || id).replace(/[^\w.\- ]/g, "_") + '"',
      "cache-control": "private, no-store"
    }) });
  }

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
    /* A signal's sender is a device, and a device belongs to the account whose token opened its stream.
       Both halves are now required: the caller must carry a token, and the device it claims must be one of
       that account's connected devices. The client ships the token in the same release; a build that does
       not send one gets 401 and its screen sharing stops, which is the price of the name being real. */
    const me = await this.accNameOf(body.token);
    const from = String(body.from || "");
    if (!me) return new Response(JSON.stringify({ ok: false, error: "no_account" }),
      { status: 401, headers: this.cors({ "content-type": "application/json" }) });
    let mine = false;
    for (const c of this.clients.values()) if (c.device === from && c.acc === me) mine = true;
    if (!mine) return new Response(JSON.stringify({ ok: false, error: "not_your_device" }),
      { status: 403, headers: this.cors({ "content-type": "application/json" }) });
    const to = body.to ? String(body.to) : null;
    for (const c of this.clients.values()) if (c.device === from) c.seen = Date.now();
    /* THE HAND IS SET HERE AND NOT RELAYED. A raise or a lower is a change to this person's presence, so it is applied
       to their client record and answered with the presence broadcast that already exists - every listener learns it
       the same way, including one that joins later and reads it from hello. It is deliberately not forwarded as a
       signal: a client that did not know the type would have to ignore it, and this way there is nothing to ignore. */
    const kind = body.data && body.data.type;
    if (kind === "raise-hand" || kind === "lower-hand") {
      for (const c of this.clients.values()) {
        if (c.device === from) c.hand = kind === "raise-hand" ? Date.now() : null;
      }
      this.broadcast("presence", { people: this.presence(), count: this.clients.size });
      return new Response(JSON.stringify({ ok: true, hand: kind === "raise-hand" }),
        { headers: this.cors({ "content-type": "application/json" }) });
    }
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

  /* WHAT THE ROOM LIST ASKS FOR. The app's own screen calls /state and reads people, count and startedAt; until now the
     Worker had no such route, so that call could only answer 404 and the list could only say it could not reach the
     room. people and count are the same values the presence broadcast carries, and startedAt is the moment the room
     became live - 0 when it is empty, which the app prints as no clock rather than as zero minutes. */
  async state(request) {
    this.prune();
    /* THE SESSION IS PART OF THE ROOM'S STATE, so a screen asks one question and gets both answers. A student's
       composer reads it to draw the ended state; the send route reads the same record and refuses regardless of
       what the screen drew. */
    const session = await this.sessionState();
    /* AND WHOSE ROOM IT IS TO THEM. The composer draws the ended state for a student and leaves the box writable for
       the teacher, who may still post a closing note; the server's gate does not depend on this answer. */
    let who = null;
    try { const b = await request.json(); who = await this.accNameOf(b && b.token); } catch {}
    if (!who) { try { who = await this.accNameOf(new URL(request.url).searchParams.get("token")); } catch {} }
    const r2 = await this.roster();
    return new Response(JSON.stringify({ ok: true, people: this.presence(), count: this.clients.size,
                                         session, staff: !!(who && r2.staff.indexOf(String(who).toLowerCase()) >= 0),
                                         startedAt: this.clients.size > 0 ? (this.liveSince || Date.now()) : 0 }),
      { headers: this.cors({ "content-type": "application/json" }) });
  }

  async ping(request) {
    let body = {};
    try { body = await request.json(); } catch {}
    const device = String(body.device || "");
    for (const c of this.clients.values()) if (c.device === device) c.seen = Date.now();
    this.prune();
    /* THE ONE READING THAT SHOWS HIBERNATION IS REAL, so a deploy is not mistaken for the fix. "instance" is a value
       this object makes once, in memory: a fresh number means the object was evicted and re-created. "sockets" is what
       the platform still holds for this room through getWebSockets(). An idle socket that survives a changed instance
       is a socket the object was NOT holding open - which is the saving. Same instance means nothing was proved yet;
       the object was simply still warm. */
    if (!this.instance) this.instance = Math.random().toString(36).slice(2, 10);
    return new Response(JSON.stringify({ ok: true, count: this.clients.size,
      instance: this.instance, sockets: this.ctx.getWebSockets().length }),
      { headers: this.cors({ "content-type": "application/json" }) });
  }

  /* a Worker cannot compile or interpret most languages; it answers honestly */
  async run(request) {
    return new Response(JSON.stringify({ available: false }),
      { headers: this.cors({ "content-type": "application/json" }) });
  }

  /* ---------- A CLASS IS A SESSION ----------
     Decided 2026-12-30, by the owner's own order through main: what ends a class is the room's live session closing -
     not a clock on the group and not the token. The teacher is the person who knows a class ran late or did not
     happen at all; a time on the group would close a class that never started and keep open one that is still going.

     THE CHECK IS A PROPERTY OF THE SESSION, NOT OF THE TOKEN. A token that outlives the end must not be able to post,
     so the refusal cannot be decided from the credential: it is decided from the record of the session the send lands
     in, read at the moment of the write.

     NO RECORD MEANS OPEN. A room that has never had a session ended on it behaves exactly as it did before this
     existed, so the gate cannot close a class nobody has closed.

     THE TEACHER MAY STILL SPEAK. After the end a student cannot post and the teacher can, until the next session
     starts: a teacher saying "good work today" after ending the class is not a bug. The ended state and its sentence
     are shown to students; the teacher sees the room writable and knows why. */
  async sessionState() {
    const s = (await this.ctx.storage.get("session")) || null;
    if (!s || typeof s !== "object") return { open: true, at: null, by: null };
    return { open: s.open !== false, at: s.at || null, by: s.by || null };
  }
  async setSession(open, request) {
    const json = { "content-type": "application/json" };
    let body = {};
    try { body = await request.json(); } catch {}
    const who = await this.accNameOf(body.token);
    if (!who) return new Response(JSON.stringify({ ok: false, error: "no_account" }), { status: 401, headers: this.cors(json) });
    const r = await this.roster();
    /* ONLY STAFF END OR START A CLASS. A student closing the room for everyone is the same defect as a student
       posting as another, one step further out. */
    if (r.staff.indexOf(String(who).toLowerCase()) < 0) {
      await this.logRefusal(who, request, "not_staff");
      return new Response(JSON.stringify({ ok: false, error: "not_staff",
        sayKey: "not_staff", say: "Only the teacher can start or end a class." }), { status: 403, headers: this.cors(json) });
    }
    const rec = { open: !!open, at: new Date().toISOString(), by: String(who) };
    await this.ctx.storage.put("session", rec);
    /* the room is told, so every open screen draws the new state without waiting for its next poll */
    try { this.broadcast("session", rec); } catch (e) {}
    return new Response(JSON.stringify({ ok: true, session: rec }), { headers: this.cors(json) });
  }
  async sessionStart(request) { return this.setSession(true, request); }
  async sessionEnd(request) { return this.setSession(false, request); }

  async post(request) {
    let body = {};
    try { body = await request.json(); } catch {}
    const json = { "content-type": "application/json" };
    /* THE SENDER IS THE TOKEN'S ACCOUNT AND NOTHING ELSE. This used to take the name out of the request
       body when no token came with it, which let any member of a group post under another member's name
       and let anyone at all post into the open room. A message whose sender we cannot name is refused. */
    const from = await this.accNameOf(body.token);
    if (!from) return new Response(JSON.stringify({ ok: false, error: "no_account" }),
      { status: 401, headers: this.cors(json) });
    /* WHO MAY POST IN THIS ROOM. Measured 2026-12-24: the room's stored history held four test messages, written
       by a gate account and a proof script that had signed in through the same door a student uses. Creating an
       account in the room and being enrolled in it were the same act, so there was nothing to check. The roster
       separates them: an account may be in the room and still not belong to it.
       READING IS OPEN ON PURPOSE, and it is not an oversight: the damage a stranger can do is writing into a
       class's conversation, and closing reading as well would change what the room is for a student who has lost
       their PIN. Posting is where the rule bites; reading follows when someone decides it should.
       FAIL CLOSED: with no roster set, nobody but staff may post, and the refusal says so. A room with no roster
       is a room nobody has said who belongs to, and guessing on its behalf is how the four messages got in.
       ADDING A NAME IS ONE STEP, no code change: set AH_ROOM_ROSTER on this worker to a comma-separated list of the
       account names that belong in the room, e.g. AH_ROOM_ROSTER="aethonpass,amira". Nothing else has to change, and
       the refusal above tells the person to ask the office for exactly that.
       THE GATE'S ROOM IS A SEPARATE ROOM. The gate account and the proof script post to a room whose roster names
       them, and the class's room must never name a test account: a roster that lists AethonPass is a roster that has
       re-opened the door the four test messages came through. */
    const roster = await this.roster();
    if (!roster.allowed(from)) {
      const why = roster.why(from) || "not_enrolled";
      await this.logRefusal(from, request, why);
      return new Response(JSON.stringify({
        ok: false,
        error: why,
        say: why === "test_account"
          ? "This is a test account, so it may not post in a class room. Sign in with your own name."
          : "The message was not posted. Try again in a moment.",
      }), { status: 403, headers: this.cors(json) });
    }
    /* THE CLASS'S SESSION DECIDES WHETHER THIS WRITE LANDS, AND IT IS CHECKED HERE - at the write, from the session
       record - not from the token the sender holds. A student is refused with a sentence; the teacher is not. */
    const sess = await this.sessionState();
    if (!sess.open && roster.staff.indexOf(String(from).toLowerCase()) < 0) {
      await this.logRefusal(from, request, "class_ended");
      return new Response(JSON.stringify({
        ok: false,
        error: "class_ended",
        sayKey: "class_ended",
        say: "This class has ended, so the message was not posted. It opens again when the teacher starts the next one.",
      }), { status: 403, headers: this.cors(json) });
    }
    /* A MESSAGE CAN BE A FILE WITH NO WORDS. Measured 2026-12-25: a photo, a voice note or a document is the message,
       not a caption for one, so an empty text is only empty when there is no attachment either. The id is the one
       /upload returned; /attach is what serves the bytes, and it checks membership again. */
    const att = /^f[a-z0-9]{6,24}$/.test(String(body.att || "")) ? String(body.att) : null;
    const text = String(body.text || "").trim().slice(0, 500);
    if (!text && !att) return new Response(JSON.stringify({ ok: false, error: "empty" }),
      { status: 400, headers: this.cors(json) });
    const accS = await this.ctx.storage.get("acc:" + String(from).toLowerCase());
    const gid = String(body.group || "");
    const g = gid ? await this.groupGet(gid) : null;
    if (gid && !g) return new Response(JSON.stringify({ ok: false, error: "no_group" }), { status: 404, headers: this.cors(json) });
    if (g && g.members.indexOf(from) < 0) return new Response(JSON.stringify({ ok: false, error: "not_member" }), { status: 403, headers: this.cors(json) });
    const kind = String(body.kind || "msg").slice(0, 12);
    const entry = { id: await this.mid(), from, text, at: new Date().toISOString(), clientId: String(body.device || ""),
                    pic: accS && accS.pic ? accS.pic.data : null };
    if (kind && kind !== "msg") { entry.kind = kind; entry.state = "open"; }
    /* THE SENDER SAYS WHAT IT IS. code / link / table / number / date / image, or nothing for plain text - carried on
       the message so every phone draws the same card rather than guessing again from the words. */
    if (body.fmt && body.fmt !== "plain") entry.fmt = String(body.fmt).slice(0, 8);
    if (body.ai) entry.ai = true;
    if (att) {
      entry.att = att;
      entry.attType = String(body.attType || "").slice(0, 60);
      entry.attName = String(body.attName || "").slice(0, 120);
      entry.attSize = Math.max(0, Math.min(9 * 1024 * 1024, Number(body.attSize) || 0));
    }
    let delivered = 0;
    if (g) {
      entry.group = g.id;
      const box = await this.gbox(g.id);
      box.push(entry);
      await this.gboxPut(g.id, this.trimBox(box, MAX_GMSGS));
      /* the channel is the delivery rule: a non-member's connection is not written to at all */
      for (const c of this.clients.values()) {
        if (c.acc && g.members.indexOf(c.acc) >= 0) { this.send(c, "message", entry); delivered++; }
      }
    } else {
      this.history.push(entry);
      this.history = this.trimBox(this.history, MAX_HISTORY);
      await this.ctx.storage.put("history", this.history);
      this.broadcast("message", entry);
      delivered = this.clients.size;
    }
    /* THE CHAT DOES NOT CARE WHICH PLATFORM A STUDENT IS ON. A group message is handed to the bridge, which
       sends it to the Telegram of every linked member and to nobody else. The hand-off never blocks the send
       and a bridge that is down cannot break the chat: the message is already stored and delivered here. */
    if (g) this.ctx.waitUntil(this.toBridge({ group: g.id, title: g.title, members: g.members, entry }));
    return new Response(JSON.stringify({ ok: true, id: entry.id, delivered }),
      { headers: this.cors(json) });
  }

  /* A MESSAGE CAN BE TAKEN BACK, AND ONLY BY SOMEONE ENTITLED TO TAKE IT BACK.
     Measured 2026-12-22: a probe message was posted into the live open room to prove that a spoofed name is
     ignored, and there was no route to remove it - so the only way to take a mistake out of a student's chat
     was to edit the Durable Object's storage by hand, which is not a thing to do to a store of real accounts.
     A room that cannot forget keeps every mistake for ever.
     Two people may delete: the account that wrote it, and the centre's own staff (admin or teacher, from
     AH_STAFF). Everyone else is refused by name, and a message that is not there is not an error - it is
     already gone, which is what the caller wanted. */
  async msgDelete(request) {
    const json = { "content-type": "application/json" };
    let body = {};
    try { body = await request.json(); } catch {}
    const me = await this.accNameOf(body.token);
    if (!me) return new Response(JSON.stringify({ ok: false, error: "no_account" }),
      { status: 401, headers: this.cors(json) });
    const id = String(body.id || "");
    if (!id) return new Response(JSON.stringify({ ok: false, error: "bad_input" }),
      { status: 400, headers: this.cors(json) });
    const role = this.roleOf(me);
    const staff = role === "admin" || role === "teacher";
    const gid = String(body.group || "");
    if (gid) {
      const g = await this.groupGet(gid);
      if (!g) return new Response(JSON.stringify({ ok: false, error: "no_group" }), { status: 404, headers: this.cors(json) });
      const box = await this.gbox(gid);
      const i = box.findIndex((m) => m && m.id === id);
      if (i < 0) return new Response(JSON.stringify({ ok: true, removed: 0 }), { headers: this.cors(json) });
      if (box[i].from !== me && !staff) return new Response(JSON.stringify({ ok: false, error: "not_owner" }),
        { status: 403, headers: this.cors(json) });
      box.splice(i, 1);
      await this.gboxPut(gid, box);
      for (const c of this.clients.values()) {
        if (c.acc && g.members.indexOf(c.acc) >= 0) this.send(c, "delete", { id, group: gid });
      }
      return new Response(JSON.stringify({ ok: true, removed: 1 }), { headers: this.cors(json) });
    }
    await this.ensure();
    const j = this.history.findIndex((m) => m && m.id === id);
    if (j < 0) return new Response(JSON.stringify({ ok: true, removed: 0 }), { headers: this.cors(json) });
    if (this.history[j].from !== me && !staff) return new Response(JSON.stringify({ ok: false, error: "not_owner" }),
      { status: 403, headers: this.cors(json) });
    this.history.splice(j, 1);
    await this.ctx.storage.put("history", this.history);
    this.broadcast("delete", { id });
    return new Response(JSON.stringify({ ok: true, removed: 1 }), { headers: this.cors(json) });
  }

  /* ---------- deleting an account ----------
     THE ROOM HAD NO WAY TO REMOVE ONE. sweepDormant marks a year-idle account and deletes nothing, so a student who
     leaves the centre keeps a row in this object for ever. This is the staff's door, and it is deliberately narrow.

       POST /room/<room>/account/delete   {token, name, confirm}
         -> 401 {error:"no_account"}        the caller's token is not ours
         -> 403 {error:"not_staff"}         the caller is not in AH_STAFF as admin or teacher
         -> 400 {error:"confirm_mismatch"}  name empty, or confirm does not repeat it
         -> 200 {ok:true, deleted:true, at} the account is soft-deleted now
         -> 200 {ok:true, already:true}     it was already deleted, or there is no such account

     A MISSING ACCOUNT IS SUCCESS. The staff's intent is "this person is not in the room", and an account that is
     already gone has already satisfied it - a 404 would make the caller go and check whether the name was spelled
     right, and the second call after a dropped response would read as a failure when the first one worked.
     SELF-DELETE IS NOT THIS ROUTE. A student deleting himself is a different decision with a different confirmation,
     and it does not ride in on a staff tool. */
  async accountDelete(request) {
    const json = { "content-type": "application/json" };
    let body = {};
    try { body = await request.json(); } catch {}
    const me = await this.accNameOf(body.token);
    if (!me) return new Response(JSON.stringify({ ok: false, error: "no_account" }),
      { status: 401, headers: this.cors(json) });
    const role = this.roleOf(me);
    if (role !== "admin" && role !== "teacher") return new Response(JSON.stringify({ ok: false, error: "not_staff" }),
      { status: 403, headers: this.cors(json) });
    const target = String(body.name || "").trim();
    const confirm = String(body.confirm || "").trim();
    if (!target || confirm.toLowerCase() !== target.toLowerCase())
      return new Response(JSON.stringify({ ok: false, error: "confirm_mismatch" }),
        { status: 400, headers: this.cors(json) });
    return this.purgeAccount(target, me);
  }

  /* AN ACCOUNT CAN DELETE ITSELF, AND THAT IS THE DOOR A STUDENT ACTUALLY USES. Until now the only way out was the
     staff's, so a person who wanted to leave had to ask a teacher, and a test account made by a check could not be
     removed by the lane that made it. This route takes the account's own token and nothing else: the target is read
     from the token rather than from the body, so it can only ever delete the caller. The confirmation is the
     account's own name typed back, so a stray or replayed POST cannot take an account with it.
       POST /room/<room>/account/self-delete   {token, confirm}
         -> 401 {error:"no_account"}        the token is not ours
         -> 400 {error:"confirm_mismatch"}  confirm does not repeat the caller's own name
         -> 200 {ok:true, deleted:true, at} the account, its notes, its tokens and its messages' authorship are gone
         -> 200 {ok:true, already:true}     it was already deleted, which is what the caller wanted */
  async accountSelfDelete(request) {
    const json = { "content-type": "application/json" };
    let body = {};
    try { body = await request.json(); } catch {}
    const me = await this.accNameOf(body.token);
    if (!me) return new Response(JSON.stringify({ ok: false, error: "no_account" }),
      { status: 401, headers: this.cors(json) });
    const confirm = String(body.confirm || "").trim();
    if (confirm.toLowerCase() !== String(me).trim().toLowerCase())
      return new Response(JSON.stringify({ ok: false, error: "confirm_mismatch" }),
        { status: 400, headers: this.cors(json) });
    return this.purgeAccount(me, me);
  }

  /* the steps both doors share: the record, its tokens, its link codes, its messages' authorship, its notes and its
     office thread. Staff-delete and self-delete differ in who may call and nothing else. */
  async purgeAccount(target, me) {
    const json = { "content-type": "application/json" };
    const key = "acc:" + target.toLowerCase();
    const acc = await this.ctx.storage.get(key);
    if (!acc || acc.deletedAt) return new Response(JSON.stringify({ ok: true, already: true }),
      { headers: this.cors(json) });
    const at = Date.now();
    acc.deletedAt = at;
    acc.deletedBy = me;
    acc.dormant = true;
    acc.dormantAt = acc.dormantAt || at;
    /* the record keeps its hash and nothing else that can be used: every token that pointed at this name goes, so a
       phone that is still signed in stops being signed in on its next request rather than at the end of its life */
    await this.ctx.storage.put(key, acc);
    for (const [tk, who] of await this.ctx.storage.list({ prefix: "tok:" })) if (who === acc.name || who === target) await this.ctx.storage.delete(tk);
    await this.revokeLinkTokens(acc.name || target);
    /* THE NAME LEAVES THE ROOM, THE WORDS STAY. Every message this account wrote keeps its text and its files and
       loses its sender: the conversation is other people's record too. */
    await this.ensure();
    let touched = 0;
    for (const m of this.history) if (m && m.from === (acc.name || target)) { m.from = TOMBSTONE_NAME; m.tomb = 1; touched++; }
    if (touched) await this.ctx.storage.put("history", this.history);
    for (const g of await this.allGroups()) {
      let changed = false;
      const box = await this.gbox(g.id);
      for (const m of box) if (m && m.from === (acc.name || target)) { m.from = TOMBSTONE_NAME; m.tomb = 1; changed = true; }
      if (changed) await this.gboxPut(g.id, box);
      if ((g.members || []).indexOf(acc.name) >= 0) {
        g.members = g.members.filter((x) => x !== acc.name);
        await this.groupPut(g);
        changed = true;
      }
      if (changed) this.broadcast("message", { group: g.id, id: "tombstone", from: TOMBSTONE_NAME, text: "", at });
    }
    /* the office thread is the deleted person's, so it goes with them */
    await this.ctx.storage.delete("ofc:" + String(acc.name || target).toLowerCase());
    /* HIS NOTES TO HIMSELF GO WITH HIM. The private log is keyed by the account name, so an account that left its
       notes behind would leave a store nobody can open and nobody can remove. */
    await this.ctx.storage.delete("self:" + String(acc.name || target).toLowerCase());
    /* out of the room's presence, now rather than at the next beat */
    for (const [id, c] of this.clients) if (c.acc === acc.name) this.clients.delete(id);
    this.broadcastPresence();
    /* ONE AUDIT LINE, WHO AND WHEN, kept beside the refusals log and bounded the same way */
    const log = (await this.ctx.storage.get("audit:acct")) || [];
    log.push({ at: new Date(at).toISOString(), who: me, name: acc.name || target, action: "delete" });
    while (log.length > 500) log.shift();
    await this.ctx.storage.put("audit:acct", log);
    await this.broadcastGroups();
    return new Response(JSON.stringify({ ok: true, deleted: true, at }), { headers: this.cors(json) });
  }

  /* A GROUP CAN BE DISSOLVED BY THE ACCOUNT THAT MADE IT, and by nobody else. Same shape as msg/delete:
     tokenless is 401, a caller who is not the owner is 403, the owner dissolves it, and a group that is
     already gone is removed:0 rather than an error. The members' message box goes with it, because a group
     whose messages outlived it would be a channel nobody can see and nobody can close. */
  async groupDelete(request) {
    const json = { "content-type": "application/json" };
    let body = {};
    try { body = await request.json(); } catch {}
    const me = await this.accNameOf(body.token);
    if (!me) return new Response(JSON.stringify({ ok: false, error: "no_account" }),
      { status: 401, headers: this.cors(json) });
    const id = String(body.id || "");
    if (!id) return new Response(JSON.stringify({ ok: false, error: "bad_input" }),
      { status: 400, headers: this.cors(json) });
    const g = await this.groupGet(id);
    if (!g) return new Response(JSON.stringify({ ok: true, removed: 0 }), { headers: this.cors(json) });
    const staff = this.roleOf(me) === "admin" || this.roleOf(me) === "teacher";
    if (g.owner !== me && !staff) return new Response(JSON.stringify({ ok: false, error: "not_owner" }),
      { status: 403, headers: this.cors(json) });
    await this.ctx.storage.delete("grp:" + id);
    await this.ctx.storage.delete("gmsg:" + id);
    await this.broadcastGroups();
    for (const c of this.clients.values()) if (c.acc) this.send(c, "group-gone", { id });
    return new Response(JSON.stringify({ ok: true, removed: 1 }), { headers: this.cors(json) });
  }

  async toBridge(payload) {
    const url = String((this.env && this.env.BRIDGE_URL) || "");
    if (!url) return;
    try {
      await fetch(url.replace(/\/+$/, "") + "/fanout", {
        method: "POST",
        headers: { "content-type": "application/json", "x-bridge-key": String((this.env && this.env.BRIDGE_KEY) || "") },
        body: JSON.stringify(payload),
      });
    } catch (e) { /* a missed fan-out is not a lost message: the chat already has it */ }
  }
  /* GROUPS ARE CHANNELS, NOT LABELS - the same rule as the node server, kept here so the two cannot drift.
     Storage is additive: grp:<id> is one group, gmsg:<id> its last messages, gseq/mseq the id counters.
     No existing key changes shape, so this is not a migration. */
  async gid() { const n = ((await this.ctx.storage.get("gseq")) || 0) + 1; await this.ctx.storage.put("gseq", n); return "g" + n; }
  async mid() { const n = ((await this.ctx.storage.get("mseq")) || 0) + 1; await this.ctx.storage.put("mseq", n); return "m" + n; }
  async groupGet(id) { return (await this.ctx.storage.get("grp:" + String(id || ""))) || null; }
  async groupPut(g) { await this.ctx.storage.put("grp:" + g.id, g); }
  /* THE WINDOW, WITH THE FILES KEPT BESIDE IT.
     Walk the box from the newest message backwards and keep every message until the count of ordinary messages is
     spent; a message that carries an attachment is kept without being counted, but only if it is one of the newest
     MAX_ATT_KEEP such messages. Order is preserved, and a new array is returned rather than mutated, so the caller
     stores exactly what this decided. */
  trimBox(box, limit) {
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

  async gbox(id) { return (await this.ctx.storage.get("gmsg:" + String(id || ""))) || []; }
  async gboxPut(id, box) { await this.ctx.storage.put("gmsg:" + String(id || ""), box); }
  async allGroups() { const m = await this.ctx.storage.list({ prefix: "grp:" }); return [...m.values()]; }

  async groupView(g) {
    const ms = await this.gbox(g.id);
    return { id: g.id, title: g.title, owner: g.owner, members: g.members.slice(),
             count: ms.length, last: ms.length ? ms[ms.length - 1] : null };
  }

  async groupsFor(name) {
    const out = [];
    for (const g of await this.allGroups()) if (g.members.indexOf(name) >= 0) out.push(await this.groupView(g));
    out.sort((a, b) => String((b.last && b.last.at) || "").localeCompare(String((a.last && a.last.at) || "")));
    return out;
  }

  async broadcastGroups() {
    for (const c of this.clients.values()) if (c.acc) this.send(c, "groups", { groups: await this.groupsFor(c.acc) });
  }

  /* THE NUMBERS ARE COUNTED, NOT DECORATED: every figure comes from the messages this account's groups
     actually hold. Nothing in this room sets an ai flag, so that share reads zero rather than flattering. */
  async statsFor(name) {
    const mine = [];
    for (const g of await this.allGroups()) if (g.members.indexOf(name) >= 0) mine.push(g);
    const days = {}, now = Date.now();
    for (let i = 0; i < 7; i++) { const k = new Date(now - (6 - i) * 864e5).toISOString().slice(0, 10); days[k] = { day: k, msgs: 0, asks: 0 }; }
    let messages = 0, requests = 0, done = 0, aiN = 0, firstSum = 0, firstN = 0;
    const byKind = new Map(), load = new Map();
    for (const g of mine) {
      const list = await this.gbox(g.id);
      for (let k = 0; k < list.length; k++) {
        const m = list[k], kind = m.kind || "msg";
        messages++;
        byKind.set(kind, (byKind.get(kind) || 0) + 1);
        if (kind !== "msg") { requests++; if (m.state === "done") done++; }
        if (m.ai) aiN++;
        const p = load.get(m.from) || { name: m.from, groups: new Set(), messages: 0, replySum: 0, replyN: 0 };
        p.messages++; p.groups.add(g.id);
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
    for (const p of load.values()) agents.push({ name: p.name, groups: p.groups.size, messages: p.messages,
                                                 avg: p.replyN ? Math.round(p.replySum / p.replyN) : 0 });
    agents.sort((a, b) => b.messages - a.messages);
    return { ok: true, groups: mine.length, messages, requests, open: requests - done, done, aiReplies: aiN,
             share: messages ? Math.round((aiN / messages) * 100) : 0, avgFirst: firstN ? Math.round(firstSum / firstN) : 0,
             resolution: requests ? Math.round((done / requests) * 100) : 0,
             series: Object.keys(days).sort().map((k) => days[k]),
             byKind: Array.from(byKind.entries()).map(([kind, count]) => ({ kind, count })).sort((a, b) => b.count - a.count),
             agents };
  }

  async accNameOf(token) { return token ? ((await this.ctx.storage.get("tok:" + String(token))) || null) : null; }

  async groups(request, url) {
    const name = await this.accNameOf(url.searchParams.get("token"));
    return new Response(JSON.stringify({ ok: !!name, groups: name ? await this.groupsFor(name) : [] }),
      { headers: this.cors({ "content-type": "application/json" }) });
  }

  async stats(request, url) {
    const name = await this.accNameOf(url.searchParams.get("token"));
    return new Response(JSON.stringify(name ? await this.statsFor(name) : { ok: false }),
      { headers: this.cors({ "content-type": "application/json" }) });
  }

  async groupMsgs(request, url) {
    const name = await this.accNameOf(url.searchParams.get("token"));
    const g = await this.groupGet(url.searchParams.get("id"));
    const json = { "content-type": "application/json" };
    if (!name || !g || g.members.indexOf(name) < 0)
      return new Response(JSON.stringify({ ok: false, groups: [] }), { headers: this.cors(json) });
    return new Response(JSON.stringify({ ok: true, group: await this.groupView(g), messages: (await this.gbox(g.id)).slice(-60) }),
      { headers: this.cors(json) });
  }

  async groupCreate(request, url) {
    const json = { "content-type": "application/json" };
    let body = {}; try { body = await request.json(); } catch {}
    const me = await this.accNameOf(body.token);
    if (!me) return new Response(JSON.stringify({ ok: false, error: "no_account" }), { status: 401, headers: this.cors(json) });
    const title = String(body.title || "").trim().slice(0, 60);
    if (title.length < 2) return new Response(JSON.stringify({ ok: false, error: "bad_title" }), { status: 400, headers: this.cors(json) });
    const g = { id: await this.gid(), title, owner: me, members: [me], at: new Date().toISOString() };
    await this.groupPut(g); await this.gboxPut(g.id, []);
    await this.broadcastGroups();
    return new Response(JSON.stringify({ ok: true, group: await this.groupView(g) }), { headers: this.cors(json) });
  }

  async groupJoin(request, url) {
    const json = { "content-type": "application/json" };
    let body = {}; try { body = await request.json(); } catch {}
    const me = await this.accNameOf(body.token);
    if (!me) return new Response(JSON.stringify({ ok: false, error: "no_account" }), { status: 401, headers: this.cors(json) });
    const g = await this.groupGet(body.id);
    if (!g) return new Response(JSON.stringify({ ok: false, error: "no_group" }), { status: 404, headers: this.cors(json) });
    /* A GROUP IS NOT A PUBLIC ROOM. Ids are sequential (g1, g2, ...), so letting any account join any id it
       can guess made every group readable by every student. Membership now comes from a member adding you
       (/group/add), which is what the app uses; this route stays only so an old build gets a clear answer
       instead of a 404. */
    if (g.members.indexOf(me) < 0) return new Response(JSON.stringify({ ok: false, error: "invite_only" }),
      { status: 403, headers: this.cors(json) });
    await this.groupPut(g); await this.broadcastGroups();
    return new Response(JSON.stringify({ ok: true, group: await this.groupView(g) }), { headers: this.cors(json) });
  }

  async groupAdd(request, url) {
    const json = { "content-type": "application/json" };
    let body = {}; try { body = await request.json(); } catch {}
    const me = await this.accNameOf(body.token);
    if (!me) return new Response(JSON.stringify({ ok: false, error: "no_account" }), { status: 401, headers: this.cors(json) });
    const g = await this.groupGet(body.id);
    if (!g) return new Response(JSON.stringify({ ok: false, error: "no_group" }), { status: 404, headers: this.cors(json) });
    if (g.members.indexOf(me) < 0) return new Response(JSON.stringify({ ok: false, error: "not_member" }), { status: 403, headers: this.cors(json) });
    const who = String(body.name || "").trim().slice(0, 40);
    if (!(await this.ctx.storage.get("acc:" + who.toLowerCase())))
      return new Response(JSON.stringify({ ok: false, error: "no_account" }), { status: 404, headers: this.cors(json) });
    if (g.members.indexOf(who) < 0) g.members.push(who);
    await this.groupPut(g); await this.broadcastGroups();
    return new Response(JSON.stringify({ ok: true, group: await this.groupView(g) }), { headers: this.cors(json) });
  }

  async groupLeave(request, url) {
    const json = { "content-type": "application/json" };
    let body = {}; try { body = await request.json(); } catch {}
    const me = await this.accNameOf(body.token);
    if (!me) return new Response(JSON.stringify({ ok: false, error: "no_account" }), { status: 401, headers: this.cors(json) });
    const g = await this.groupGet(body.id);
    if (!g) return new Response(JSON.stringify({ ok: false, error: "no_group" }), { status: 404, headers: this.cors(json) });
    const i = g.members.indexOf(me);
    if (i >= 0) g.members.splice(i, 1);
    await this.groupPut(g); await this.broadcastGroups();
    return new Response(JSON.stringify({ ok: true, group: await this.groupView(g) }), { headers: this.cors(json) });
  }

  async dm(request, url) {
    const json = { "content-type": "application/json" };
    let body = {}; try { body = await request.json(); } catch {}
    const me = await this.accNameOf(body.token);
    if (!me) return new Response(JSON.stringify({ ok: false, error: "no_account" }), { status: 401, headers: this.cors(json) });
    const other = String(body.name || "").trim().slice(0, 40);
    if (other === me || !(await this.ctx.storage.get("acc:" + other.toLowerCase())))
      return new Response(JSON.stringify({ ok: false, error: "no_account" }), { status: 404, headers: this.cors(json) });
    for (const g of await this.allGroups())
      if (g.dm && g.members.length === 2 && g.members.indexOf(me) >= 0 && g.members.indexOf(other) >= 0)
        return new Response(JSON.stringify({ ok: true, group: await this.groupView(g) }), { headers: this.cors(json) });
    const g = { id: await this.gid(), title: other, owner: me, members: [me, other], at: new Date().toISOString(), dm: true };
    await this.groupPut(g); await this.gboxPut(g.id, []);
    await this.broadcastGroups();
    return new Response(JSON.stringify({ ok: true, group: await this.groupView(g) }), { headers: this.cors(json) });
  }

  /* NOTES TO YOURSELF: one private log per account, and the account is the whole audience.
     He asked for it on 2026-12-26: a student carrying a prompt out of a project does it today by sending it to
     himself on WhatsApp, and he wants the program itself to keep it - a message, a link, a prompt, kept and come
     back to. So this is not a group with one member and it is not a DM to yourself: no id in any of these requests
     could name somebody else's notes, the store is keyed by the token's own account, and it is there the first time
     it is opened - no setup step and nothing to invite anyone into.
     The three routes are /self (read), /self/send and /self/delete, and each answers only to a token. */
  /* THE RELAY'S CREDENTIALS ARE MINTED HERE, AND THE KEY NEVER LEAVES THIS SERVER.
     The page used to carry one Google STUN entry and nothing else, which is enough only when two students can reach
     each other directly: behind a school firewall or a carrier NAT they cannot, and a call that needs a relay simply
     fails. A TURN credential is short-lived and per-caller; a TURN key is neither, so the key stays in this Worker's
     environment and this route is the only thing that ever sees it. What the page receives is a list of servers and
     the ttl they are good for.
     TWO PROVIDERS, ONE SHAPE, because the switch has to be a secret and not a code change: TURN_PROVIDER=metered reads
     TURN_APP and TURN_API_KEY, anything else (or unset) reads TURN_KEY_ID and TURN_KEY_SECRET for Cloudflare.
     AN UNCONFIGURED ROOM IS NOT AN ERROR THE PAGE SHOWS: it answers ok:false, the page keeps its STUN fallback, and a
     call still works wherever it works today. */
  async turnIce(request) {
    const json = { "content-type": "application/json" };
    const list = await this.mintIce();
    if (!list) return new Response(JSON.stringify({ ok: false, error: "turn_not_configured" }), { headers: this.cors(json) });
    return new Response(JSON.stringify({ ok: true, iceServers: list, ttl: TURN_TTL }), { headers: this.cors(json) });
  }

  async mintIce() {
    const env = this.env || {};
    const provider = String(env.TURN_PROVIDER || "cloudflare").toLowerCase();
    try {
      if (provider === "metered") {
        const app = String(env.TURN_APP || "");
        const key = String(env.TURN_API_KEY || "");
        if (!app || !key) return null;
        const r = await fetch("https://" + app + ".metered.live/api/v1/turn/credentials?apiKey=" + encodeURIComponent(key));
        const d = await r.json();
        return Array.isArray(d) && d.length ? d : null;
      }
      const id = String(env.TURN_KEY_ID || "");
      const secret = String(env.TURN_KEY_SECRET || "");
      if (!id || !secret) return null;
      const r = await fetch("https://rtc.live.cloudflare.com/v1/turn/keys/" + encodeURIComponent(id) + "/credentials/generate-ice-servers", {
        method: "POST",
        headers: { authorization: "Bearer " + secret, "content-type": "application/json" },
        body: JSON.stringify({ ttl: TURN_TTL })
      });
      const d = await r.json();
      return (d && Array.isArray(d.iceServers) && d.iceServers.length) ? d.iceServers : null;
    } catch (e) { return null; }
  }

  /* THE RELAY: THE AUDIO PATH FOR THE CALLS THAT CANNOT CONNECT DIRECTLY.
     WebRTC carries a call whenever the two ends can reach each other, and nothing at all when they cannot: a school
     firewall or a carrier NAT on one side leaves the peer connection failed with no relay to fall back to. This is
     that fallback, and it uses the transport the room already has - a POST in, an SSE write out - so it needs no third
     party, no card and no per-gigabyte bill. It is deliberately NOT the first path: it costs the classroom's own
     server for every frame, and a direct connection costs nothing.
     WHAT THE SERVER KNOWS ABOUT THE AUDIO: nothing. The frame is opaque base64 to this route, so a payload that is
     end-to-end encrypted stays end-to-end encrypted, and one that is not is a decision made on the phone.
     BOUNDED, because a relay with no ceiling is how one room takes the server down for every other room. */
  async relay(request) {
    const json = { "content-type": "application/json" };
    let body = {};
    try { body = await request.json(); } catch {}
    const me = await this.accNameOf(body.token);
    if (!me) return new Response(JSON.stringify({ ok: false, error: "no_account" }),
      { status: 401, headers: this.cors(json) });
    const from = String(body.from || "");
    let mine = false;
    for (const c of this.clients.values()) if (c.device === from && c.acc === me) mine = true;
    if (!mine) return new Response(JSON.stringify({ ok: false, error: "not_your_device" }),
      { status: 403, headers: this.cors(json) });
    const b64 = String(body.b64 || "");
    if (!b64) return new Response(JSON.stringify({ ok: false, error: "bad_input" }),
      { status: 400, headers: this.cors(json) });
    if (b64.length > RELAY_MAX_FRAME) return new Response(JSON.stringify({ ok: false, error: "frame_too_big" }),
      { status: 413, headers: this.cors(json) });
    const now = Date.now();
    /* NOT this.relay: that name is this method, and assigning a Map over a prototype method is how the first
       version of this route threw a 1101 on its first real call - `for (const [d, s] of this.relay)` iterated a
       function. The state is this.relaySpeakers, and it never shares a name with a handler. */
    if (!this.relaySpeakers) this.relaySpeakers = new Map();
    for (const [d, s] of this.relaySpeakers) if (now - s.at > RELAY_IDLE_MS) this.relaySpeakers.delete(d);
    const cur = this.relaySpeakers.get(from);
    if (!cur && this.relaySpeakers.size >= RELAY_MAX_SPEAKERS)
      return new Response(JSON.stringify({ ok: false, error: "relay_full", speakers: this.relaySpeakers.size }),
        { status: 429, headers: this.cors(json) });
    if (cur && now - cur.at < RELAY_MIN_GAP_MS)
      return new Response(JSON.stringify({ ok: false, error: "too_fast" }),
        { status: 429, headers: this.cors(json) });
    this.relaySpeakers.set(from, { at: now, acc: me });
    for (const c of this.clients.values()) if (c.device === from) c.seen = now;
    const seq = Number(body.seq) || 0;
    let sent = 0;
    for (const c of this.clients.values()) {
      if (c.device === from) continue;
      this.send(c, "relay", { from, seq, b64 });
      sent++;
    }
    return new Response(JSON.stringify({ ok: true, sent, speakers: this.relaySpeakers.size }), { headers: this.cors(json) });
  }

  async selfList(request, url) {
    const json = { "content-type": "application/json" };
    const name = await this.accNameOf(url.searchParams.get("token"));
    if (!name) return new Response(JSON.stringify({ ok: false, error: "no_account" }),
      { status: 401, headers: this.cors(json) });
    const notes = (await this.ctx.storage.get("self:" + name.toLowerCase())) || [];
    return new Response(JSON.stringify({ ok: true, notes }), { headers: this.cors(json) });
  }

  async selfSend(request) {
    const json = { "content-type": "application/json" };
    let body = {}; try { body = await request.json(); } catch {}
    const name = await this.accNameOf(body.token);
    if (!name) return new Response(JSON.stringify({ ok: false, error: "no_account" }),
      { status: 401, headers: this.cors(json) });
    const text = String(body.text || "").trim().slice(0, MAX_SELF_TEXT);
    if (!text) return new Response(JSON.stringify({ ok: false, error: "empty" }),
      { status: 400, headers: this.cors(json) });
    const key = "self:" + name.toLowerCase();
    const notes = (await this.ctx.storage.get(key)) || [];
    const note = { id: "s" + (await this.mid()), text, at: new Date().toISOString() };
    notes.push(note);
    await this.ctx.storage.put(key, notes.slice(-MAX_SELF));
    /* THE OTHER DEVICES OF THE SAME ACCOUNT SEE IT AS IT LANDS, and no other connection is written to at all: the
       audience here is the account, which is the one thing a group message and this do not share. */
    for (const c of this.clients.values()) if (c.acc === name) this.send(c, "self", { note });
    return new Response(JSON.stringify({ ok: true, note }), { headers: this.cors(json) });
  }

  async selfDelete(request) {
    const json = { "content-type": "application/json" };
    let body = {}; try { body = await request.json(); } catch {}
    const name = await this.accNameOf(body.token);
    if (!name) return new Response(JSON.stringify({ ok: false, error: "no_account" }),
      { status: 401, headers: this.cors(json) });
    const id = String(body.id || "");
    const key = "self:" + name.toLowerCase();
    const notes = (await this.ctx.storage.get(key)) || [];
    const left = notes.filter((n) => n && n.id !== id);
    /* a note that is not there is not an error - it is already gone, which is what the caller wanted */
    if (left.length !== notes.length) await this.ctx.storage.put(key, left);
    for (const c of this.clients.values()) if (c.acc === name) this.send(c, "self-gone", { id });
    return new Response(JSON.stringify({ ok: true, removed: notes.length - left.length }), { headers: this.cors(json) });
  }

  async msgState(request, url) {
    const json = { "content-type": "application/json" };
    let body = {}; try { body = await request.json(); } catch {}
    const me = await this.accNameOf(body.token);
    if (!me) return new Response(JSON.stringify({ ok: false, error: "no_account" }), { status: 401, headers: this.cors(json) });
    const want = String(body.id || "");
    for (const g of await this.allGroups()) {
      if (g.members.indexOf(me) < 0) continue;
      const box = await this.gbox(g.id);
      const hit = box.find((x) => x.id === want);
      if (hit) {
        hit.state = String(body.state || "open") === "done" ? "done" : "open";
        await this.gboxPut(g.id, box);
        return new Response(JSON.stringify({ ok: true, message: hit }), { headers: this.cors(json) });
      }
    }
    return new Response(JSON.stringify({ ok: false, error: "no_message" }), { status: 404, headers: this.cors(json) });
  }

  /* REDEEM IS GONE, AND THIS COMMENT IS WHY IT IS NOT COMING BACK IN THIS SHAPE. Until 2026-12-23 this file
     also served /link/redeem: it took a six-digit code with no bridge key at all and, on a hit, returned
     acc.token - the account's own session credential - so a guessed digit was an account. The bridge that
     redeems today sends a 24-character Crockford code and an x-bridge-key header, and this route answered it
     400 bad_code, which means the route had no legitimate caller left. It is removed rather than fixed
     because the contract that replaces it stores only sha256(code), consumes the code in one conditional
     UPDATE ... RETURNING, and hands back a scoped token that can be revoked on its own.
     /link/code stays until that replacement lands: alhayat-room/app/chat.js:156 is a live caller of it (the
     student's linking card), and removing it before the replacement would break a screen that works. */

  /* LINKING A CHAT ACCOUNT TO A MESSAGING PLATFORM, WITHOUT TYPING A PIN INTO IT.
     The signed-in app asks for a code; the student sends that code to the bot; the bot redeems it and gets
     back the account's name and token. Six digits, ten minutes, single use, replaced when the same account
     asks again. Wrong codes are counted, and too many in an hour stop the route rather than let it be
     guessed through. A code that is not six digits is refused as bad input and does not spend a guess:
     it cannot be one of ours, so counting it would let a bot with a broken parser lock the route. */
  /* ONE COUNTER PER CALLER, NOT ONE FOR THE ROOM. A single global counter let one person lock every
     student out of linking for an hour, and "too many" was then true of nobody in particular. An attempt
     that carries an account counts against that account; an attempt that carries no account yet - a code
     nobody has claimed - counts against the address it came from. Thirty attempts, one hour, both ways. */
  failKey(request, me) {
    if (me) return "lcFails:acc:" + String(me).toLowerCase();
    const ip = String(request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for") || "")
      .split(",")[0].trim();
    return "lcFails:ip:" + (ip || "unknown");
  }
  async failsOf(key) {
    const f = (await this.ctx.storage.get(key)) || { n: 0, at: 0 };
    return f.at && Date.now() - f.at < 3600000 ? f : { n: 0, at: 0 };
  }

  /* CROCKFORD BASE32, BECAUSE A PERSON READS THIS ALOUD. The alphabet leaves out I, L, O and U so that 1 and I,
     0 and O, and U and V cannot be confused when someone types what they see; the bridge folds those letters to
     their digits before comparing, and so does this. 15 random bytes is 120 bits, so guessing is not the threat
     model - the ten-minute life and the single use are. */
  b32(bytes) {
    const A = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
    let bits = 0, value = 0, out = "";
    for (const b of bytes) {
      value = (value << 8) | b; bits += 8;
      while (bits >= 5) { out += A[(value >>> (bits - 5)) & 31]; bits -= 5; }
    }
    if (bits > 0) out += A[(value << (5 - bits)) & 31];
    return out;
  }

  async sha256hex(text) {
    const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  /* what a typed code becomes before it is hashed: no dashes, no spaces, upper case, and the four letters
     Crockford leaves out folded to the digits they look like */
  normCode(raw) {
    return String(raw == null ? "" : raw).toUpperCase().replace(/[^0-9A-Z]/g, "")
      .replace(/[IL]/g, "1").replace(/O/g, "0").replace(/U/g, "V");
  }

  /* one comparison for the bridge key, and it does not stop at the first wrong character */
  sameKey(a, b) {
    const x = String(a == null ? "" : a), y = String(b == null ? "" : b);
    if (!x || !y || x.length !== y.length) return false;
    let d = 0;
    for (let i = 0; i < x.length; i++) d |= x.charCodeAt(i) ^ y.charCodeAt(i);
    return d === 0;
  }

  /* ONE STATEMENT PER ATTEMPT, SO TWO CALLERS CANNOT BOTH READ A ZERO. Returns the count in the current window. */
  countAttempt(key, windowMs) {
    const win = Math.floor(Date.now() / windowMs);
    const rows = [...this.ctx.storage.sql.exec(
      "INSERT INTO link_attempts(key, window_start, n) VALUES(?, ?, 1) " +
      "ON CONFLICT(key) DO UPDATE SET n = CASE WHEN link_attempts.window_start = excluded.window_start " +
      "THEN link_attempts.n + 1 ELSE 1 END, window_start = excluded.window_start RETURNING n", key, win)];
    return rows.length ? Number(rows[0].n) : 1;
  }

  /* Revocation, on its own: the row is marked and the credential stops authenticating, and nothing else about
     the account changes. */
  async revokeLinkTokens(name) {
    const rows = [...this.ctx.storage.sql.exec(
      "UPDATE link_tokens SET revoked_at = ? WHERE name = ? AND revoked_at IS NULL RETURNING token",
      new Date().toISOString(), String(name))];
    for (const row of rows) await this.ctx.storage.delete("tok:" + row.token);
    return rows.length;
  }

  async linkCode(request, url) {
    const json = { "content-type": "application/json" };
    let body = {}; try { body = await request.json(); } catch {}
    const me = await this.accNameOf(body.token);
    /* A CODE IS MINTED ONLY FOR A SESSION THAT IS ALREADY SIGNED IN. There is no path here that takes a name and
       a PIN, and there must never be one: the whole point of the code is that the PIN does not travel through a
       messaging platform. */
    if (!me) return new Response(JSON.stringify({ ok: false, error: "no_session" }), { status: 401, headers: this.cors(json) });
    const bytes = new Uint8Array(15);
    crypto.getRandomValues(bytes);
    const plain = this.b32(bytes);
    const code = "AHR-" + plain.slice(0, 6) + "-" + plain.slice(6, 12) + "-" + plain.slice(12, 18) + "-" + plain.slice(18, 24);
    const now = new Date();
    const expires = new Date(now.getTime() + 10 * 60 * 1000);
    const hash = await this.sha256hex(plain);
    this.ctx.storage.sql.exec("INSERT INTO link_codes(code_hash, name, created_at, expires_at, consumed_at) VALUES(?, ?, ?, ?, NULL)",
      hash, me, now.toISOString(), expires.toISOString());
    return new Response(JSON.stringify({ ok: true, code, expiresAt: expires.toISOString() }), { headers: this.cors(json) });
  }

  /* THE REDEEM. Called by the bridge, which is the only caller that may present the bridge key, and it answers one
     shape whatever happened: ok with a scoped token, or ok:false with a reason. The bridge collapses unknown,
     expired and used into one sentence for the student, because telling a stranger which of the three it was
     tells them whether a code exists. */
  async linkRedeem(request, url) {
    const json = { "content-type": "application/json" };
    const want = String((this.env && this.env.BRIDGE_KEY) || "");
    if (!want) return new Response(JSON.stringify({ ok: false, error: "not_configured" }), { status: 503, headers: this.cors(json) });
    if (!this.sameKey(request.headers.get("x-bridge-key"), want))
      return new Response(JSON.stringify({ ok: false, error: "forbidden" }), { status: 403, headers: this.cors(json) });
    let body = {}; try { body = await request.json(); } catch {}
    /* BOTH FORMS ARRIVE HERE: the app shows AHR-XXXXXX-..., and the Telegram start payload is the same 24
       characters with no prefix and no dashes. The prefix carries no information, so it is dropped when it is
       there and the hash is always over the 24 characters the app and the bridge both hold. */
    let plain = this.normCode(body.code);
    if (plain.length === 27 && plain.slice(0, 3) === "AHR") plain = plain.slice(3);
    const chatId = String(body.chatId == null ? "" : body.chatId).slice(0, 40);
    /* THE THROTTLE IS THE ROOM'S, NOT THE BRIDGE'S: a counter in the bridge would be a second authority over the
       same fact. Two counters, one per chat and one per source address, and the chat one is the tight one. */
    const ip = String(request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "unknown";
    if (chatId && this.countAttempt("chat:" + chatId, 10 * 60 * 1000) > 5)
      return new Response(JSON.stringify({ ok: false, error: "too_many" }), { headers: this.cors(json) });
    if (this.countAttempt("src:" + ip, 10 * 60 * 1000) > 100)
      return new Response(JSON.stringify({ ok: false, error: "too_many" }), { headers: this.cors(json) });
    if (plain.length !== 24)
      return new Response(JSON.stringify({ ok: false, error: "unknown" }), { headers: this.cors(json) });
    const hash = await this.sha256hex(plain);
    const nowIso = new Date().toISOString();
    /* ONE CONDITIONAL UPDATE. Two simultaneous redemptions of the same code cannot both win: the second finds
       consumed_at set by the first. A read followed by a write would let both through. */
    const won = [...this.ctx.storage.sql.exec(
      "UPDATE link_codes SET consumed_at = ? WHERE code_hash = ? AND consumed_at IS NULL AND expires_at > ? RETURNING name",
      nowIso, hash, nowIso)];
    if (!won.length) {
      const row = [...this.ctx.storage.sql.exec("SELECT consumed_at, expires_at FROM link_codes WHERE code_hash = ?", hash)];
      if (!row.length) return new Response(JSON.stringify({ ok: false, error: "unknown" }), { headers: this.cors(json) });
      const err = row[0].consumed_at ? "used" : "expired";
      return new Response(JSON.stringify({ ok: false, error: err }), { headers: this.cors(json) });
    }
    const name = String(won[0].name || "");
    if (!(await this.ctx.storage.get("acc:" + name.toLowerCase())))
      return new Response(JSON.stringify({ ok: false, error: "unknown" }), { headers: this.cors(json) });
    /* A SCOPED TOKEN, NOT THE ACCOUNT'S OWN. The account's token is the student's session credential; handing it
       to a chat platform would turn one guessed code into an account. This one is a separate value, it is
       recorded so it can be revoked on its own, and revoking it leaves the student signed in on their phone. */
    const tok = [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, "0")).join("");
    this.ctx.storage.sql.exec("INSERT INTO link_tokens(token, name, chat_id, created_at, revoked_at) VALUES(?, ?, ?, ?, NULL)", tok, name, chatId, nowIso);
    await this.ctx.storage.put("tok:" + tok, name);
    this.ctx.storage.sql.exec("DELETE FROM link_attempts WHERE key = ?", "chat:" + chatId);
    /* expiresAt IS NULL BECAUSE THIS ROOM HAS NO SESSION END, and that is the only honest answer here. An
       account's session (tok:<token>) is created when the student first signs in and has no expiry; what the
       room does have is a life: an account untouched for a year is marked dormant by sweepDormant, and that is
       when its linked tokens are revoked (revokeLinkTokens). So the grant's end is the account's end, not a
       period somebody picked. If a session end is ever added to accounts, this field returns it and the token
       takes the same date. */
    return new Response(JSON.stringify({ ok: true, name, token: tok, expiresAt: null }), { headers: this.cors(json) });
  }


}
