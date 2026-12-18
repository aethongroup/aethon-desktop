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
 * written anywhere: no R2, no queue, and nothing about the bytes or the transcript is logged.
 * The binding carries the account's own authority, so there is no token to hold.
 *
 * The one thing written down is a count. Workers AI allows the account 10,000 neurons a day, documented
 * as resetting at 00:00 UTC - measured on 2026-12-18 it did not return at that boundary, so treat the time
 * as usual rather than promised. A day's captions can be refused for a reason the reader cannot see or fix.
 * /api/spend reports the day's minutes and neurons so the budget can be a subtraction rather than an
 * inference. Four integers and the name of the last error: no audio, no transcript, nothing about a
 * person. The KV binding is optional - without it every booking is a no-op and the endpoint says so,
 * because a counter that cannot be written must not break the thing it counts.
 */
const SERVICE = 'prism';
const CAPTION_MODEL = '@cf/openai/whisper-large-v3-turbo';
/* A 3-minute 32 kbps mono track is well under a megabyte; this cap is here so a bad client cannot
 * hand the model a 200 MB upload and turn a caption request into an outage. */
const MAX_AUDIO_BYTES = 12 * 1024 * 1024;
/* Published rate for this model, and the number tools/release/ai-spend.mjs uses. */
const NEURONS_PER_AUDIO_MINUTE = 46.63;
/* The client sends 16 kHz mono 16-bit PCM, so a byte count is a duration without parsing a WAV. */
const BYTES_PER_AUDIO_MINUTE = 32000 * 60;
/* One door for Workers AI. Captions used to call the binding directly, which meant they spent the
 * account's shared daily allocation with no floor protecting anyone else's use of it. The relay
 * (datum-tr) applies one accounting rule to every product, and records which product asked, which
 * model ran and how many neurons it used - never the audio, the transcript or the prompt. */
const RELAY = 'https://datum-tr.aethongroup.workers.dev';
async function relayAI(env, model, inputs) {
  const r = await fetch(RELAY + '/ai/run', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ product: 'prism', purpose: 'interactive', model, inputs })
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok || body.error) {
    const e = new Error(body.message || body.error || ('relay http ' + r.status));
    e.code = body.code || r.status;
    throw e;
  }
  return body.result;
}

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

/* One line per caption run, before it starts and again when it ends, so a run that kills the worker
 * still leaves a mark. A ledger that records only completed work undercounts exactly the failures
 * that are the most expensive. No binding, no bookkeeping, and one warning per isolate so the absence
 * is visible in the logs rather than silent. */
let warnedNoSpend = false;
async function bookSpend(env, row) {
  if (!env || !env.SPEND || typeof env.SPEND.get !== 'function') {
    if (!warnedNoSpend) {
      warnedNoSpend = true;
      console.warn('[prism] no SPEND binding on this deployment: caption spend is not recorded, and /api/spend says so');
    }
    return;
  }
  const day = new Date().toISOString().slice(0, 10);
  const key = 'spend:' + day;
  let cur = { day, runs: 0, started: 0, failed: 0, minutes: 0, neurons: 0 };
  try { const raw = await env.SPEND.get(key); if (raw) cur = Object.assign(cur, JSON.parse(raw)); } catch (e) {}
  cur.started += Number(row.started) || 0;
  cur.runs += Number(row.runs) || 0;
  cur.failed += Number(row.failed) || 0;
  cur.minutes = Math.round((cur.minutes + (Number(row.minutes) || 0)) * 100) / 100;
  cur.neurons = Math.round((cur.neurons + (Number(row.neurons) || 0)) * 100) / 100;
  if (row.error) cur.last_error = String(row.error).slice(0, 60);
  try { await env.SPEND.put(key, JSON.stringify(cur)); } catch (e) {
    if (!warnedNoSpend) { warnedNoSpend = true; console.warn('[prism] SPEND write failed: ' + String((e && e.message) || e)); }
  }
}

async function spendToday(env) {
  if (!env || !env.SPEND || typeof env.SPEND.get !== 'function') {
    return { ok: true, available: false, reason: 'no SPEND binding on this deployment, so no caption spend has been recorded' };
  }
  const day = new Date().toISOString().slice(0, 10);
  try {
    const raw = await env.SPEND.get('spend:' + day);
    return { ok: true, available: true, spend: raw ? JSON.parse(raw) : { day, runs: 0, started: 0, failed: 0, minutes: 0, neurons: 0 } };
  } catch (e) {
    return { ok: false, available: false, reason: String((e && e.message) || e).slice(0, 120) };
  }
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
  const minutes = bytes.length / BYTES_PER_AUDIO_MINUTE;
  await bookSpend(env, { started: 1, minutes, neurons: minutes * NEURONS_PER_AUDIO_MINUTE });
  try {
    const out = await relayAI(env, CAPTION_MODEL, { audio: toBase64(bytes) });
    await bookSpend(env, { runs: 1 });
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
    await bookSpend(env, { runs: 1, failed: 1, error: (e && e.message) || String(e) });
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
    if (url.pathname === '/api/spend') {
      return json(await spendToday(env));
    }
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
