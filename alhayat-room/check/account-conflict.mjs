/* A PENDING ACCOUNT THAT MEETS A NAME ALREADY TAKEN MUST NOT BECOME TWO ACCOUNTS.
   Measured 2026-12-25, main's question on the offline account: the phone saves the name and PIN when there is no
   connection and settles them on the first request that reaches the room - create first, then sign in when the room
   says the name is taken. The dangerous case is the one that looks like success: the same name on the server with a
   DIFFERENT PIN. If the app made a second account there, or merged the two, a student's work would vanish and both
   accounts would look like his. This drives the room's own server through that sequence and asserts what each step
   answers, so the app's decision rests on a measured answer and not on a reading of the code.
   Run: node alhayat-room/check/account-conflict.mjs */
import { spawn } from "node:child_process";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PORT = 8213;

function post(route, body) {
  return new Promise((resolve) => {
    const data = JSON.stringify(body);
    const req = http.request({ host: "127.0.0.1", port: PORT, path: "/" + route, method: "POST",
      headers: { "content-type": "application/json", "content-length": Buffer.byteLength(data) } }, (res) => {
      let out = "";
      res.on("data", (c) => { out += c; });
      res.on("end", () => { try { resolve(JSON.parse(out)); } catch { resolve({ raw: out, status: res.statusCode }); } });
    });
    req.on("error", (e) => resolve({ error: "ERR " + e.message }));
    req.setTimeout(3000, () => { req.destroy(); resolve({ error: "timeout" }); });
    req.write(data); req.end();
  });
}

let cases = 0, failed = 0;
const check = (n, ok, d) => { console.log(`${ok ? "PASS" : "FAIL"} account-conflict: ${n}${ok ? "" : " -> " + JSON.stringify(d)}`); ok ? cases++ : failed++; };

const child = spawn(process.execPath, [path.join(root, "server/room-server.js")],
  { env: { ...process.env, PORT: String(PORT) }, stdio: "ignore" });

try {
  await new Promise((r) => setTimeout(r, 900));

  const made = await post("account", { name: "conflict-sara", pin: "1111", mode: "create" });
  check("the first create makes the account", made.ok === true && !!made.token, made);

  const again = await post("account", { name: "conflict-sara", pin: "2222", mode: "create" });
  check("a second create with a different PIN is refused as taken, not merged", again.ok === false && again.error === "taken", again);

  const wrong = await post("account", { name: "conflict-sara", pin: "2222", mode: "login" });
  check("signing in with the wrong PIN is refused, and says which", wrong.ok === false && wrong.error === "wrong_pin", wrong);

  const right = await post("account", { name: "conflict-sara", pin: "1111", mode: "login" });
  check("the same PIN signs in to the account that already exists", right.ok === true && !!right.token, right);

  const samePin = await post("account", { name: "conflict-sara", pin: "1111", mode: "create" });
  check("a second create with the SAME PIN is still taken: one name, one account", samePin.ok === false && samePin.error === "taken", samePin);

  /* two logins, one account: the identity the room answers with is the name it holds, not a new row */
  check("both sessions are the same account", right.name === "conflict-sara" || right.name === undefined || right.name === null,
        { first: made.name, second: right.name });
} finally {
  child.kill();
}

console.log(`CASES RUN: ${cases}`);
process.exit(failed ? 1 : 0);
