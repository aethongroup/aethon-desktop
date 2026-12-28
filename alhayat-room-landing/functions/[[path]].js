/* A PATH THAT CANNOT EXIST MUST ANSWER DATA, NOT THE LANDING PAGE.
 *
 * Measured 2026-12-28: alhayat-room.pages.dev answers every path with its landing page - /version.json and
 * /build.json both answer 200 with the doctype. A program that asks for data reads success and gets a page it
 * cannot parse, and a monitor that checks the status sees a healthy site. That is the defect written in
 * aethon-desktop's docs/RULE-a-blank-is-not-an-answer.md, "The third case: a catch-all is not a route", and it
 * is the same one the hub's handout page carried until this function was added there.
 *
 * The shell is deliberate for every page route this site owns, so those are left exactly as they are: only a
 * path that asks for data is touched. A real document is served before this function can see it, and a real
 * JSON answer from a route is returned untouched - the rule is that a data path never comes back as the HTML
 * shell, not that every data path is a 404.
 *
 * The shape is the one already live on CORTEX, DATUM TV and the Al-Hayat handout page
 * (cortex/site-src/functions/[[path]].js, datum-tv/functions/[[path]].js, alhayat-handout/functions/[[path]].js).
 */
export async function onRequest(context) {
  const res = await context.next();
  const url = new URL(context.request.url);
  const p = url.pathname;
  /* A PATH WITH AN EXTENSION IS A FILE, NEVER A PAGE. main's ruling, 2026-12-28: a browser that asks for a .js and
     gets the shell tries to execute the shell, which is worse than a 404. So a data path is an /api/ route or any
     path whose last segment carries an extension; a path without one is a route and keeps the shell. */
  const last = p.slice(p.lastIndexOf('/') + 1);
  const isData = /^\/api\//.test(p) || /\.[a-z0-9]{1,10}$/i.test(last);
  if (!isData) return res;
  const type = (res.headers.get('content-type') || '').toLowerCase();
  // A real JSON answer - a document that shipped, or a route that answered in data - is the contract already.
  if (type.includes('json')) return res;
  // A definite refusal is a decision, not a swallow: only the two fallback shapes are rewritten.
  if (res.status !== 404 && res.status !== 200) return res;
  /* A REAL FILE HAS ITS OWN TYPE. Only the shell is rewritten: a stylesheet, a script or an image the site really
     serves passes through untouched, which is what keeps this from turning every asset into a 404. */
  if (!type.includes('text/html')) return res;
  return new Response(JSON.stringify({ error: 'not found', path: p }), {
    status: 404,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}
