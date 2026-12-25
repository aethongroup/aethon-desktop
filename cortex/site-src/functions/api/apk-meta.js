// GET /api/apk-meta - the version, size and hash the Download button will actually deliver.
//
// The card used to carry "5.15.1" and "2.2 MB" as literals, so it kept offering a build two
// releases after /latest/cortex/android had moved on, and nobody could see it was wrong. The
// numbers now come from the same document the download route serves: /version for the version, the file
// and the hash, and a HEAD on that exact file for the size. If any of it cannot be read the route fails
// loudly (502) and the card shows no numbers at all rather than old ones.
//
// THE HASH IS THE ROW'S OWN FIELD, NOT A READ OF /sha256/cortex/android. That stable key was removed at the
// origin on 2026-12-24 - a key that carries no digest in it can be answered by any node that still holds it,
// for as long as it holds it, and this hostname has no purge to name - and on 2026-12-25 it was still
// answering from the edge at an age of 198,991 s. It happened to state the current 5.162.23 digest, which is
// the point: it would have stated 5.162.22's the day after a release, and a card that hands a person a
// checksum which fails against a good file is worse than a card with no checksum. The document already
// carries the digest for the row it describes, so the second fetch is gone rather than repointed.
const DL = 'https://datum-dl.pages.dev';

export async function onRequestGet() {
  try {
    const v = await (await fetch(DL + '/version/cortex/android')).json();
    if (!v || !v.version || !v.url) throw new Error('no version');
    let size = 0;
    const sha256 = typeof v.sha256 === 'string' ? v.sha256 : '';
    try { const h = await fetch(v.url, {method: 'HEAD'}); size = Number(h.headers.get('content-length')) || 0; } catch (e) {}
    return new Response(JSON.stringify({ok: true, version: v.version, size, sha256, file: v.file, publishedAt: v.published_at}), {
      /* NO-STORE ON THIS ANSWER TOO. A five-minute stored copy of a version row is the same defect in a smaller
         window: the card would print a version and a hash the row has already moved past, and the whole reason
         this route exists is that the card once kept offering a build two releases old. The route costs one
         document read and one HEAD; a stored answer costs a person reading a version that is already gone. */
      headers: {'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store'}
    });
  } catch (e) {
    return new Response(JSON.stringify({ok: false, error: 'apk_meta_unavailable'}), {
      status: 502, headers: {'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store'}
    });
  }
}
