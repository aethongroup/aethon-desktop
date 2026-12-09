/* Shared bits for the reconstructed FORGE API routes.
   Every JSON route the live site serves sets exactly these two headers and nothing else:
   cache-control: no-store, vary: Origin. No CORS allow header, no CSP, no security headers. */
export const JSON_HEADERS = {
  'content-type': 'application/json',
  'cache-control': 'no-store',
  'vary': 'Origin',
};

/* The live site answers a rejected body with exactly this: status 400, content-type
   application/json, body {"error":"bad"} (15 bytes). */
export function bad() {
  return new Response('{"error":"bad"}', { status: 400, headers: JSON_HEADERS });
}

/* A well-formed request that the reconstruction cannot serve. It says so, with the
   fields it would need, instead of inventing a plausible answer. */
export function notReconstructed(route, unknowns) {
  return new Response(
    JSON.stringify({ error: 'not_reconstructed', route, unknown: unknowns }),
    { status: 501, headers: JSON_HEADERS }
  );
}

export async function readJson(request) {
  try {
    const text = await request.text();
    if (!text) return null;
    const v = JSON.parse(text);
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
  } catch (e) {
    return null;
  }
}

/* A 405 on the live host is not bare: because Pages answers it outside the route handler it also
   picks up the site's static header rules. Measured: vary: Origin, access-control-allow-origin: *,
   referrer-policy: no-referrer, x-content-type-options: nosniff, empty body. */
export const METHOD_HEADERS = {
  'vary': 'Origin',
  'access-control-allow-origin': '*',
  'referrer-policy': 'no-referrer',
  'x-content-type-options': 'nosniff',
};

export function methodNotAllowed() {
  return new Response(null, { status: 405, headers: METHOD_HEADERS });
}

export function noContent() {
  return new Response(null, { status: 204, headers: { vary: 'Origin' } });
}
