/* The esbuild options for the served bundle, in one place.
 *
 * They were inline in build.mjs, and tools/guard-bundle-freshness.mjs has to build the same bundle to
 * compare it with the committed one. Two copies of these options would mean the guard measures a
 * different build than the one that ships, and the day they drift the guard reports a fault that is
 * its own. Read by both, so they cannot disagree.
 */
export const BUNDLE_OPTIONS = {
  entryPoints: ['src/main.js'],
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2020',
};
