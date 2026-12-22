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
    const officeOn = String((env && env.AH_MAKTAB) || "") === "1";
    if (!officeOn && (url.pathname === "/api" || url.pathname.startsWith("/api/") || url.pathname === "/webhook" ||
        /^\/maktab(\/.*)?$/.test(url.pathname))) {
      return new Response("Not found", { status: 404 });
    }
    if (url.pathname === "/api" || url.pathname.startsWith("/api/") || url.pathname === "/webhook") {
      return inbox.fetch(request, env);
    }
    const maktab = url.pathname.match(/^\/maktab(\/.*)?$/);
    if (maktab) {
      const inner = new URL(request.url);
      inner.pathname = maktab[1] || "/";
      return inbox.fetch(new Request(inner.toString(), request), env);
    }
    return env.ASSETS.fetch(request);
  }
};
