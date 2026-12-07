/* PRISM health endpoint.
 *
 * Pages Functions file: it runs ahead of the static assets, so it must hand every other request
 * back to them untouched. The build id is read from the sw.js the site is actually serving, so it
 * cannot drift from the deployment the way a hand-bumped constant does; health-gate.mjs compares
 * it against the sw.js version it expects and fails the deploy on a mismatch.
 */
const SERVICE = 'prism';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/health') {
      let build = '';
      try {
        const res = await env.ASSETS.fetch(new Request(new URL('/sw.js', url.origin).toString(), { headers: { 'cache-control': 'no-cache' } }));
        const m = (await res.text()).match(/CACHE\s*=\s*["']([^"']+)["']/);
        if (m) build = m[1].replace(/^prism-static-/, '');
      } catch (e) {}
      return new Response(JSON.stringify({ ok: true, service: SERVICE, build }), {
        headers: {
          'content-type': 'application/json; charset=utf-8',
          'access-control-allow-origin': '*',
          'cache-control': 'no-store'
        }
      });
    }
    /* Anything else under /api/ is not ours: answer JSON 404 instead of falling through to the static
     * assets, which serve the app HTML and would make a mistyped API path look like a healthy 200.
     * /api/auth/* is left exactly as it is: the shared DATUM account modal (datumhq.pages.dev) calls those
     * two paths from the page and this deployment has
     * no handler for them, so changing what they return is a decision about sign-in, not about health. */
    if ((url.pathname === '/api' || url.pathname.startsWith('/api/')) && !url.pathname.startsWith('/api/auth/')) {
      return new Response(JSON.stringify({ ok: false, service: SERVICE, error: 'not_found' }), {
        status: 404,
        headers: {
          'content-type': 'application/json; charset=utf-8',
          'access-control-allow-origin': '*',
          'cache-control': 'no-store'
        }
      });
    }
    return env.ASSETS.fetch(request);
  }
};
