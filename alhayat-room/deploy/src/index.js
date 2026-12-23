/* Routes /room/<id>/events and /room/<id>/send to that room's Durable Object.
   Everything else is the app itself, served from ./public. */
import { Room } from "./room.js";
/* The inbox's database: a Durable Object, because the account's ten D1 databases are all spoken for and an
   eleventh is refused. Exported beside Room so wrangler can bind it. */
import { MaktabDb } from "./maktab-db.js";
/* The inbox, as its own lane delivered it: worker.mjs is the whole API and the Meta webhook, and the page
   it serves is bundled inside static.mjs. build.sh copies it into deploy/maktab so wrangler can see it. */
import inbox from "../maktab/worker/worker.mjs";
import { ROOM_PATH, checkRoomRoutes } from "./routes.js";

checkRoomRoutes(Room);          // a route cannot ship without its handler
export { Room, MaktabDb };

/* WHICH OFFICE ROUTE THIS IS, AND WHETHER IT IS OPEN. Pure, so the test can assert the four shapes without a
   database, a desk or a network: the desk flag gates /maktab and /api, the webhook flag gates /webhook alone,
   and a closed route answers exactly like a route that does not exist. */
export function officeRoute(pathname, env) {
  const path = String(pathname || "");
  const deskOn = String((env && env.AH_MAKTAB) || "") === "1";
  const hookOn = String((env && env.AH_MAKTAB_WEBHOOK) || "") === "1";
  if (path === "/webhook") return hookOn ? "webhook" : "none";
  if (path === "/api" || path.startsWith("/api/")) return deskOn ? "api" : "none";
  if (/^\/maktab(\/.*)?$/.test(path)) return deskOn ? "maktab" : "none";
  return "asset";
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const m = url.pathname.match(ROOM_PATH);
    if (m) {
      const id = env.ROOM.idFromName(m[1]);
      const stub = env.ROOM.get(id);
      const inner = new URL("/" + m[2], url.origin);
      inner.search = url.search;
      return stub.fetch(new Request(inner.toString(), request));
    }
    /* THE INBOX, MOUNTED UNDER /maktab. Its page and its assets are served with the prefix stripped,
       because the tree's own paths are relative; its API and its Meta webhook stay at the origin's root,
       /api and /webhook, which is what the page calls and what Meta is registered for. Nothing here
       decides who may see the section - the room's role does, and the app does not draw the frame for a
       student at all. */
    /* THE OFFICE IS OFF UNLESS THIS WORKER IS TOLD TO SERVE IT. AH_MAKTAB was read only by the room, to
       decide whether to draw the section - so removing it hid the door and left the room behind it open:
       measured 2026-12-22, /maktab/ served and /api answered the whole desk with no account at all. The
       switch now owns the mount: no AH_MAKTAB, no /maktab, no /api, no /webhook, 404. */
    /* TWO FLAGS, BECAUSE THE DESK AND THE WEBHOOK ARE TWO DIFFERENT RISKS. AH_MAKTAB opens the desk: the page
       at /maktab and the staff API at /api, both behind the inbox's own session gate. AH_MAKTAB_WEBHOOK opens
       /webhook, which is the one surface that receives traffic we cannot un-receive, so it has its own switch
       and is closed even when the desk is open. Measured 2026-12-23: with one flag the two could only move
       together, so opening the desk for one staff account would also have opened Meta's endpoint. */
    const where = officeRoute(url.pathname, env || {});
    if (where === "none") return new Response("Not found", { status: 404 });
    if (where === "webhook" || where === "api") return inbox.fetch(request, env);
    const maktab = where === "maktab" ? url.pathname.match(/^\/maktab(\/.*)?$/) : null;
    if (maktab) {
      const inner = new URL(request.url);
      inner.pathname = maktab[1] || "/";
      return inbox.fetch(new Request(inner.toString(), request), env);
    }
    return env.ASSETS.fetch(request);
  }
};
