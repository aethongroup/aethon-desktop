/* Unknown paths must not answer 200 with the shell.
   This project answers every unmatched path with index.html, including paths that look like files:
   on 2026-12-08 /aethon-auth.js answered 200 application/javascript from a stale edge copy while the
   origin had no such file, and the same request with a cache-buster answered 200 text/html. A <script
   src> or a fetch() handed the shell fails as a syntax error inside the product instead of as a
   missing file, which reads as a broken app rather than a missing one.
   So: ask Pages first (context.next() serves a real asset), then only when the answer is HTML for a
   path that is not HTML, say 404 in a type the caller can act on. .html and extensionless paths are
   left alone, so real pages and deep links keep working. */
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
