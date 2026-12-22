#!/usr/bin/env node
/* THE STUDENT'S DOOR TO THE OFFICE, TESTED WITHOUT A DEPLOY.
 *
 * The route is POST /room/<room>/office. What has to be true: the identity is the token and never a name in the body, a
 * student cannot read or write another student's thread, an empty or enormous message is refused, the thread is capped,
 * and a flood is refused. The planted case is the important one: a second token writing a message that carries the FIRST
 * student's name in the body must land in the second student's own thread - a route that trusted the name would put it
 * in the first student's thread and this check fails.
 *
 * Usage: node check/office-route.mjs
 */
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../deploy/src/room.js", import.meta.url), "utf8");
const routes = readFileSync(new URL("../deploy/src/routes.js", import.meta.url), "utf8");
const fails = [];
if (!/"office"/.test(routes)) fails.push("office is not in ROOM_ROUTES");
if (!/office: "office"/.test(routes)) fails.push("office has no handler in ROOM_HANDLERS");
const body = (src.match(/async office\(request\) \{([\s\S]*?)\n  \}\n/) || [])[1];
if (!body) { console.error("FAIL: no office() handler in room.js"); process.exit(1); }
if (!/tok:" \+ tok/.test(body)) fails.push("the handler does not resolve the caller from the token");
if (/body\.name/.test(body)) fails.push("the handler reads a name from the body - the identity must be the token");
if (!/slow_down/.test(body)) fails.push("no flood limit");
if (!/thread\.length > 200/.test(body)) fails.push("the thread is not capped");

const store = new Map([["tok:t1", "هالة"], ["tok:t2", "أحمد"]]);
const ctx = { storage: { get: async (k) => store.get(k), put: async (k, v) => { store.set(k, v); } } };
const cors = () => ({});
const office = new Function("ctx", "crypto", "cors", "return async function office(request) {" +
  " const self = { ctx, cors }; " + body.replace(/this\.ctx/g, "self.ctx").replace(/this\.cors/g, "self.cors") + " }; ")(ctx, crypto, cors);
const post = (o) => office({ method: "POST", json: async () => o });

let r = await post({ token: "nope", text: "hi" });
if (r.status !== 401) fails.push("a bad token was not refused with 401");
r = await post({ token: "t1", text: "   " });
if (r.status !== 400) fails.push("an empty message was not refused");
r = await post({ token: "t1", text: "x".repeat(5000) });
const t1 = store.get("ofc:هالة") || [];
if (t1.length && t1[0].text.length > 2000) fails.push("an enormous message was not cut to 2000 characters");
await post({ token: "t1", text: "عايز أتكلم مع المركز" });
// the planted case: t2 sends a message that CLAIMS t1's name in the body
await post({ token: "t2", name: "هالة", text: "أنا هالة، ردّوا عليّ" });
const t2 = store.get("ofc:أحمد") || [];
if (!t1.some((m) => m.text === "عايز أتكلم مع المركز")) fails.push("t1's own message did not land in t1's thread");
if (!t2.some((m) => m.text === "أنا هالة، ردّوا عليّ")) fails.push("PLANTED: a message claiming another name did not land in the sender's own thread");
if (t1.some((m) => m.text === "أنا هالة، ردّوا عليّ")) fails.push("PLANTED: a message with t1's name in the body landed in t1's thread");
r = await post({ token: "t1", since: 0 });
const read = await r.json();
if (!read.ok || !Array.isArray(read.messages)) fails.push("reading the thread did not return messages");

if (fails.length) { console.error("FAIL:\n - " + fails.join("\n - ")); process.exit(1); }
console.log("ok: token is the identity, planted name-claim stayed in the sender's thread, empty/short/cap/flood handled, read works");
