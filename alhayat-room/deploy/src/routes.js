/* One list of room routes.
   The Worker's path pattern, the Durable Object's dispatch and the build check are
   all built from this array, so a route cannot exist in one place and not the other.
   Two shapes share the list: a route is one segment after the room name (/send), or a
   named sub-path (/group/create), because the groups API its lane is building against
   has both and the page calls them all under the same /room/<room> prefix. */
export const ROOM_ROUTES = ["events", "ws", "send", "name", "run", "ping", "state", "signal", "account", "progress", "pic",
                            "groups", "dm", "stats", "whoami", "office", "upload", "attach", "self", "relay"];
export const ROOM_SUBROUTES = ["group/create", "group/join", "group/add", "group/leave", "group/msgs", "msg/state", "msg/delete", "group/delete", "link/code", "link/redeem", "account/delete", "account/self-delete", "turn/ice", "session/start", "session/end",
                                "self/send", "self/delete"];
export const ROOM_ALL = ROOM_ROUTES.concat(ROOM_SUBROUTES);

export const ROOM_HANDLERS = {
  events: "events", ws: "wsEvents", send: "post", name: "name", run: "run", ping: "ping", state: "state",
  signal: "signal", account: "account", progress: "progress", pic: "pic",
  groups: "groups", dm: "dm", stats: "stats", whoami: "whoami", office: "office",
  upload: "upload", attach: "attach",
  self: "selfList", relay: "relay", "self/send": "selfSend", "self/delete": "selfDelete",
  "group/create": "groupCreate", "group/join": "groupJoin", "group/add": "groupAdd",
  "group/leave": "groupLeave", "group/msgs": "groupMsgs", "msg/state": "msgState",
  "msg/delete": "msgDelete", "group/delete": "groupDelete",
  "link/code": "linkCode", "link/redeem": "linkRedeem", "account/delete": "accountDelete", "account/self-delete": "accountSelfDelete", "turn/ice": "turnIce",
  "session/start": "sessionStart", "session/end": "sessionEnd"
};

export const ROOM_PATH = new RegExp("^/room/([A-Za-z0-9_-]{1,40})/(" +
  ROOM_ALL.slice().sort((a, b) => b.length - a.length).join("|") + ")$");

/* the route is everything after the room name: "send", or "group/create" */
export function routeOf(pathname) {
  /* the Worker forwards /room/<room>/<route> as /<route>; accept either, so a caller that keeps the
     prefix - a test, or a future direct call - lands on the same handler instead of a 404 */
  const p = String(pathname || "").replace(/^\/+/, "").replace(/\/+$/, "");
  const q = p.replace(/^room\/[A-Za-z0-9_-]{1,40}\//, "");
  return ROOM_ALL.indexOf(q) === -1 ? null : q;
}

/* fails loudly at load: a route with no handler, or a handler with no route */
export function checkRoomRoutes(RoomClass) {
  const bad = [];
  for (const r of ROOM_ALL) {
    const h = ROOM_HANDLERS[r];
    if (!h || typeof RoomClass.prototype[h] !== "function") bad.push(r + " has no handler");
  }
  for (const r of Object.keys(ROOM_HANDLERS)) if (ROOM_ALL.indexOf(r) === -1) bad.push(r + " is a handler with no route");
  if (bad.length) throw new Error("room routes: " + bad.join("; "));
}
