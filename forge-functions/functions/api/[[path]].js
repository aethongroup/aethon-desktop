/* Anything else under /api/ - reconstructed from what the live host does, and then corrected.
   Measured on 2026-12-09 (aethonforge.pages.dev):
     GET, HEAD        -> the site's own 404 page (2,382 bytes, text/html) with vary: Origin added
     OPTIONS          -> 204, empty body, vary: Origin
     POST/PUT/DELETE/PATCH -> 405, empty body, vary: Origin
   This is why /api/auth/providers answers 404 on GET and 405 on everything else on the live host:
   there is no auth route there, and the app proxies /api/auth/* to another host anyway.

   THE 404 PAGE WAS A MEASUREMENT, NOT A DECISION. A client that asks /api/<anything> for JSON and is
   handed the site's HTML gets a parse error inside the app, which reads as a broken product rather than as
   a missing route - the same defect cortex/site-src/functions/[[path]].js was fixed for on 2026-12-08, when
   a <script src> got the shell back and failed as a syntax error. So the shape here follows that one: ask
   Pages first, keep anything that is a real asset, and turn an HTML answer for an /api/ path into JSON the
   caller can act on. A real .json file under /api/ still passes through untouched, and the status for a
   path with no handler is 404 not_found - this route exists to say "no such route", not to deny that the
   API is up. */
export async function onRequest(context) {
  const m = context.request.method.toUpperCase();
  if (m === 'OPTIONS') return new Response(null, { status: 204, headers: { vary: 'Origin' } });
  if (m === 'GET' || m === 'HEAD') {
    const res = await context.next();
    const type = (res.headers.get('content-type') || '').toLowerCase();
    if (res.status !== 404 && !type.startsWith('text/html')) {
      const h = new Headers(res.headers);
      h.set('vary', 'Origin');
      return new Response(res.body, { status: res.status, headers: h });
    }
    const body = JSON.stringify({ error: 'not_found', path: new URL(context.request.url).pathname });
    return new Response(m === 'HEAD' ? null : body, {
      status: 404,
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
        'vary': 'Origin',
        'access-control-allow-origin': '*',
      },
    });
  }
  return new Response(null, { status: 405, headers: {
    'vary': 'Origin',
    'access-control-allow-origin': '*',
    'referrer-policy': 'no-referrer',
    'x-content-type-options': 'nosniff',
  } });
}
