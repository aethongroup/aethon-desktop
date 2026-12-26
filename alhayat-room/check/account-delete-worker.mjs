/* THE SAME CASES AGAINST THE THING THAT ACTUALLY DEPLOYS: a Durable Object behind a Worker, run under Miniflare's
   workerd. The Node check proves the route's logic; this one proves it where the storage is ctx.storage and the
   runtime is Cloudflare's, which is the only place a soft delete and a daily sweep can differ.
   Miniflare is not a dependency of this tree (deploy/package.json carries wrangler, which brings it in when someone
   installs there), so when it is not found this check says so in one line and exits 0 - a skip that is printed is a
   known gap; a skip that is silent is a claim nobody made. Set MINIFLARE_DIR to a directory holding node_modules to
   point it at an install. */
import { pathToFileURL } from "node:url";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { runCases } from "./account-delete-cases.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const candidates = [
  process.env.MINIFLARE_DIR ? path.join(process.env.MINIFLARE_DIR, "node_modules/miniflare/dist/src/index.js") : null,
  path.join(root, "deploy/node_modules/miniflare/dist/src/index.js"),
  path.join(root, "node_modules/miniflare/dist/src/index.js"),
].filter(Boolean);

let Miniflare = null;
try { ({ Miniflare } = await import("miniflare")); } catch {}
for (const c of candidates) {
  if (Miniflare) break;
  if (!existsSync(c)) continue;
  try { ({ Miniflare } = await import(pathToFileURL(c).href)); } catch {}
}
if (!Miniflare) {
  console.log("SKIPPED account-delete (Worker): miniflare is not installed here, so the Durable Object path of this route is unproven in this build. Install it (MINIFLARE_DIR=<dir with node_modules>) to measure it.");
  process.exit(0);
}

const STAFF = "أ. محمد=admin,منة=teacher";
let failed = 0;
const say = (ok, what, detail) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail ? " — " + detail : ""}`); if (!ok) failed++; };

async function makeWorld({ test }) {
  /* the roster is what lets an account post in a class room, so the world that measures a message names its people */
  const bindings = { AH_STAFF: STAFF, AH_MAKTAB: "0", AH_MAKTAB_SEED: "0", AH_ROOM_ROSTER: "سلمى,يوسف,أ. محمد" };
  if (test) { bindings.AH_TEST_DELETE_GRACE_MS = "1"; bindings.AH_TEST_SWEEP_MS = "1"; }
  const mf = new Miniflare({
    modules: true,
    scriptPath: path.join(root, "deploy/src/index.js"),
    modulesRoot: path.join(root, "deploy"),
    modulesRules: [{ type: "ESModule", include: ["**/*.js", "**/*.mjs"] }],
    compatibilityDate: "2025-09-01",
    durableObjects: { ROOM: { className: "Room", useSQLite: true }, MAKTAB_DB: { className: "MaktabDb", useSQLite: true } },
    bindings,
  });
  const one = async (method, route, body) => {
    const r = await mf.dispatchFetch("http://localhost/room/test/" + route,
      method === "GET" ? { method } : { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body || {}) });
    let j = null; try { j = await r.json(); } catch {}
    return { status: r.status, body: j };
  };
  return {
    post: (route, body) => one("POST", route, body),
    get: (route) => one("GET", route),
    dispose: async () => { await mf.dispose(); },
  };
}

try {
  await runCases(makeWorld, say);
} catch (e) {
  say(false, "the Worker world ran at all", e.message);
}
if (failed) { console.error(`account-delete (Worker): ${failed} failed`); process.exit(1); }
console.log("account-delete (Worker): all cases hold on the Durable Object under workerd");
