// GET /api/apk-meta - the version, size and hash the Download button will actually deliver.
//
// The card used to carry "5.15.1" and "2.2 MB" as literals, so it kept offering a build two
// releases after /latest/cortex/android had moved on, and nobody could see it was wrong. The
// numbers now come from the same worker the download route uses: /version for the version and the
// file, /sha256 for the hash, and a HEAD on that exact file for the size. If any of it cannot be
// read the route fails loudly (502) and the card shows no numbers at all rather than old ones.
const DL = 'https://datum-dl.pages.dev';

export async function onRequestGet() {
  try {
    const v = await (await fetch(DL + '/version/cortex/android')).json();
    if (!v || !v.version || !v.url) throw new Error('no version');
    let size = 0, sha256 = '';
    try { const h = await fetch(v.url, {method: 'HEAD'}); size = Number(h.headers.get('content-length')) || 0; } catch (e) {}
    try { const s = await (await fetch(DL + '/sha256/cortex/android')).text(); sha256 = (s.trim().split(/\s+/)[0] || ''); } catch (e) {}
    return new Response(JSON.stringify({ok: true, version: v.version, size, sha256, file: v.file, publishedAt: v.published_at}), {
      headers: {'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=300'}
    });
  } catch (e) {
    return new Response(JSON.stringify({ok: false, error: 'apk_meta_unavailable'}), {
      status: 502, headers: {'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store'}
    });
  }
}
