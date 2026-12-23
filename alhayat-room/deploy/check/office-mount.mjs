/* THE TWO FLAGS, PROVED SEPARATELY.
   Run: node alhayat-room/deploy/check/office-mount.mjs
   The desk and the webhook are two different risks: the desk is staff work behind a session, the webhook is
   traffic from Meta that cannot be un-received. Until 2026-12-23 one flag moved both, so opening the desk for
   one staff account would also have opened the webhook. These cases pin the split, and the third one is the
   one that goes red if the webhook ever stops reading its own flag. */
import { officeRoute } from "../src/index.js";

let failed = 0;
const eq = (what, got, want) => { if (got === want) console.log("PASS  " + what); else { failed++; console.log("FAIL  " + what + ": got " + got + ", want " + want); } };

const OFF = {};
const DESK = { AH_MAKTAB: "1" };
const BOTH = { AH_MAKTAB: "1", AH_MAKTAB_WEBHOOK: "1" };

eq("both flags off: /maktab is not found", officeRoute("/maktab", OFF), "none");
eq("both flags off: /api is not found", officeRoute("/api/threads", OFF), "none");
eq("both flags off: /webhook is not found", officeRoute("/webhook", OFF), "none");
eq("desk open, webhook off: /maktab is served", officeRoute("/maktab", DESK), "maktab");
eq("desk open, webhook off: /api is served (and answers 401 to a caller with no session, inside the inbox)",
  officeRoute("/api/threads", DESK), "api");
eq("desk open, webhook off: /webhook is NOT found - this is the case that fails if the webhook stops reading its own flag",
  officeRoute("/webhook", DESK), "none");
eq("both on: /webhook is served", officeRoute("/webhook", BOTH), "webhook");
eq("a page that is not the office is untouched", officeRoute("/", OFF), "asset");

console.log(failed ? "\n" + failed + " case(s) failed" : "\nall cases pass");
process.exit(failed ? 1 : 0);
