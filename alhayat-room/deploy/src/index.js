/* Routes /room/<id>/events and /room/<id>/send to that room's Durable Object.
   Everything else is the app itself, served from ./public. */
import { Room } from "./room.js";
import { ROOM_PATH, checkRoomRoutes } from "./routes.js";

checkRoomRoutes(Room);          // a route cannot ship without its handler
export { Room };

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
    return env.ASSETS.fetch(request);
  }
};
