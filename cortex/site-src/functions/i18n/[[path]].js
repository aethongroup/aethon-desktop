/* A language pack path that does not exist must not answer with the app's own page.
   The site is a single-page app, so /i18n/zz-fake.json, /i18n/en-US.js and every other unknown path
   came back 200 with 5.6 KB of HTML. A loader that checks the status and not the body then believes it
   loaded a language and every key silently falls back to English - the worst shape a language feature
   can fail in, because it looks like nothing is wrong. CORTEX's own loader parses JSON and would fail
   the pack anyway, but the site must not offer the lie to the next loader, or to the packaging script
   that pulls packs by name.
   Anything under /i18n/ that would be answered with HTML becomes a 404 carrying JSON. A real pack is
   served as application/json and passes straight through. */
export async function onRequest(context) {
  const res = await context.next();
  const type = res.headers.get('content-type') || '';
  if (res.status === 404 || !type.includes('text/html')) return res;
  return new Response(JSON.stringify({ error: 'no such language pack' }) + '\n', {
    status: 404,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}
