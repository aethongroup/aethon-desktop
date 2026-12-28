/* Every unmatched /api path answers JSON, whatever its shape.
 *
 * The root catch-all cannot cover this on its own: it only rewrites paths that end in a file extension, so
 * /api/nope - a route that simply does not exist - was still answered by the site's HTML fallback, and on
 * 2026-12-28 it answered 200 with the shell. A caller that parses the body got a web page and no error. This
 * function owns /api/* so the answer is a JSON document for every method and every shape, and a missing route
 * reads as a missing route.
 *
 * Same file as CORTEX's (cortex/site-src/functions/api/[[path]].js). A route added under /api/ later is a
 * function of its own and takes precedence over this catch-all, so this does not shadow anything.
 */
export async function onRequest(context) {
  const url = new URL(context.request.url);
  return new Response(JSON.stringify({ error: 'not found', path: url.pathname }), {
    status: 404,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}
