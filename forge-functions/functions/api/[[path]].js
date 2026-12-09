/* Anything else under /api/ - reconstructed from what the live host does.
   Measured on 2026-12-09 (aethonforge.pages.dev):
     GET, HEAD        -> the site's own 404 page (2,382 bytes, text/html) with vary: Origin added
     OPTIONS          -> 204, empty body, vary: Origin
     POST/PUT/DELETE/PATCH -> 405, empty body, vary: Origin
   This is why /api/auth/providers answers 404 on GET and 405 on everything else on the live host:
   there is no auth route there, and the app proxies /api/auth/* to another host anyway. */
export async function onRequest(context) {
  const m = context.request.method.toUpperCase();
  if (m === 'OPTIONS') return new Response(null, { status: 204, headers: { vary: 'Origin' } });
  if (m === 'GET' || m === 'HEAD') {
    const res = await context.next();
    const h = new Headers(res.headers);
    h.set('vary', 'Origin');
    return new Response(res.body, { status: res.status, headers: h });
  }
  return new Response(null, { status: 405, headers: {
    'vary': 'Origin',
    'access-control-allow-origin': '*',
    'referrer-policy': 'no-referrer',
    'x-content-type-options': 'nosniff',
  } });
}
