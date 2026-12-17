/* PRISM API: health, and captions from Workers AI.
 *
 * Pages Functions file: it runs ahead of the static assets, so it must hand every other request
 * back to them untouched. The build id is read from the sw.js the site is actually serving, so it
 * cannot drift from the deployment the way a hand-bumped constant does; health-gate.mjs compares
 * it against the sw.js version it expects and fails the deploy on a mismatch.
 *
 * /api/captions exists because typing captions by hand is not a feature anyone would call CapCut
 * class. The page posts an audio track here, this Worker hands the bytes to Workers AI inside the
 * request scope, and the timed segments come back to build a caption track from. The audio is never
 * written anywhere: no R2, no KV, no queue, and nothing about the bytes or the transcript is logged.
 * The binding carries the account's own authority, so there is no token to hold.
 */
const SERVICE = 'prism';
const CAPTION_MODEL = '@cf/openai/whisper-large-v3-turbo';
/* A 3-minute 32 kbps mono track is well under a megabyte; this cap is here so a bad client cannot
 * hand the model a 200 MB upload and turn a caption request into an outage. */
const MAX_AUDIO_BYTES = 12 * 1024 * 1024;

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'access-control-allow-origin': '*',
      'cache-control': 'no-store'
    }
  });
}

function toBase64(bytes) {
  let s = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    s += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
  }
  return btoa(s);
}

async function captions(request, env) {
  if (!env.AI || typeof env.AI.run !== 'function') {
    /* Say it out loud. An empty transcript looks exactly like a silent recording, and a person would
     * spend an hour looking for the bug in their own audio. */
    return json({
      ok: false,
      error: 'captions_unavailable',
      reason: 'the Workers AI binding is not on this deployment'
    }, 503);
  }
  const declared = Number(request.headers.get('content-length') || 0);
  if (declared > MAX_AUDIO_BYTES) {
    return json({ ok: false, error: 'audio_too_large', limit: MAX_AUDIO_BYTES }, 413);
  }
  const buf = await request.arrayBuffer();
  const bytes = new Uint8Array(buf);
  if (!bytes.length) return json({ ok: false, error: 'no_audio' }, 400);
  if (bytes.length > MAX_AUDIO_BYTES) {
    return json({ ok: false, error: 'audio_too_large', limit: MAX_AUDIO_BYTES }, 413);
  }
  const started = Date.now();
  try {
    const out = await env.AI.run(CAPTION_MODEL, { audio: toBase64(bytes) });
    const segments = Array.isArray(out && out.segments)
      ? out.segments.map((s) => ({
          start: Number(s.start) || 0,
          end: Number(s.end) || 0,
          text: String(s.text || '').trim()
        }))
      : [];
    return json({
      ok: true,
      model: CAPTION_MODEL,
      ms: Date.now() - started,
      bytes: bytes.length,
      text: String((out && out.text) || '').trim(),
      segments
    });
  } catch (e) {
    /* A refusal is not a failure of the audio. Workers AI answers 4006 when the account has spent its
     * neurons and 3040 when capacity is briefly full; mapping those to captions_failed told a person
     * "The transcriber failed on this audio" about their own recording. Measured 2026-12-17 on the live
     * site: a spent allocation came back as 502 captions_failed carrying "4006: you have used up your
     * daily free allocation of 10,000 neurons". The app already has an honest sentence for this, and it
     * is the one for captions_unavailable: temporary, and nothing about their audio. It has a name of its own
     * now - captions_quota - because the app has a more precise sentence for it: the free allocation resets
     * at midnight UTC, not shortly. */
    const message = String((e && e.message) || e);
    const m = message.match(/\b(4006|3040|429)\b/);
    const code = Number((e && (e.code || e.status)) || (m ? m[1] : 0)) || 0;
    const temporary = code === 4006 || code === 3040 || code === 429
      || /(used up|spent)[^.]*allocation|out of neurons|capacity temporarily exceeded|rate.?limit|quota/i.test(message);
    if (temporary) {
      return json({
        ok: false,
        error: 'captions_quota',
        reason: 'the transcriber is out of allocation right now',
        message: message.slice(0, 300),
        ms: Date.now() - started
      }, 503);
    }
    return json({
      ok: false,
      error: 'captions_failed',
      message: message.slice(0, 300),
      ms: Date.now() - started
    }, 502);
  }
}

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
    if (url.pathname === '/api/captions') {
      if (request.method === 'OPTIONS') {
        return new Response(null, {
          status: 204,
          headers: {
            'access-control-allow-origin': '*',
            'access-control-allow-methods': 'POST, OPTIONS',
            'access-control-allow-headers': 'content-type',
            'cache-control': 'no-store'
          }
        });
      }
      if (request.method !== 'POST') return json({ ok: false, error: 'method_not_allowed' }, 405);
      return captions(request, env);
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
