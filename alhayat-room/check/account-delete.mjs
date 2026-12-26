/* account/delete on the standalone Node server build.sh runs, with the cases shared with the Worker check.
   Two phases, because the purge window is a constant: phase A keeps the grace at thirty days and proves the soft
   delete; phase B sets it to a millisecond and proves the purge leaves nothing behind. */
import { spawn } from "node:child_process";
import http from "node:http";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { runCases } from "./account-delete-cases.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PORT = 8197;
const STAFF = "أ. محمد=admin,منة=teacher";
let failed = 0;
const say = (ok, what, detail) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail ? " — " + detail : ""}`); if (!ok) failed++; };

function call(method, route, body) {
  return new Promise((resolve) => {
    const data = body === undefined ? null : JSON.stringify(body);
    const req = http.request({ host: "127.0.0.1", port: PORT, path: "/" + route, method,
      headers: data ? { "content-type": "application/json", "content-length": Buffer.byteLength(data) } : {} },
      (res) => {
        let out = "";
        res.on("data", (d) => { out += d; });
        res.on("end", () => { let j = null; try { j = JSON.parse(out); } catch {} resolve({ status: res.statusCode, body: j }); });
      });
    req.on("error", (e) => resolve({ status: "ERR " + e.message, body: null }));
    req.setTimeout(3000, () => { req.destroy(); resolve({ status: "timeout", body: null }); });
    if (data) req.write(data);
    req.end();
  });
}

async function makeWorld({ test }) {
  const env = { ...process.env, PORT: String(PORT), AH_STAFF: STAFF };
  if (test) { env.AH_TEST_DELETE_GRACE_MS = "1"; env.AH_TEST_SWEEP_MS = "1"; }
  const child = spawn(process.execPath, [path.join(root, "server/room-server.js")], { env, stdio: "ignore" });
  await new Promise((r) => setTimeout(r, 900));
  return {
    post: (route, body) => call("POST", route, body),
    get: (route) => call("GET", route),
    dispose: async () => { child.kill(); },
  };
}

await runCases(makeWorld, say);
if (failed) { console.error(`account-delete: ${failed} failed`); process.exit(1); }
console.log("account-delete: all cases hold on the Node server");
