// GET /api/health - a real health answer, not the SPA page.
//
// Before this route existed the single-page fallback answered /api/health with index.html and a 200,
// so a monitor could not tell a healthy site from a broken one.
//
// The build id here is the same value the page stamp carries, because it is the same file: build.mjs
// writes public/version.json from build-id.py's one derivation, /version.json serves that file, and
// tools/guard-build-stamp.mjs refuses a build whose sw.js cache name or <meta name="build"> disagrees
// with it. This route imports that file, so it cannot answer a second number.
//
// The first version of this route re-derived the id from the deployed sw.js with a regex for 8+ digits.
// Ids became va3e5016 (a letter first), the pattern stopped matching, the catch swallowed it, and a live
// deployment served build:"" - an endpoint that answered "which deployment am I reading" with nothing.
// A second derivation is a second answer; this one is the file itself.
//
// It is empty in exactly one case: a tree whose version.json carries no id, which is a build that
// genuinely has none. tools/release/deploy-cortex.sh refuses to publish one.
import version from '../../public/version.json';

const build = typeof version?.build === 'string' ? version.build : '';

export async function onRequestGet() {
  return new Response(JSON.stringify({ok: true, service: 'cortex', build, checked: new Date().toISOString()}), {
    headers: {'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store'}
  });
}
