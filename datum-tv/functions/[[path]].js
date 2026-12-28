/* Unknown paths must not answer 200 with the shell.
 *
 * Measured 2026-12-28 12:08 EET: this site answered /nope.json, /nope-xyz.js and /missing/app.js with 200 and
 * 3.9 KB of index.html. The status said the file was there and the body was the page, so a program that asked
 * for data read success and got something it cannot parse - and a person reading a monitor saw a healthy site.
 * The SPA fallback that does this is deliberate for page routes, and it stays exactly as it is for them.
 *
 * So: ask Pages first (context.next() serves a real asset, and a real .json document comes back as JSON), then
 * only when the answer is HTML for a path that looks like a file, say 404 in a type the caller can act on.
 * Extensionless paths and .html are left alone, so real pages and deep links keep working.
 *
 * The same shape is already live on CORTEX (cortex/site-src/functions/[[path]].js), which is the site this
 * repository's own catch-all audit reads as holding the contract. The rule is written in
 * docs/RULE-a-blank-is-not-an-answer.md, "The third case: a catch-all is not a route".
 */
export async function onRequest(context) {
  const res = await context.next();
  const url = new URL(context.request.url);
  const last = url.pathname.split('/').pop() || '';
  if (!/\.[a-z0-9]{1,8}$/i.test(last) || /\.html?$/i.test(last)) return res;
  const type = (res.headers.get('content-type') || '').toLowerCase();
  if (res.status !== 404 && !type.startsWith('text/html')) return res;
  return new Response(JSON.stringify({ error: 'not found', path: url.pathname }), {
    status: 404,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}
