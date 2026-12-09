/* GET /api/ai-status - reconstructed.
   Live: 200, application/json (no charset), 24 bytes, {"ok":true,"backends":3},
   cache-control: no-store, vary: Origin. GET only: POST is 405, OPTIONS is 204, HEAD
   falls through to the static 404.
   The count is the number of provider keys actually configured, not a constant. The live
   deployment carries exactly three: COHERE_API_KEY, GEMINI_API_KEY, GROQ_API_KEY. */
import { methodNotAllowed, noContent } from './_shared.js';

const BACKENDS = ['COHERE_API_KEY', 'GEMINI_API_KEY', 'GROQ_API_KEY'];

export async function onRequestGet({ env }) {
  const backends = BACKENDS.filter((k) => {
    const v = env && env[k];
    return typeof v === 'string' && v.trim() !== '';
  }).length;
  return new Response(JSON.stringify({ ok: true, backends }), {
    headers: {
      'content-type': 'application/json',
      'cache-control': 'no-store',
      'vary': 'Origin',
    },
  });
}

export async function onRequestOptions() {
  return noContent();
}

/* GET only, like the live host: POST and everything else are 405 with the site's headers,
   OPTIONS is 204, HEAD falls through to the static 404 page. */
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
