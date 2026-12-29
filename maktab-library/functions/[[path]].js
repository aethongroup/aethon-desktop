/* A path that cannot exist must answer data, not this library's own page.
 *
 * Measured 2026-12-28 20:24 EET, three runs: maktab-library.pages.dev answered /nope-xyz.js, /api/nope,
 * /nope.json and /missing/app.js with 200 and the 4,595,365-byte library page. A program that asked for data
 * read success and got a book it cannot parse, and a monitor that read the status saw a healthy site. That is
 * the defect written in the fleet's docs/RULE-a-blank-is-not-an-answer.md, "The third case: a catch-all is not
 * a route", and this site has the same one as the hub and the room's handout page.
 *
 * WHY THIS FILE IS AT THE REPOSITORY ROOT. .github/workflows/pages-deploy.yml stages _site/ and runs
 * `wrangler pages deploy _site` from the repository root, and wrangler compiles the Functions tree from the
 * working directory - so ./functions ships with that upload with no change to the deploy step. A copy under
 * _site/ would be an artifact the build has to remember to create; a copy anywhere else is not read at all.
 *
 * WHAT IT TOUCHES: only a path that asks for data - an /api/ route or a document ending in .json. A real
 * document is served before this function sees it, and /version.json is a real staged file (android/version.json
 * copied by the deploy), so the app's updater keeps reading it. A real JSON answer passes through, a definite
 * refusal (401/403/5xx) passes through, and only the two fallback shapes - 200 with the page, 404 with the page -
 * become a 404 that names the path. Every page route, including the library itself, is left exactly as it is.
 */
export async function onRequest(context) {
  const res = await context.next();
  const url = new URL(context.request.url);
  const p = url.pathname;
  /* THE DOT IS THE DISCRIMINATOR, AND IT IS A RULE RATHER THAN A LIST. Measured 2026-12-29 against the live
   * site: /api/nope and /nope.json answered the JSON 404, while /nope-xyz.js and /missing/app.js still answered
   * 200 with a page - so a program asking for a script read success and got a document. The old test named two
   * shapes (/api/* and *.json) and every other extension fell through; a list of extensions would have to grow
   * every time a product ships a new one.
   *
   * A path whose LAST SEGMENT CONTAINS A DOT is a request for a file - index.js, style.css, shot.png,
   * app.min.js, data.json - and a miss on a file is data, not a page. A path whose last segment has no dot is a
   * page request, and those keep falling back to the document, which is what the library's own routes need.
   * This is deliberately NOT "catch everything": catching pages would break every route the site serves. */
  const lastSegment = p.slice(p.lastIndexOf('/') + 1);
  const looksLikeFile = lastSegment.includes('.');
  if (!/^\/api\//.test(p) && !looksLikeFile) return res;
  const type = (res.headers.get('content-type') || '').toLowerCase();
  if (type.includes('json')) return res;
  if (res.status !== 404 && res.status !== 200) return res;
  return new Response(JSON.stringify({ error: 'not found', path: p }), {
    status: 404,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}
