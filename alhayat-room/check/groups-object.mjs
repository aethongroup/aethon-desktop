/* THE SAME QUESTION AS check/groups-isolation.mjs, ASKED OF THE OBJECT THAT ACTUALLY SERVES.
   The node server passing proves the behaviour is right; it does not prove production has it. Production is
   the Durable Object in deploy/src/room.js, so this drives that class directly with a storage stand-in and
   the room's real path shape, /room/<room>/<route>, which is what the Worker forwards.
   Run: node check/groups-object.mjs */
import { Room } from "../deploy/src/room.js";
import { ROOM_PATH } from "../deploy/src/routes.js";

let cases = 0, failed = 0;
const ranNames = [];
const check = (n, ok, d) => { ranNames.push(n); console.log(`${ok ? "PASS" : "FAIL"} object: ${n}${ok ? "" : " -> " + JSON.stringify(d)}`); ok ? cases++ : failed++; };

/* Durable Object storage, as much of it as the room uses: get, put, list({prefix}) and the SQL side.
   THE SQL SIDE IS A STUB ON PURPOSE, AND IT IS SAID OUT LOUD. The room's linking tables live in the object's
   SQL (`ctx.storage.sql.exec`), and `ensure()` creates them before any route runs, so without this the check
   could not start at all - which is how it sat here since 2026-12-31 doing nothing: `TypeError: Cannot read
   properties of undefined (reading 'exec')`. This check drives the group routes, which use the KV side; a case
   that ever needs real rows out of SQL will fail here rather than pass by accident, and the statements asked
   for are kept so a reader can see what was skipped. */
function storage() {
  const m = new Map();
  const asked = [];
  const sql = { exec(q, ...args) { asked.push(String(q).replace(/\s+/g, " ").slice(0, 60)); return []; } };
  return { m, sql, asked, async get(k) { return m.has(k) ? structuredClone(m.get(k)) : undefined; },
           async put(k, v) { m.set(k, structuredClone(v)); },
           async list({ prefix } = {}) { const out = new Map(); for (const [k, v] of m) if (!prefix || k.startsWith(prefix)) out.set(k, structuredClone(v)); return out; } };
}
/* THE CONTEXT THE OBJECT EXPECTS, not just its storage: the room hands the bridge post to `ctx.waitUntil`, and a
   context without it dies on the first send - which is the second reason this check could not run. The stub keeps
   the promise from becoming an unhandled rejection when no bridge is configured, which is this check's case. */
const ctx = { storage: storage(), waitUntil(p) { try { p && p.catch && p.catch(() => {}); } catch (e) {} } };
const room = new Room(ctx, {});

/* the path the Worker hands the object: /room/hayat/<route> reduced to /<route> */
const call = async (route, body) => {
  const url = "https://alhayat-room.aethongroup.workers.dev/room/hayat/" + route;
  const r = await room.fetch(new Request(url, body === undefined ? { method: "GET" }
    : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));
  let j = null; try { j = await r.json(); } catch {}
  return { status: r.status, body: j };
};
const get = (route) => call(route);

const PLANNED = [
  "the Worker pattern matches every group route",
  "three accounts created",
  "A creates a group",
  "B does not see it before being added",
  "A adds B",
  "B sees it after being added",
  "C, not a member, does not see it",
  "A may send to the group, and the one open member stream hears the echo (a connection count, not a delivery)",
  "the member's stream received it",
  "the non-member's stream received nothing",
  "B gets the group history",
  "C is refused the history",
  "C cannot post into it",
  "a direct message is a two-person group",
  "stats count the messages that exist",
  "a request is a message kind and can be closed",
  "the numbers move with the messages",
  "a stored send with nobody connected is a success, not an error",
  "the answer names the field for what it counts: echoed, and no delivered",
];
check("the Worker pattern matches every group route", ["groups", "dm", "stats", "group/create", "group/join", "group/add", "group/leave", "group/msgs", "msg/state"].every((r) => ROOM_PATH.test("/room/hayat/" + r)), ROOM_PATH.source);

const acct = async (name) => (await call("account", { name, pin: "1234", mode: "create" })).body.token;
const A = await acct("منة"), B = await acct("آدم"), C = await acct("سلمى");
check("three accounts created", !!A && !!B && !!C, { A, B, C });

const g = (await call("group/create", { token: A, title: "g1" })).body.group;
check("A creates a group", !!g && !!g.id, g);
check("B does not see it before being added", !JSON.stringify((await get("groups?token=" + B)).body).includes(g.id), "seen too early");
check("A adds B", (await call("group/add", { token: A, id: g.id, name: "آدم" })).body.ok === true, "add refused");
check("B sees it after being added", JSON.stringify((await get("groups?token=" + B)).body).includes(g.id), "not seen");
check("C, not a member, does not see it", !JSON.stringify((await get("groups?token=" + C)).body).includes(g.id), "C sees it");

