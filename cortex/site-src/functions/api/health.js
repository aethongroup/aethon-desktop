// GET /api/health - a real health answer, not the SPA page.
//
// Before this route existed the single-page fallback answered /api/health with index.html and a 200,
// so a monitor could not tell a healthy site from a broken one. The build id is read from the
// deployed sw.js at request time rather than typed into a constant, because a hand-bumped version
// in a health field is a field that lies.
export async function onRequestGet({env, request}) {
  let build = '';
  try {
    const r = await env.ASSETS.fetch(new URL('/sw.js', request.url));
    const t = await r.text();
    const m = t.match(/cortex-([0-9]{8,})/) || t.match(/OMNI_BUILD[^0-9]*([0-9]{8,})/);
    if (m) build = m[1];
  } catch (e) {}
  return new Response(JSON.stringify({ok: true, service: 'cortex', build, checked: new Date().toISOString()}), {
    headers: {'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store'}
  });
}
