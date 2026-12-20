#!/usr/bin/env node
/* WHETHER THE ROOM'S SITE MAY DEPLOY WHILE A CUT IS IN FLIGHT - one decision, in one place, so it can be
 * proved instead of read. The rule lives in the deploy workflow as a step that used to hold whenever any cut
 * run was in flight, and on 2026-12-20 that deadlocked with the cut: the cut waited for the host, the host held
 * for the cut. Twice that night a gate passed without proving it could fail, so the decision is a function with
 * a fixture beside it (room-deploy-hold.test.mjs), and --legacy reproduces the behaviour this replaced so the
 * fixture can show the difference rather than assert it.
 *
 * The rule, in the order it is applied:
 *   no cut in flight                                   the site may deploy
 *   the cut's publish job concluded success            the app has landed; the site may follow it
 *   the cut is older than the bound                    a cut waiting for a runner is not a cut building; the
 *                                                      site goes, and says which cut it went past and for how long
 *   otherwise                                          hold: the app is still being built and the site follows it
 *
 * Usage: room-deploy-hold.mjs --cut <id|none> --publish <status/conclusion|none> --age-minutes <n>
 *                               [--max-minutes 20] [--version <v>] [--legacy] [--github-env]
 * Prints HELD=<0|1> and WHY=<one sentence>. Exit 0 always: this is a decision, not a verdict.
 */
const args = process.argv.slice(2);
const opt = (name, dflt) => {
  const i = args.indexOf(`--${name}`);
  if (i < 0) return dflt;
  const v = args[i + 1];
  return v === undefined || v.startsWith("--") ? true : v;
};

export function decide({ cut, publish, ageMinutes, maxMinutes = 20, version = "", legacy = false }) {
  const has = cut && cut !== "none";
  if (!has) {
    return { held: false, why: "no cut for this product is in flight, so the site follows the tree as it is" };
  }
  if (legacy) {
    return { held: true, why: `NOT DEPLOYING ${version}: a cut for this product is in flight (run ${cut}).` };
  }
  if (publish === "completed/success") {
    return {
      held: false,
      why: `NOT HELD: cut ${cut} has published its release and its pointer (publish completed/success), so the app has landed and the site may follow it with ${version}.`,
    };
  }
  if (Number(ageMinutes) > Number(maxMinutes)) {
    return {
      held: false,
      why: `NOT HELD: the cut has been in progress ${ageMinutes} minutes (run ${cut}, publish ${publish}), so the site is not being held behind it any longer. This deploy carries ${version} and the next cut will match it.`,
    };
  }
  return {
    held: true,
    why: `NOT DEPLOYING ${version}: a cut for this product is in flight (run ${cut}, publish ${publish}, age ${ageMinutes}m).`,
  };
}

const isMain = process.argv[1] && process.argv[1].endsWith("room-deploy-hold.mjs");
if (isMain) {
  const facts = {
    cut: String(opt("cut", "none")),
    publish: String(opt("publish", "none")),
    ageMinutes: Number(opt("age-minutes", "0")),
    maxMinutes: Number(opt("max-minutes", "20")),
    version: String(opt("version", "")),
    legacy: Boolean(opt("legacy", false)),
  };
  const d = decide(facts);
  console.log(`HELD=${d.held ? 1 : 0}`);
  console.log(`WHY=${d.why}`);
  if (opt("github-env", false) && d.held) {
    const fs = await import("node:fs");
    const env = process.env.GITHUB_ENV;
    if (env) fs.appendFileSync(env, `HELD=1\nHELD_VERSION=${facts.version}\n`);
  }
}
