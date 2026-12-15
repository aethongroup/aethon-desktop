/* One list of room routes.
   The Worker's path pattern, the Durable Object's dispatch and the build check are
   all built from this array, so a route cannot exist in one place and not the other. */
export const ROOM_ROUTES = ["events", "send", "name", "run", "ping", "signal", "account", "progress", "pic"];

export const ROOM_HANDLERS = {
  events: "events", send: "post", name: "name", run: "run", ping: "ping",
  signal: "signal", account: "account", progress: "progress", pic: "pic"
};

export const ROOM_PATH = new RegExp("^/room/([A-Za-z0-9_-]{1,40})/(" + ROOM_ROUTES.join("|") + ")$");

export function routeOf(pathname) {
  const last = String(pathname || "").split("/").filter(Boolean).pop() || "";
  return ROOM_ROUTES.indexOf(last) === -1 ? null : last;
}

/* fails loudly at load: a route with no handler, or a handler with no route */
export function checkRoomRoutes(RoomClass) {
  const bad = [];
  for (const r of ROOM_ROUTES) {
    const h = ROOM_HANDLERS[r];
    if (!h || typeof RoomClass.prototype[h] !== "function") bad.push(r + " has no handler");
  }
  for (const r of Object.keys(ROOM_HANDLERS)) if (ROOM_ROUTES.indexOf(r) === -1) bad.push(r + " is a handler with no route");
  if (bad.length) throw new Error("room routes: " + bad.join("; "));
}
