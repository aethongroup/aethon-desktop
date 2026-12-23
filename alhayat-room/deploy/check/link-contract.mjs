/* THE LINKING CONTRACT, PROVED ON THE ROOM'S OWN CODE.
   Run: node alhayat-room/deploy/check/link-contract.mjs
   The Durable Object's storage is SQLite (wrangler.jsonc declares Room as new_sqlite_classes), so the room's
   own methods are run here against a real SQLite engine - node:sqlite - rather than against a mock that would
   agree with whatever the code did. Every property the contract names has a case below, including the two that
   cannot be seen by reading the code: a second redemption under a race, and the throttle's Nth attempt. */
import { DatabaseSync } from "node:sqlite";
import { createHash, randomBytes } from "node:crypto";
import { Room } from "../src/room.js";

let failed = 0;
const ok = (cond, what) => { if (cond) console.log("PASS  " + what); else { failed++; console.log("FAIL  " + what); } };

function makeRoom(bridgeKey = "bridge-key-for-the-test") {
  const db = new DatabaseSync(":memory:");
  const kv = new Map();
  const ctx = { storage: {
    get: async (k) => kv.get(k),
    put: async (k, v) => { kv.set(k, v); },
    delete: async (k) => { kv.delete(k); },
    list: async ({ prefix } = {}) => new Map([...kv].filter(([k]) => !prefix || k.startsWith(prefix))),
    sql: { exec: (q, ...p) => {
      const st = db.prepare(q);
      if (/^\s*(create|insert|delete|update|alter|drop)/i.test(q) && !/returning/i.test(q)) { st.run(...p); return []; }
      return st.all(...p);
    } },
  } };
  const room = new Room(ctx, { BRIDGE_KEY: bridgeKey });
  room.history = [];
  return { room, kv };
}
const req = (body, headers = {}) => ({
  headers: { get: (k) => (headers[k.toLowerCase()] === undefined ? null : headers[k.toLowerCase()]) },
  json: async () => body,
});
const body = async (r) => r.json();

const { room, kv } = makeRoom();
await room.ensure();
kv.set("tok:session-of-saeed", "saeed");
kv.set("acc:saeed", { name: "saeed" });

/* 1. a code is minted only for a signed-in session */
let r = await room.linkCode(req({}), {});
ok(r.status === 401 && (await body(r)).error === "no_session", "no session: /link/code answers 401 no_session");

/* 2. the code's shape, and ten minutes */
r = await room.linkCode(req({ token: "session-of-saeed" }), {});
const minted = await body(r);
const plain = minted.code.replace(/-/g, "").slice(3);
ok(/^AHR(-[0-9A-HJKMNP-TV-Z]{6}){4}$/.test(minted.code), "the code is AHR- plus four groups of six Crockford characters");
ok(plain.length === 24, "24 characters behind the prefix (" + plain.length + ")");
const ttl = (Date.parse(minted.expiresAt) - Date.now()) / 60000;
ok(ttl > 9.9 && ttl <= 10.0, "expires in ten minutes, not more (" + ttl.toFixed(3) + " min)");

/* 3. only the hash is stored */
const hash = createHash("sha256").update(plain).digest("hex");
const rows = [...room.ctx.storage.sql.exec("SELECT code_hash, name, expires_at, consumed_at FROM link_codes")];
ok(rows.length === 1 && rows[0].code_hash === hash, "the stored row is sha256(code), not the code");
ok(JSON.stringify([...kv.keys()]).indexOf(plain) === -1, "the plain code is in no storage key");

/* 4. redeem needs the bridge key */
r = await room.linkRedeem(req({ code: minted.code, chatId: "111" }, { "x-bridge-key": "wrong" }), {});
ok(r.status === 403 && (await body(r)).error === "forbidden", "a wrong bridge key is 403 forbidden");

/* 5. a good redemption, and the token it hands back is not the account's */
r = await room.linkRedeem(req({ code: minted.code, chatId: "111" }, { "x-bridge-key": "bridge-key-for-the-test" }), {});
const good = await body(r);
ok(good.ok === true && good.name === "saeed", "a good redemption answers ok with the account's name");
ok(good.token && good.token !== "session-of-saeed", "the token is not the account's session credential");
ok((await room.accNameOf(good.token)) === "saeed", "the scoped token authenticates the room's own routes");
const tokRows = [...room.ctx.storage.sql.exec("SELECT name, chat_id FROM link_tokens WHERE token = ?", good.token)];
ok(tokRows.length === 1 && tokRows[0].chat_id === "111", "the scoped token is recorded with the chat it was issued to, so it can be revoked on its own");

