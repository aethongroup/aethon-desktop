/* THE CLASS'S DOOR, PROVED IN BOTH DIRECTIONS AND FOR BOTH PEOPLE.
   Decided 2026-12-30 by the owner's order through main: what ends a class is the room's live session closing, the
   gate is read at the write rather than from the token, a student is refused after the end with a sentence, and the
   teacher may still post a closing note until the next session starts.

   THE TEST IS THE THREE CASES THAT MATTER, against a real server rather than a stub: a send before the end lands, a
   student's send after the end is refused WITH the sentence (not only with a code), and the teacher's send after the
   end lands. A one-sided test - a room that refuses everything - would pass the middle case and fail the other two,
   which is why all three are here.
   Run: node check/session-gate.mjs */
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PORT = 8137;
let cases = 0, failed = 0;
const check = (n, ok, d) => { console.log(`${ok ? "PASS" : "FAIL"} session-gate: ${n}${ok ? "" : " -> " + JSON.stringify(d)}`); ok ? cases++ : failed++; };

const srv = spawn(process.execPath, [path.join(here, "server", "room-server.js")], {
  env: { ...process.env, PORT: String(PORT), AH_STAFF: "zz-teacher=teacher" }, stdio: ["ignore", "pipe", "pipe"],
});
const base = "http://127.0.0.1:" + PORT;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const post = async (p, body) => {
  const r = await fetch(base + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  let j = null; try { j = await r.json(); } catch {}
  return { status: r.status, body: j };
};
const acct = async (name) => (await post("/account", { name, pin: "482913", mode: "create" })).body.token;

try {
  for (let i = 0; i < 40; i++) { try { await fetch(base + "/state"); break; } catch { await wait(100); } }
  const student = await acct("zz-gate-student");
  const teacher = await acct("zz-teacher");

  const before = await post("/send", { token: student, text: "before the end", device: "d1" });
  check("a send before the end lands", before.status === 200 && before.body && before.body.ok === true, before);

  const notStaff = await post("/session/end", { token: student });
  check("a student may not end the class", notStaff.status === 403 && notStaff.body && notStaff.body.error === "not_staff", notStaff);

  const ended = await post("/session/end", { token: teacher });
  check("the teacher ends the class", ended.status === 200 && ended.body && ended.body.session && ended.body.session.open === false, ended);

  const after = await post("/send", { token: student, text: "after the end", device: "d1" });
  check("a student's send after the end is refused", after.status === 403 && after.body && after.body.ok === false && after.body.error === "class_ended", after);
  check("the refusal carries a sentence for the person, not only a code",
    !!(after.body && typeof after.body.say === "string" && after.body.say.length > 20 && after.body.sayKey === "class_ended"), after.body);

  const closing = await post("/send", { token: teacher, text: "good work today", device: "d2" });
  check("the teacher may still post a closing note after the end", closing.status === 200 && closing.body && closing.body.ok === true, closing);

  const state = await (await fetch(base + "/state?token=" + encodeURIComponent(teacher))).json();
  check("the room's state carries the session and who may speak in it", state && state.session && state.session.open === false && state.staff === true, state && { session: state.session, staff: state.staff });

  const started = await post("/session/start", { token: teacher });
  check("the teacher starts the next session", started.status === 200 && started.body && started.body.session.open === true, started);
  const again = await post("/send", { token: student, text: "next class", device: "d1" });
  check("posting reopens with the next session and nothing else", again.status === 200 && again.body && again.body.ok === true, again);
} catch (e) {
  console.log("FAIL session-gate: the check threw -> " + String(e && e.message || e));
  failed++;
} finally {
  srv.kill();
}
console.log(failed ? `session-gate: ${failed} failed` : `session-gate: ${cases} passed`);
process.exit(failed ? 1 : 0);
