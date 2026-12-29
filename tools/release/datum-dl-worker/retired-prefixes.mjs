/* Retired tag prefixes: the names a product shipped under before it was renamed, per platform.
   This is a fact about the ROUTER that only tooling reads - the generator's retired-prefix comparison
   and the parity table - so it does not live in worker.js. It used to, and that was a check that could
   never pass: an unused top-level declaration is dropped by the bundler, so the deployed script never
   carried it, and the drift check compared a source file to a built artifact and reported the
   deployment as stale forever. The declaration is checked where it lives, and what ships is compared
   to what ships.

THE RETIRED TAG PREFIXES, as data. Nothing in this file reads it: no route is built from it, and no
   prefix in it is added to PRODUCTS above, so /version and /dl answer exactly what they answered
   before it existed. It exists so the two tables that have to agree about retired names - this router
   and tools/release/version-parity.mjs - read ONE declaration instead of each carrying its own opinion.
   Measured cost of the split on 2026-12-14: parity gained omniverse-desktop-v and the router's family
   list did not, the two tables then disagreed, and the change was reverted. A cut under a retired
   prefix that no list carries is invisible: it reads as a lag that never heals, forever.
   
   shape: { product: { plat: ["retired-prefix", ...] } }
   cortex was omniverse until the rename; omniverse-desktop-v carries its real desktop releases
   (v3.1.1, 30 November). ident was sentrix, and its three retired families are still what installs
   in the wild ask for.

*/

/* THE SENTRIX ANDROID LINE IS CLOSED, 2026-12-29. ident.android's retired prefix below is the family
   installs in the wild still ask for, so it keeps being served and its tags are untouched. What is gone is
   the workflow that could still CUT a new tag in it: pub-sentrix-android.yml, pinned to the 1.2.0 payload,
   whose tag sentrix-android-v1.2.0 did not exist and would have been created by any dispatch. app.sentrix is
   cut by ident-android.yml as ident-android-v, and the versionCode scales do not agree - the retired family
   ended at 2.2.15 with code 23 while IDENT publishes 20000-and-up (2.2.101 is 20301) - so a new tag there
   would be refused as a downgrade on every phone carrying IDENT and its only route would be uninstall. */
export const RETIRED_PREFIXES = {
  cortex: { desk: ["omniverse-desktop-v"], mac: ["omniverse-desktop-v"] },
  ident: { desk: ["sentrix-v"], mac: ["sentrix-mac-v"], android: ["sentrix-android-v"] }
};