/* 6. single use */
r = await room.linkRedeem(req({ code: minted.code, chatId: "111" }, { "x-bridge-key": "bridge-key-for-the-test" }), {});
ok((await body(r)).error === "used", "the second redemption of the same code answers used");

/* 7. expired, and unknown, are told apart in the room and collapsed by the bridge */
const second = await body(await room.linkCode(req({ token: "session-of-saeed" }), {}));
const secondPlain = second.code.replace(/-/g, "").slice(3);
room.ctx.storage.sql.exec("UPDATE link_codes SET expires_at = ? WHERE code_hash = ?",
  new Date(Date.now() - 1000).toISOString(), createHash("sha256").update(secondPlain).digest("hex"));
r = await room.linkRedeem(req({ code: second.code, chatId: "222" }, { "x-bridge-key": "bridge-key-for-the-test" }), {});
ok((await body(r)).error === "expired", "a code past its ten minutes answers expired");
r = await room.linkRedeem(req({ code: "AHR-7Q2M4X-9BKD3T-5VWX8Z-2HJ4NP", chatId: "333" }, { "x-bridge-key": "bridge-key-for-the-test" }), {});
ok((await body(r)).error === "unknown", "a code nobody minted answers unknown");

/* 8. THE RACE: two redemptions of one code at the same moment. Exactly one may win. */
const third = await body(await room.linkCode(req({ token: "session-of-saeed" }), {}));
const both = await Promise.all([
  room.linkRedeem(req({ code: third.code, chatId: "444" }, { "x-bridge-key": "bridge-key-for-the-test" }), {}).then(body),
  room.linkRedeem(req({ code: third.code, chatId: "555" }, { "x-bridge-key": "bridge-key-for-the-test" }), {}).then(body),
]);
ok(both.filter((x) => x.ok).length === 1, "two simultaneous redemptions: exactly one wins (" + both.map((x) => x.ok).join(",") + ")");

/* 9. THE THROTTLE: the Nth miss from one chat is refused, and the count is in one statement so two callers
      cannot both read a zero. Five misses are allowed in the ten-minute window; the sixth is too_many. */
let lastErr = null;
for (let i = 0; i < 6; i++) {
  const ans = await body(await room.linkRedeem(req({ code: "AHR-0000" + String(i).repeat(4) + "-0000" + String(i).repeat(4) + "-0000", chatId: "666" },
    { "x-bridge-key": "bridge-key-for-the-test" }), {}));
  lastErr = ans.error;
}
ok(lastErr === "too_many", "the sixth miss from one chat answers too_many (last: " + lastErr + ")");
const n = [...room.ctx.storage.sql.exec("SELECT n FROM link_attempts WHERE key = ?", "chat:666")];
ok(n.length === 1 && Number(n[0].n) === 6, "the counter is the room's own, and it counted every attempt (" + (n[0] && n[0].n) + ")");

/* 10. THE GRANT DIES WITH THE ACCOUNT'S LIFE IN THE ROOM. An account marked dormant loses its linked tokens,
       and the student's own session is untouched by that. */
const { room: room2, kv: kv2 } = makeRoom();
await room2.ensure();
kv2.set("tok:session-of-nour", "nour");
kv2.set("acc:nour", { name: "nour", lastSeen: Date.now() - 400 * 24 * 3600 * 1000 });
const c2 = await body(await room2.linkCode(req({ token: "session-of-nour" }), {}));
const t2 = await body(await room2.linkRedeem(req({ code: c2.code, chatId: "777" }, { "x-bridge-key": "bridge-key-for-the-test" }), {}));
ok(t2.ok === true && (await room2.accNameOf(t2.token)) === "nour", "a scoped token authenticates before the sweep");
await room2.ctx.storage.put("sweepAt", 0);
await room2.sweepDormant();
ok((await room2.accNameOf(t2.token)) === null, "after the dormant sweep the scoped token no longer authenticates");
ok((await room2.accNameOf("session-of-nour")) === "nour", "and the student's own session still does");
const rev = [...room2.ctx.storage.sql.exec("SELECT revoked_at FROM link_tokens WHERE token = ?", t2.token)];
ok(rev.length === 1 && rev[0].revoked_at, "the revocation is recorded, so it can be seen and audited");

console.log(failed ? "\n" + failed + " case(s) failed" : "\nall cases pass");
process.exit(failed ? 1 : 0);
