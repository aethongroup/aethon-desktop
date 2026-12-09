/* GET /api/health - reconstructed.
   Live: 200, application/json; charset=utf-8, 44 bytes,
   {"ok":true,"service":"forge","build":"v147"}, cache-control: no-store, vary: Origin.
   The build is read from the deployed sw.js (it carries `const C="forge-v147"`) rather than
   typed into a constant, because a hand-bumped build field is a field that lies. */
import { methodNotAllowed, noContent } from './_shared.js';

export async function onRequestGet({ env, request }) {
  let build = '';
  try {
    const r = await env.ASSETS.fetch(new URL('/sw.js', request.url));
    const t = await r.text();
    const m = t.match(/forge-(v[0-9][0-9.]*)/);
    if (m) build = m[1];
  } catch (e) {}
  return new Response(JSON.stringify({ ok: true, service: 'forge', build }), {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'vary': 'Origin',
    },
  });
}

/* GET only, like the live host: OPTIONS is 204, every other method is 405 with the site's headers.
   HEAD is deliberately not handled - on the live host it falls through to the static 404 page. */
export async function onRequest(context) {
  const m = context.request.method.toUpperCase();
  if (m === 'GET') return onRequestGet(context);
  if (m === 'HEAD') {
    /* On the live host HEAD is not routed to the function at all: it falls through to the static
       404 page, and the /api catch-all adds vary: Origin on the way out. */
    const res = await context.next();
    const h = new Headers(res.headers);
    h.set('vary', 'Origin');
    return new Response(res.body, { status: res.status, headers: h });
  }
  if (m === 'OPTIONS') return noContent();
  return methodNotAllowed();
}