/* the delivery rule, measured on the connections themselves: two live streams, one of them a non-member */
const streams = { B: null, C: null };
const open = async (token) => {
  const r = await room.fetch(new Request("https://x/room/hayat/events?token=" + token + "&device=" + token.slice(0, 6)));
  const reader = r.body.getReader(), dec = new TextDecoder();
  const box = { text: "", done: false };
  (async () => { for (;;) { const { value, done } = await reader.read(); if (done) break; box.text += dec.decode(value); } })();
  return box;
};
streams.B = await open(B); streams.C = await open(C);
await new Promise((r) => setTimeout(r, 50));
const sent = await call("send", { token: A, text: "hello group", group: g.id });
/* THE FIELD COUNTS CONNECTIONS THAT HEARD THE ECHO, NOT MESSAGES THAT WERE DELIVERED. Measured 2026-12-31: a send the
   room had stored came back {ok:true, delivered:0} because no stream was open at that instant, and that 0 was read as
   "the message was lost". It is named for what it counts now, and the two cases after this one pin both halves of the
   rule: the old name is gone from the answer, and a stored message with nobody connected is still a success. */
check("A may send to the group, and the one open member stream hears the echo (a connection count, not a delivery)", sent.body.ok === true && sent.body.echoed === 1, sent.body);

await new Promise((r) => setTimeout(r, 50));
check("the member's stream received it", streams.B.text.includes("hello group"), streams.B.text.slice(-80));
check("the non-member's stream received nothing", !streams.C.text.includes("hello group"), streams.C.text.slice(-80));

const hist = await get("group/msgs?token=" + B + "&id=" + g.id);
check("B gets the group history", hist.body.ok === true && hist.body.messages.length === 1, hist.body);
const cHist = await get("group/msgs?token=" + C + "&id=" + g.id);
check("C is refused the history", cHist.body.ok === false && !JSON.stringify(cHist.body).includes("hello group"), cHist.body);
const cSend = await call("send", { token: C, text: "intruder", group: g.id });
check("C cannot post into it", cSend.status === 403 && cSend.body.error === "not_member", cSend);

const dm = (await call("dm", { token: B, name: "سلمى" })).body.group;
check("a direct message is a two-person group", !!dm && dm.members.length === 2, dm);
const st = (await get("stats?token=" + A)).body;
check("stats count the messages that exist", st.ok === true && st.messages === 1 && st.groups === 1, st);
const req = await call("send", { token: A, text: "سؤال", group: g.id, kind: "req" });
const done = await call("msg/state", { token: A, id: req.body.id, state: "done" });
check("a request is a message kind and can be closed", req.body.ok && done.body.ok && done.body.message.state === "done", { req: req.body, done: done.body });
const st2 = (await get("stats?token=" + A)).body;
check("the numbers move with the messages", st2.messages === 2 && st2.requests === 1 && st2.resolution === 100, st2);

/* THE TWO CASES BELOW SEND, SO THEY RUN LAST: the stats cases above count every message in the object, and a send
   added in the middle of the file moved those numbers - measured 2026-12-31, two stats cases went red for that
   reason and not because anything was wrong with the room. */
const solo = (await call("group/create", { token: A, title: "solo" })).body.group;
const quiet = await call("send", { token: A, text: "nobody is listening", group: solo.id });
check("a stored send with nobody connected is a success, not an error", quiet.body.ok === true && quiet.body.echoed === 0, quiet.body);
check("the answer names the field for what it counts: echoed, and no delivered", "echoed" in quiet.body && !("delivered" in quiet.body), quiet.body);

/* A CASE THAT IS IN THE FILE AND NEVER RAN LOOKS LIKE COVERAGE. Measured 2026-12-31: two cases sat below `process.exit`
   and the build log read CASES RUN: 17 with neither of them in it - the file had them, the run did not. The list above
   is what this check promises to run, every case pushes its name as it runs, and the two are compared before the exit,
   so a case that never executes fails the build instead of quietly counting as covered. */
const missing = PLANNED.filter((n) => !ranNames.includes(n));
if (missing.length) { console.log("FAIL object: planned and never ran -> " + missing.join(" | ")); failed++; }
if (ranNames.length !== PLANNED.length) { console.log("FAIL object: " + ranNames.length + " ran, " + PLANNED.length + " planned - a case is missing from one list or the other"); failed++; }

console.log(`CASES RUN: ${cases}`);
process.exit(failed ? 1 : 0);
