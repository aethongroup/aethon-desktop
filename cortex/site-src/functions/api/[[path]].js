/* Every unmatched /api path answers JSON, whatever its shape.
   The root catch-all cannot cover this on its own: it only rewrites paths that end in a file extension,
   so /api/nope (a route that simply does not exist) passed through to the site's HTML fallback with a 404
   on it. A caller that parses the body got a web page. This function owns /api/* so the answer is a JSON
   document for every method and every shape, and a missing route reads as a missing route. */
export async function onRequest(context) {
  const url = new URL(context.request.url);
  return new Response(JSON.stringify({ error: 'not found', path: url.pathname }), {
    status: 404,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}
