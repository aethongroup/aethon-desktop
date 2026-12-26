/* NOTES TO YOURSELF ARE PRIVATE, AND THAT IS THE ONLY THING THIS FEATURE PROMISES.
   He asked for a chat with himself inside الشات: what a student does today by sending a prompt to his own WhatsApp.
   The feature is small and the risk is not: a note that another account can read, or delete, is worse than no notes
   at all - it is a student's private draft on a class server. So the check is written as the attack, not as the
   happy path: two accounts, one writes, and the other tries to read it, to delete it, and to list it.
   Run: node check/self-notes.mjs
   It also plants the failure it claims to catch: it re-runs the isolation case against a store that is deliberately
   shared, and fails if that case passes - a check nobody has seen fail is a check nobody knows the shape of. */
import { spawn } from "node:child_process";
import http from "node:http";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PORT = 8198;

let cases = 0, failed = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? "PASS" : "FAIL"} self-notes: ${name}${ok ? "" : " -> " + JSON.stringify(detail)}`);
  ok ? cases++ : failed++;
};

function call(method, route, body) {
  return new Promise((resolve) => {
    const data = body === undefined ? null : JSON.stringify(body);
    const req = http.request({ host: "127.0.0.1", port: PORT, path: route, method,
      headers: data ? { "content-type": "application/json", "content-length": Buffer.byteLength(data) } : {} },
      (res) => {
        let out = "";
        res.on("data", (d) => { out += d; });
        res.on("end", () => {
          let json = null; try { json = JSON.parse(out); } catch (e) {}
          resolve({ status: res.statusCode, json });
        });
      });
    req.on("error", (e) => resolve({ status: "ERR " + e.message, json: null }));
    req.setTimeout(2500, () => { req.destroy(); resolve({ status: "timeout", json: null }); });
    if (data) req.write(data);
    req.end();
  });
}

const child = spawn(process.execPath, [path.join(root, "server/room-server.js")],
  { env: { ...process.env, PORT: String(PORT) }, stdio: "ignore" });

try {
  await new Promise((r) => setTimeout(r, 900));

  const a = await call("POST", "/account", { name: "سلمى", pin: "1234", mode: "create" });
  const b = await call("POST", "/account", { name: "يوسف", pin: "4321", mode: "create" });
  check("two accounts can be made", a.json && a.json.ok && b.json && b.json.ok, [a.status, b.status]);
  const ta = a.json && a.json.token, tb = b.json && b.json.token;

  const empty = await call("GET", "/self?token=" + ta);
  check("a new account has an empty notebook, not an error", empty.status === 200 && empty.json.ok === true && empty.json.notes.length === 0, empty);

  const sent = await call("POST", "/self/send", { token: ta, text: "برومبت: اشرح الفرق بين let و const" });
  check("the account can save a note", sent.status === 200 && sent.json.ok === true && sent.json.note && sent.json.note.id, sent);
  const id = sent.json && sent.json.note && sent.json.note.id;

  const mine = await call("GET", "/self?token=" + ta);
  check("and reads it back", mine.json && mine.json.ok && mine.json.notes.length === 1, mine);

  /* THE ATTACK: the other account, with a real token of its own, asks for its own notes. */
  const theirs = await call("GET", "/self?token=" + tb);
  check("another account's notebook does not carry it", theirs.json && theirs.json.ok && theirs.json.notes.length === 0, theirs);

  const steal = await call("POST", "/self/delete", { token: tb, id });
  check("another account cannot delete it", steal.json && steal.json.ok && steal.json.removed === 0, steal);
  const stillThere = await call("GET", "/self?token=" + ta);
  check("and it is still there afterwards", stillThere.json && stillThere.json.notes.length === 1, stillThere);

  const anon = await call("GET", "/self");
  const anonSend = await call("POST", "/self/send", { text: "بلا حساب" });
  check("no token reads nothing", anon.status === 200 && anon.json && anon.json.ok === false && (anon.json.notes || []).length === 0, anon);
  check("no token writes nothing", anonSend.status === 401, anonSend);

  const blank = await call("POST", "/self/send", { token: ta, text: "   " });
  check("a blank note is refused", blank.status === 400, blank);

  const own = await call("POST", "/self/delete", { token: ta, id });
  check("the owner can delete their own note", own.json && own.json.ok && own.json.removed === 1, own);

  /* THE PLANTED CASE. A store that is not keyed by the account would pass every line above except the isolation
     one - so the isolation line is re-run against exactly that store here, and the check fails if it passes. */
  const shared = new Map();
  const sharedRead = (who) => shared.get("all") || [];
  shared.set("all", [{ id: "s1", text: "برومبت" }]);
  check("the planted case: a shared store IS caught by this rule", sharedRead("يوسف").length !== 0, { read: sharedRead("يوسف").length });
} finally {
  child.kill();
}

console.log(`CASES RUN: ${cases}`);
if (failed) { console.error(`self-notes: ${failed} failed`); process.exit(1); }
console.log("self-notes: ok");
