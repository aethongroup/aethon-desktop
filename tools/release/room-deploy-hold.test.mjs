#!/usr/bin/env node
/* THE GATE'S FOUR PLANTED CASES, and the one thing that makes them a proof: the same cases are run against
 * the behaviour this replaced (--legacy: hold whenever a cut run is in flight) and at least one of them must
 * come out the other way. A fixture that passes against both is a fixture that cannot see the change. */
import { decide } from "./room-deploy-hold.mjs";

let fail = 0;
const ok = (name, cond, got) => {
  if (cond) console.log(`PASS ${name}`);
  else { console.log(`FAIL ${name}${got ? ` - got ${got}` : ""}`); fail++; }
};

const cases = [
  { name: "no cut in flight: the site may deploy", facts: { cut: "none", publish: "none", ageMinutes: 0 }, want: false },
  { name: "cut published its release and pointer: the site may follow", facts: { cut: "50665444060", publish: "completed/success", ageMinutes: 30 }, want: false },
  { name: "cut building and young: hold", facts: { cut: "50660513885", publish: "in_progress/-", ageMinutes: 5 }, want: true },
  { name: "cut in a queue past the bound: the site goes", facts: { cut: "50660513885", publish: "in_progress/-", ageMinutes: 42 }, want: false },
  { name: "cut exactly at the bound: still hold", facts: { cut: "x", publish: "in_progress/-", ageMinutes: 20 }, want: true },
  { name: "cut failed to publish and is young: hold", facts: { cut: "x", publish: "completed/failure", ageMinutes: 3 }, want: true },
];

for (const c of cases) {
  const d = decide({ ...c.facts, version: "1.5.56" });
  ok(c.name, d.held === c.want, `held=${d.held} why=${d.why}`);
}

const legacyDiff = cases
  .map((c) => ({ c, old: decide({ ...c.facts, version: "1.5.56", legacy: true }), now: decide({ ...c.facts, version: "1.5.56" }) }))
  .filter((x) => x.old.held !== x.now.held);
ok("the fixture can see the change: the old behaviour disagrees on at least two cases", legacyDiff.length >= 2, `disagreed on ${legacyDiff.length}`);
ok(
  "the old behaviour would have held the published cut and the cut past the bound",
  legacyDiff.some((x) => x.c.facts.publish === "completed/success") && legacyDiff.some((x) => x.c.facts.ageMinutes === 42),
  JSON.stringify(legacyDiff.map((x) => x.c.name))
);
ok("no-cut case is the same in both behaviours", decide({ cut: "none", publish: "none", ageMinutes: 0 }).held === decide({ cut: "none", publish: "none", ageMinutes: 0, legacy: true }).held);

console.log(fail ? `SELFTEST FAIL (${fail})` : "SELFTEST PASS");
process.exit(fail ? 1 : 0);
