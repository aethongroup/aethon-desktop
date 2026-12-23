#!/usr/bin/env node
/* THE PIN IS HASHED SLOWLY - BUT ONLY AS SLOWLY AS THE PLAN CAN AFFORD, AND WITH A SECRET THE STORE DOES NOT HOLD.
 *
 * Measured 2026-12-23: PBKDF2 at 210,000 iterations is 43 ms of CPU, the free plan gives 10 ms, and every account
 * CREATE on the live Worker answered HTTP 500 (error 1101) for five and a half hours while existing accounts kept
 * logging in on the old single-digest form. The count is a var now, and a pepper from the Worker's env is mixed
 * into the password so a dump of the Durable Object alone cannot walk a four-digit PIN offline.
 *
 * What this check plants, because each one is a way to lock a student out:
 *   - create then log in, with the pepper set;
 *   - an account made WITHOUT the pepper (the hour before it existed) still logs in, and is upgraded on that login;
 *   - an account on the original single SHA-256 form still logs in, and is upgraded;
 *   - a wrong PIN is still wrong, on both forms;
 *   - the iteration count comes from AH_PIN_ITERS and is clamped, so a typo cannot make a Worker that cannot create.
 *
 * Usage: node check/account-hash.mjs
 */
import { Room } from "../deploy/src/room.js";

const fails = [];
const store = new Map();
const ctx = { storage: { get: async (k) => store.get(k), put: async (k, v) => { store.set(k, v); }, list: async () => new Map() } };
const post = async (env, body) => {
  const room = new Room(ctx, env);
  const res = await room.account({ json: async () => body });
  return { status: res.status, body: await res.json() };
};

const PEPPER = "pepper-for-the-check";
const env = { AH_PEPPER: PEPPER, AH_PIN_ITERS: "12000" };

/* 1. create then log in, with the pepper */
let r = await post(env, { mode: "create", name: "student one", pin: "4821" });
if (!r.body.ok || !r.body.token) fails.push("create with a pepper did not return a token");
const acc1 = store.get("acc:student one");
if (!acc1 || acc1.pep !== 1) fails.push("an account created with a pepper is not marked pep:1");
if (acc1 && acc1.iters !== 12000) fails.push(`AH_PIN_ITERS was not honoured: the account says iters ${acc1 && acc1.iters}`);
r = await post(env, { mode: "login", name: "student one", pin: "4821" });
if (!r.body.ok) fails.push("login on an account created with the pepper failed");
r = await post(env, { mode: "login", name: "student one", pin: "9999" });
if (r.body.ok || r.body.error !== "wrong_pin") fails.push("a wrong PIN was not refused on a peppered account");

/* 2. an account made WITHOUT the pepper still logs in, and is upgraded */
store.set("acc:no pepper", { name: "no pepper", salt: "saltsalt", alg: "pbkdf2-sha256", iters: 12000, pep: 0,
  hash: await new Room(ctx, { AH_PIN_ITERS: "12000" }).hash("saltsalt", "1357", false), token: "tok-old", progress: {}, view: {} });
r = await post(env, { mode: "login", name: "no pepper", pin: "1357" });
if (!r.body.ok) fails.push("an account hashed without the pepper could not log in once the pepper existed");
if (store.get("acc:no pepper").pep !== 1) fails.push("a pepperless account was not upgraded on its next login");
r = await post(env, { mode: "login", name: "no pepper", pin: "1357" });
if (!r.body.ok) fails.push("the upgraded account could not log in again");

/* 3. the original single-digest form still logs in, and is upgraded */
const legacySalt = "legacysalt";
const legacyHash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(legacySalt + "|" + "2468")))]
  .map((b) => b.toString(16).padStart(2, "0")).join("");
store.set("acc:legacy", { name: "legacy", salt: legacySalt, hash: legacyHash, token: "tok-legacy", progress: {}, view: {} });
r = await post(env, { mode: "login", name: "legacy", pin: "2468" });
if (!r.body.ok) fails.push("an account on the original SHA-256 form could not log in");
if (store.get("acc:legacy").alg !== "pbkdf2-sha256" || store.get("acc:legacy").pep !== 1) fails.push("the legacy account was not upgraded on login");
r = await post(env, { mode: "login", name: "legacy", pin: "1111" });
if (r.body.ok) fails.push("a wrong PIN was accepted on the legacy form");

/* 4. the count is clamped, so a typo cannot make a Worker that cannot create */
const wild = new Room(ctx, { AH_PIN_ITERS: "999999999" });
if (wild.iters() !== 100000) fails.push(`AH_PIN_ITERS is not clamped to the measured platform maximum: ${wild.iters()}`);
/* THE CEILING IS THE PLATFORM'S, AND IT WAS MEASURED: 100,000 iterations answer 200 three times, 100,001 answers
   500 three times, 99,999 answers 200 three times on the live Worker. A count above it is not slower, it is a
   thrown exception and a 500 on every create - which is what happened for five and a half hours on 2026-12-23. */
if (Room.PIN_ITERS_MAX !== 100000) fails.push(`PIN_ITERS_MAX is ${Room.PIN_ITERS_MAX}, not the measured 100000`);
const none = new Room(ctx, {});
if (none.iters() !== Room.PIN_ITERS_DEFAULT) fails.push(`the default iteration count is ${none.iters()}, not ${Room.PIN_ITERS_DEFAULT}`);
const typo = new Room(ctx, { AH_PIN_ITERS: "lots" });
if (typo.iters() !== Room.PIN_ITERS_DEFAULT) fails.push("a non-numeric AH_PIN_ITERS did not fall back to the default");

if (fails.length) { console.error("FAIL:\n - " + fails.join("\n - ")); process.exit(1); }
console.log(`ok: pepper and legacy accounts both log in and upgrade, wrong PINs refused, iterations ${Room.PIN_ITERS_DEFAULT} by default, clamped at the measured platform ceiling ${Room.PIN_ITERS_MAX}`);
