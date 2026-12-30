/* The room server answers every route the Worker pattern exposes.
   Run by build.sh, so a route added to one side and forgotten on the other fails the build. */
import { ROOM_ALL } from "../deploy/src/routes.js";
import { spawn } from "node:child_process";
import http from "node:http";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PORT = 8199;

function call(method, route, body) {
  return new Promise((resolve) => {
    const data = body === undefined ? null : JSON.stringify(body);
    const req = http.request({ host: "127.0.0.1", port: PORT, path: "/" + route, method,
      headers: data ? { "content-type": "application/json", "content-length": Buffer.byteLength(data) } : {} },
      (res) => { res.resume(); resolve(res.statusCode); });
    req.on("error", (e) => resolve("ERR " + e.message));
    req.setTimeout(2500, () => { req.destroy(); resolve("timeout"); });
    if (data) req.write(data);
    req.end();
  });
}

const METHOD = { events: "GET", ws: "POST", send: "POST", name: "GET", run: "POST", ping: "POST", state: "GET",
                 signal: "POST", account: "POST", progress: "GET", pic: "POST",
                 groups: "GET", dm: "POST", stats: "GET",
                 "group/create": "POST", "group/join": "POST", "group/add": "POST",
                 "group/leave": "POST", "group/msgs": "GET", "msg/state": "POST", "msg/delete": "POST", "group/delete": "POST", "link/code": "POST", "link/redeem": "POST", "account/delete": "POST", "account/self-delete": "POST", "turn/ice": "POST", "whoami": "POST", upload: "POST", attach: "GET",
                 self: "GET", relay: "POST", "self/send": "POST", "self/delete": "POST", "session/start": "POST", "session/end": "POST",
                 /* POST only, like every other write route: the room answers 405 to a GET, so the check has to
                    ask with the method the route documents or it measures its own request instead of the route. */
                 office: "POST" };

const child = spawn(process.execPath, [path.join(root, "server/room-server.js")],
  { env: { ...process.env, PORT: String(PORT) }, stdio: "ignore" });

let failed = 0;
try {
  await new Promise((r) => setTimeout(r, 900));
  for (const route of ROOM_ALL) {
    const method = METHOD[route];
    if (!method) { console.error(`route ${route}: the check has no method for it`); failed++; continue; }
    const status = await call(method, route, method === "POST" ? {} : undefined);
    const ok = status !== 404 && status !== "timeout" && !String(status).startsWith("ERR");
    console.log(`${ok ? "ok  " : "FAIL"} ${method} /${route} -> ${status}`);
    if (!ok) failed++;
  }
} finally {
  child.kill();
}

if (failed) { console.error(`routes: ${failed} failed`); process.exit(1); }
console.log(`routes: all ${ROOM_ALL.length} answered`);
