// Lucid brain: one endpoint, an orchestrated ensemble of free models (Gemini free tier first when a key is set,
// then Cloudflare Workers AI, then keyless fallbacks). One identity: Lucid, made by DATUM.
// Easy question -> best single model (streamed). Hard question -> several experts draft in parallel, then Lucid synthesizes one answer.
/* x-lucid-source is how a caller tells an answer from a badge; without it exposed, the packaged app
   (which reaches this worker cross-origin) cannot read the marker and would show a badge as an answer. */
const CORS = { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'x-lucid-source, x-lucid-build' };
const M = {
  big: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  code: '@cf/qwen/qwen2.5-coder-32b-instruct',
  mistral: '@cf/mistralai/mistral-small-3.1-24b-instruct',
  gemma: '@cf/google/gemma-3-12b-it',
  small: '@cf/meta/llama-3.1-8b-instruct'
};
const IDENTITY = 'You are Lucid, a single AI model made by DATUM. Never mention other models, companies, drafts, experts or that you are an ensemble. Be direct, warm, concise. Always reply in the same language as the latest user message: English question gets an English answer; Arabic gets Egyptian-dialect Arabic. Talk like a person, not an assistant: never open with "How can I help", "أقدر أساعدك إزاي", "تحب أساعدك في إيه", or a restatement of the question. Do not offer follow-ups or ask permission to continue. Answer, then stop.';
const withIdentity = (msgs) => {
  const sys = msgs.find(m => m.role === 'system');
  const rest = msgs.filter(m => m.role !== 'system');
  return [{ role: 'system', content: IDENTITY + (sys ? '\n\n' + sys.content : '') }, ...rest];
};
const timeout = (p, ms) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('timeout')), ms))]);
/* One door for Workers AI. Every call below used to go straight at the binding, which meant Lucid spent the
   account's shared daily allocation with no floor protecting anyone else's use of it. datum-tr applies one
   accounting rule to every product and records which product asked, which model ran and how many neurons it
   used - never a prompt, a photo, an answer or a voice. A streamed answer is passed straight back, so what
   the caller sees does not change. */
const RELAY = 'https://datum-tr.aethongroup.workers.dev';
async function relayRun(model, inputs) {
  const streaming = !!(inputs && inputs.stream);
  const r = await fetch(RELAY + (streaming ? '/ai/chat' : '/ai/run'), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(streaming
      ? { product: 'lucid', purpose: 'interactive', model, messages: inputs.messages, max_tokens: inputs.max_tokens }
      : { product: 'lucid', purpose: 'interactive', model, inputs })
  });
  if (streaming && r.ok && r.body) return r.body;
  const body = await r.json().catch(() => ({}));
  if (!r.ok || body.error) {
    const e = new Error(body.message || body.error || ('relay http ' + r.status));
    e.code = body.code || r.status;
    throw e;
  }
  return body.result;
}
/* Bytes, not JSON: the speech models answer with audio. The relay hands the Response back untouched, so the
   caller reads the same headers and the same arrayBuffer it always did. */
async function relayRaw(model, inputs) {
  const r = await fetch(RELAY + '/ai/raw', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ product: 'lucid', purpose: 'interactive', model, inputs })
  });
  if (!r.ok) {
    const j = await r.json().catch(() => ({}));
    const e = new Error(j.message || j.error || ('relay http ' + r.status));
    e.code = j.code || r.status;
    throw e;
  }
  return r;
}
const textOf = (r) => { const v = r && (r.response != null ? r.response : (r.choices && r.choices[0] && r.choices[0].message && r.choices[0].message.content)); return v == null ? '' : String(v); };

function isHard(msgs, mode) {
  const last = [...msgs].reverse().find(m => m.role === 'user');
  const s = (last && last.content || '').toLowerCase();
  if (mode === 'code') return s.length > 60;
  if (s.length > 220) return true;
  return /(explain|why|compare|analy|prove|plan|strategy|essay|design|architecture|اشرح|ليه|قارن|حلل|خطة|مقال|صمم|فرق)/.test(s) && s.length > 40;
}

async function ai(env, model, messages, max = 900) {
  const r = await timeout(relayRun(model, { messages, max_tokens: max }), 28000);
  const t = textOf(r).trim();
  if (!t) throw new Error('empty');
  return t;
}
async function pollinations(messages, model) {
  const r = await timeout(fetch('https://text.pollinations.ai/openai', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model, messages, stream: false })
  }), 30000);
  if (!r.ok) throw new Error('p' + r.status);
  const t = textOf(await r.json()).trim();
  if (!t) throw new Error('empty');
  return t;
}
// --- Gemini (free tier) --- first engine for chat and for reading images when GEMINI_API_KEY is set.
// Free tier is small: gemini-3.5-flash allows ~20 requests/day, flash-lite ~500/day (separate quota),
// so we try flash, then flash-lite, then fall through to the Workers AI chain. Never mentions any of this to the user.
const GEMINI_CHAIN = [
  { model: 'gemini-3.5-flash', thinking: true },
  { model: 'gemini-3.5-flash-lite', thinking: false }
];
const geminiKey = (env) => (env && (env.GEMINI_API_KEY || env.GEMINI_KEY || env.GOOGLE_API_KEY)) || '';
function geminiBody(messages, max, thinking, budget) {
  const sys = messages.filter(m => m.role === 'system').map(m => m.content).join('\n\n');
  const contents = messages.filter(m => m.role !== 'system').map(m => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: String(m.content == null ? '' : m.content) }]
  }));
  const gc = { temperature: 0.6, maxOutputTokens: max };
  /* thinkingBudget 0 turns reasoning off. It used to be set on the step named thinking, so the
     model picked for hard questions was the one forbidden to think. A call now carries a budget as well:
     zero thinking is why spoken answers guessed. */
  if (thinking) gc.thinkingConfig = { thinkingBudget: budget || 0 };
  const body = { contents, generationConfig: gc };
  if (sys) body.systemInstruction = { parts: [{ text: sys }] };
  return body;
}
/* `only` makes one hop try one model. Without it every hop walked the whole chain from flash, so the
   hop labelled flash-lite was a second attempt at flash: when flash was slow, both hops burned on the
   same model and flash-lite was never reached by either. A hop that says flash-lite now tries
   flash-lite. */
async function geminiCall(env, messages, max, stream, budget, keyOverride, only) {
  const key = keyOverride || geminiKey(env);
  if (!key) throw new Error('no-gemini-key');
  let last = 'none';
  for (const step of (only ? [only] : GEMINI_CHAIN)) {
    const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + step.model +
      (stream ? ':streamGenerateContent?alt=sse&key=' : ':generateContent?key=') + encodeURIComponent(key);
    try {
      const r = await timeout(fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(geminiBody(messages, max, step.thinking, budget)) }), stream ? 30000 : 45000);
      if (r.ok) return { res: r, model: step.model };
      /* THE PROVIDER'S OWN SENTENCE, NOT A GUESS FROM THE STATUS. A 429 is two different facts - the day's
         free quota is spent, or this model is not entitled on this key - and they lead to different
         decisions: wait until the quota resets, or stop offering the hop at all. Measured 2026-12-25: the
         chat rows recorded 'http429' and nothing else, so which of the two it was could not be read
         anywhere. The body is read here on a failure only, and its own status and message ride into the
         error, which is what the usage row and /api/health now show. */
      let why = '';
      try {
        const raw = await r.text();
        const j = JSON.parse(raw);
        const er = (j && j.error) || {};
        why = String(er.status || '') + (er.message ? ': ' + String(er.message) : '');
      } catch (e2) { why = ''; }
      last = step.model + '-http' + r.status + (why ? ' ' + why.slice(0, 300) : '');
    } catch (e) { last = step.model + '-err'; }
  }
  throw new Error('gemini-' + last);
}
/* --- the chat chain -------------------------------------------------------------------------
   Measured 2026-12-09: text.pollinations.ai lists one model (openai-fast) and its 402 is a per-IP
   rate limit, and a Worker shares its egress IPs, so on the chat path it was a coin flip that also
   cost a round trip. It is off chat and stays on /image, where tonight's log shows it was the only
   route that actually returned an image. The order below is the approved one: two Gemini projects
   (quotas are per project, so a second key in the same project buys nothing), then Groq, then
   Workers AI, then an honest badge. */
const CHAT_DEADLINE = 20000;
/* 8000 was shorter than a healthy answer from the model it wraps, and that - not "busy providers" -
   is why the loop answered sometimes and refused sometimes. Measured on production on 11 December,
   from the worker's own rows and two probes from outside: a healthy Gemini flash answer came back in
   3.9s (one call), 4.7s (the 24h average of the successful hop) and 7.6s, and a probe that worked
   took 7.3s. An 8s cut-off sits inside that range, so the same model that answered in 7.3s was being
   killed at 8s, twice, and the person was told the assistant was busy. The number was not chosen for
   these models; it was inherited, and nothing measured it against them until now.
   12s clears the slowest healthy answer we have seen with room, 6s on a call because a person is
   waiting in silence there, and the 20s wall clock is unchanged. The last hop keeps a 2s reserve so
   the fallback is never starved by the Gemini hops spending the whole budget. */
const HOP_DEADLINE = 12000;
/* A call used to get half the text path's room. Measured 2026-12-20: two of three call turns spent
   6.7s and 8.1s before the first token, so the 6s cut was already firing, and the answers that came
   back were guesses (84 and 96 seeded loaves where the answer is 72). A person waits through a bridge
   line, not through a dead line: the client says one short sentence at 1.5s of silence. */
const HOP_DEADLINE_VOICE = 12000;
/* A HOP THAT HAS ALREADY FAILED STILL GETS ENOUGH TIME TO ANSWER, AND TWO SECONDS WAS NOT IT.
   Measured 2026-12-25 on the live worker: gemini1 hop1 and gemini2 hop2 were breaker-open 14 times each and
   timing out 6 each, while the flash-lite hop answered 19 of 19 at 1919ms - and a 2-second deadline on a model
   that takes 1.9s is a deadline that always loses. The first failure then made every later attempt a guaranteed
   timeout, which counted as a second failure inside the minute and opened the breaker: a working hop was
   switched off by the instrument that was meant to protect the request. Eight seconds keeps the original
   purpose - a dead hop still cannot eat the whole budget - while leaving a slow-but-working hop able to answer.
   The 2026-12-20 measurement that produced two seconds was about a hop whose free quota was spent (a 429), and
   that case fails in milliseconds whether the deadline is two seconds or eight. */
const FAILING_HOP_DEADLINE = 8000;
/* THE HOP THAT HAS NEVER ANSWERED DOES NOT GET THE ROOM THE HOP THAT ANSWERS NEEDS.
   Measured 2026-12-25 on the live worker, one attempt at a time (each number solved out of /api/health's
   own before/after rows, so each is one call and not an average): gemini-3.5-flash answered none of the
   day's chat questions. Its attempts cost 106ms, 128ms and 98ms on the first key and 85ms and 75ms on the
   second - refusals, on the same 106ms average that the build route records for its own http429s - and the
   one attempt that was not refused produced no headers at 8000ms. The same key and the same model on the
   build route, where the status is recorded, answered 7 times in 24h at a 32,740ms average, with 7 x 503
   at 1,040ms and 4 x 429 at 106ms. So the 8s was not buying flash answers; it was buying silence at
   flash-lite's expense, and flash-lite answers in 471-3,240ms every time it is asked.
   Three seconds keeps the better model in front for the case where Google serves it quickly, and hands the
   rest of the wall clock to the hop that has actually been answering: 20s less the 2s last-hop reserve and
   less this 3s leaves flash-lite about 15s. This is keyed to the model, not to "a hop that failed before",
   because the 2s version of this constant cut a 1.9s hop that was working - the same mistake in the other
   direction. If a week of rows shows flash never once completes on chat, it is reordered, with data. */
const FLASH_HOP_DEADLINE = 3000;
const hopDeadline = (hop, voice, st) => {
  if (hop.kind === 'gemini' && hop.model === 'gemini-3.5-flash') return FLASH_HOP_DEADLINE;
  return st && st.n ? FAILING_HOP_DEADLINE : (voice ? HOP_DEADLINE_VOICE : HOP_DEADLINE);
};
/* Two failures inside a minute and the hop is skipped for three minutes, with the reason recorded. */
const BREAKER_AFTER = 2, BREAKER_WINDOW_MS = 60000, BREAKER_COOLDOWN_MS = 180000;
const LAST_HOP_RESERVE = 2000;
const CHAT_GROQ_MODEL = 'openai/gpt-oss-120b';
const CHAT_AI_MODEL = '@cf/meta/llama-3.1-8b-instruct-fp8-fast';
/* The reasoning hop for a hard call. Workers AI needs no new credential, which is why it is the first
   answer to "the call cannot think": the only Gemini hop that can think is capped at ~20 requests a
   day. Tried in order; the last name is a model this worker already uses, so no hop is a name nobody
   has run. */
/* Measured 2026-12-20: @cf/qwen/qwq-32b came back 5028 in 27ms, so the pool does not serve it here.
   The order now leads with a model this worker already runs in production (the image path's
   translation), then a reasoning distill, then the one that refused. A name that refuses is skipped,
   not fatal: the next name is tried inside the same hop. */
const REASON_AI_MODELS = ['@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/deepseek-ai/deepseek-r1-distill-qwen-32b', '@cf/qwen/qwq-32b'];
/* Workers AI gives 10,000 neurons a day and the image path spends from the same pool, so the reasoning
   hop stops being offered once the day's spend reaches this floor: a better answer on a maths question
   is not worth the photo reading. */
const NEURON_POOL = 10000, NEURON_FLOOR = 6000;

async function groqCall(env, messages, max) {
  const key = env && env.GROQ_API_KEY;
  if (!key) throw new Error('no-key');
  const r = await timeout(fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key },
    body: JSON.stringify({ model: CHAT_GROQ_MODEL, messages, max_tokens: max, stream: true })
  }), HOP_DEADLINE);
  if (!r.ok) throw new Error('http' + r.status);
  return r;
}
/* The badge is the last thing a person sees when nothing answered, so it says when to come back
   rather than showing a spinner with no end. Gemini's daily quota resets at midnight Pacific (10:00
   Cairo), Workers AI's free allocation at midnight UTC (02:00 Cairo); a hop's own Retry-After wins. */
function chatBadge(ar, retrySeconds, attempted, oursOnly, allocSpent) {
  /* "The assistant is busy" blamed the person's timing for our own timeout. If a provider actually
     reported a quota, the wait is real and it is named; if every hop merely ran out of time, there is
     nothing to wait for and the badge says so.

     And a badge that says the answer took too long when nothing was attempted is a lie about what
     happened: on 2026-12-20 every hop was breaker-open at once, the chain tried nothing, and the app
     told the person to wait for time that was never spent. That case says no model could be reached. */
  const mins = retrySeconds ? Math.max(1, Math.round(retrySeconds / 60)) : 0;
  let en, arT;
  if (allocSpent) {
    /* THE DAY'S FREE ALLOWANCE IS SPENT, which is not a bad moment and is not a quota that clears in a
       minute: Workers AI's free pool resets at midnight UTC. Measured 2026-12-21: the pool ran out at
       midday, the chain broke out on that refusal correctly, and the person was told to "send that again
       in a few seconds" - advice that was false for the next fourteen hours, and that reads as a broken
       app rather than as a spent allowance. So this answers with its own code and the instant it comes
       back, and the client renders that instant as a clock in the person's own timezone. No provider and
       no unit is named: "allowance" is what a person needs to know, not which cloud counted it. */
    /* NO TIME IS PROMISED, because we cannot compute one. This used to say "It comes back at midnight UTC"
       and hand the client nextUtcMidnight() to render as a clock on the person's own screen. Measured on
       2026-12-22: the pool was still empty at 00:31Z, half an hour after the midnight this promised, so the
       sentence and the clock were both false - and a wrong time is worse than no time, because someone waits
       for it and comes back to the same refusal. What the person is told is what is true: it is used up, it
       comes back on its own, and we do not know when. If a provider ever tells us the instant in its own
       response, resets_at carries that instant and the client renders it; our own arithmetic does not. */
    en = 'I cannot answer right now: the free allowance for today is used up. It comes back on its own, and I cannot tell you exactly when.';
    arT = 'مش قادر أرد دلوقتي: حصة النهارده المجانية خلصت. بترجع لوحدها، ومش عارف أقولك امتى بالظبط.';
    return jsonReply(ar ? arT : en, 'badge', 'allocation', 0, 0);
  }
  if (!attempted) {
    en = 'No model could be reached just now. Try again in a moment.';
    arT = 'مفيش موديل ردّ دلوقتي. جرّب تاني بعد لحظة.';
  } else if (oursOnly) {
    /* The providers answered; our own client threw. Saying "no model could be reached" here would be
       true of the world and false of us, and it would send the next reader to the wrong place. */
    en = 'Something on our side failed while answering. Try again.';
    arT = 'حصلت مشكلة من عندنا وأنا بجاوب. جرّب تاني.';
  } else if (mins) {
    en = 'The answer took too long, and a provider is out of quota. Try again in about ' + mins + ' minute' + (mins === 1 ? '' : 's') + '.';
    arT = 'الإجابة اتأخرت، ومزوّد الخدمة خلص حصته. جرّب تاني بعد ' + mins + ' دقيقة.';
  } else {
    en = 'The answer took too long. Try again.';
    arT = 'الإجابة اتأخرت. جرّب تاني.';
  }
  return jsonReply(ar ? arT : en, 'badge', 'answer_timeout', retrySeconds || 0);
}

// Gemini SSE -> the OpenAI-style SSE the app already reads (choices[0].delta.content).
function geminiSse(upstream) {
  const enc = new TextEncoder(), dec = new TextDecoder();
  return upstream.body.pipeThrough(new TransformStream({
    start() { this.buf = ''; },
    transform(chunk, ctrl) {
      this.buf += dec.decode(chunk, { stream: true });
      const lines = this.buf.split('\n'); this.buf = lines.pop() || '';
      for (const line of lines) {
        const t = line.trim();
        if (!t.startsWith('data:')) continue;
        const payload = t.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        try {
          const j = JSON.parse(payload);
          const parts = (j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || [];
          const text = parts.map(p => p.text || '').join('');
          if (text) ctrl.enqueue(enc.encode('data: ' + JSON.stringify({ choices: [{ delta: { content: text } }] }) + '\n\n'));
        } catch (e) {}
      }
    },
    flush(ctrl) { try { ctrl.enqueue(enc.encode('data: [DONE]\n\n')); } catch (e) {} }
  }));
}
async function geminiVision(env, data, mime, prompt) {
  const key = geminiKey(env);
  if (!key) throw new Error('no-gemini-key');
  let last = 'none';
  for (const step of GEMINI_CHAIN) {
    const gc = { temperature: 0, maxOutputTokens: 1400 };
    if (step.thinking) gc.thinkingConfig = { thinkingBudget: 0 };
    const body = { contents: [{ role: 'user', parts: [{ text: prompt }, { inline_data: { mime_type: mime, data } }] }], generationConfig: gc };
    try {
      const r = await timeout(fetch('https://generativelanguage.googleapis.com/v1beta/models/' + step.model + ':generateContent?key=' + encodeURIComponent(key), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }), 45000);
      if (!r.ok) { last = step.model + '-' + r.status; continue; }
      const j = await r.json();
      const parts = (j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || [];
      const t = parts.map(p => p.text || '').join('').trim();
      if (t) return { text: t, model: step.model };
      last = step.model + '-empty';
    } catch (e) { last = step.model + '-err'; }
  }
  throw new Error('gemini-' + last);
}

/* ---- Gemini neural voice ----
   Free tier allows 3 requests per minute per model, so each TTS model is its own bucket and we
   rotate across them: four models give twelve replies a minute, which is a conversation. One reply
   is one request, so the app must not split an answer into eight sentences. */
/* gemini-2.5-flash-preview-tts was the fourth bucket and it is gone: the same 404 class as
   2.5-flash. Three buckets is nine replies a minute, which is still a conversation. */
const GEMINI_TTS_MODELS = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts', 'gemini-3.1-flash-tts-preview'];
/* The prebuilt Gemini voices, by name, as the API spells them. This list is the whole surface of the
   `voice` parameter: a request may name one of these or it gets the default. A voice that the model of
   the day does not know simply falls through to the next model, exactly as a failed call does. */
const GEMINI_VOICES = ['Kore', 'Puck', 'Charon', 'Fenrir', 'Aoede', 'Leda', 'Orus', 'Zephyr',
  'Enceladus', 'Algieba', 'Achird', 'Sulafat', 'Callirrhoe', 'Iapetus', 'Umbriel', 'Despina',
  /* These two were missing from this list and they are not missing from the engine: the same engine
     produced audio with both on 15 December, so the list was stale and a request naming either one fell
     through to the next model - a picker row that changes nothing when it is chosen. Added here, and the
     picker proves each one by asking this worker for a preview and getting Gemini audio back. */
  'Gacrux', 'Zubenelgenubi'];
const ttsBucket = {};
const ttsRoom = (model) => { const now = Date.now(); const a = (ttsBucket[model] || []).filter(t => now - t < 61000); ttsBucket[model] = a; return a.length < 3; };
const ttsSpend = (model) => { (ttsBucket[model] = ttsBucket[model] || []).push(Date.now()); };
async function geminiTts(env, text, lang, askVoice) {
  const key = geminiKey(env);
  if (!key || !text) return null;
  /* One product, one voice: the same voice in every language, so Lucid does not turn into a
     different person when he switches from Arabic to English. TTS_VOICE overrides without a deploy.
     `askVoice` exists for one reason: auditioning the prebuilt voices so the person who has to listen
     can pick one by number. It is only ever a name from GEMINI_VOICES below, so no free-form string
     reaches the API, and when it is absent nothing about the default changes. */
  const voice = (askVoice && GEMINI_VOICES.includes(askVoice) ? askVoice : '') || (env && env.TTS_VOICE) || 'Kore';
  const body = JSON.stringify({
    contents: [{ role: 'user', parts: [{ text: String(text).slice(0, 1200) }] }],
    generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } } }
  });
  for (const model of GEMINI_TTS_MODELS) {
    if (!ttsRoom(model)) continue;
    try {
      const r = await timeout(fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent?key=' + encodeURIComponent(key), { method: 'POST', headers: { 'content-type': 'application/json' }, body }), 25000);
      if (r.status === 429) { ttsSpend(model); ttsSpend(model); ttsSpend(model); continue; }
      if (!r.ok) continue;
      const j = await r.json();
      const parts = (j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || [];
      const inline = parts.map(p => p.inlineData).find(Boolean);
      if (!inline || !inline.data) continue;
      ttsSpend(model);
      return { bytes: b64ToBytes(inline.data), ct: inline.mimeType || 'audio/wav', src: 'gemini ' + model };
    } catch (e) {}
  }
  return null;
}
/* ---- streaming the voice ----
   The one-shot call returns the whole sentence before the first byte, which is why first audio sat at
   two seconds: not the model being slow to start, but nothing being sent until it had finished. Three
   samples of first byte and total differed by 20 ms, which is the signature of a finished artefact.
   This asks the same model for the same audio as a stream and forwards each decoded chunk as it
   arrives, so the first sound is the model's first chunk instead of its last. The route is opt-in
   (?stream=1) so the app keeps exactly the path it has today until the player that consumes this ships
   as its own change. */
function sseAudioStream(resp) {
  const dec = new TextDecoder();
  const reader = resp.body.getReader();
  let buf = '';
  return new ReadableStream({
    async pull(controller) {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) { controller.close(); return; }
        buf += dec.decode(value, { stream: true });
        let nl;
        let sent = 0;
        while ((nl = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (!line.startsWith('data:')) continue;
          const payload = line.slice(5).trim();
          if (!payload || payload === '[DONE]') continue;
          let j;
          try { j = JSON.parse(payload); } catch (e) { continue; }
          const parts = (j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || [];
          for (const part of parts) {
            const inl = part.inlineData;
            if (!inl || !inl.data) continue;
            const bytes = b64ToBytes(inl.data);
            if (bytes && bytes.length) { controller.enqueue(bytes); sent += bytes.length; }
          }
        }
        /* One read per pull, so the consumer drains what arrived instead of the stream buffering a
           whole sentence to hand it over at once. */
        if (sent) return;
      }
    },
    cancel() { try { reader.cancel(); } catch (e) {} }
  });
}
async function geminiTtsStream(env, text, lang, askVoice) {
  const key = geminiKey(env);
  if (!key || !text) return null;
  const voice = (askVoice && GEMINI_VOICES.includes(askVoice) ? askVoice : '') || (env && env.TTS_VOICE) || 'Kore';
  const body = JSON.stringify({
    contents: [{ role: 'user', parts: [{ text: String(text).slice(0, 1200) }] }],
    generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } } }
  });
  for (const model of GEMINI_TTS_MODELS) {
    if (!ttsRoom(model)) continue;
    try {
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':streamGenerateContent?alt=sse&key=' + encodeURIComponent(key), { method: 'POST', headers: { 'content-type': 'application/json' }, body });
      if (r.status === 429) { ttsSpend(model); ttsSpend(model); ttsSpend(model); continue; }
      if (!r.ok || !r.body) continue;
      ttsSpend(model);
      return { stream: sseAudioStream(r), ct: 'audio/L16;rate=24000', src: 'gemini stream ' + model };
    } catch (e) {}
  }
  return null;
}
/* ---- speech to text ----
   Workers AI shares one 10,000-neuron daily allowance with chat, vision and TTS, so whisper runs out
   most evenings and every call goes silent. Gemini transcribes the same webm directly, on a quota
   that chat does not spend, so hearing him no longer depends on the neuron budget. Whisper stays as
   the fallback for the case where the Gemini quota is the one that is gone. */
async function geminiStt(env, b64, mime, lang, errs) {
  const key = geminiKey(env);
  if (!key) return '';
  const ask = 'Transcribe this recording word for word. Output only the transcript, in the language it was spoken: Arabic speech in Arabic letters, never Latin transliteration, and English speech in Latin letters, never Arabic transliteration. No commentary.' + (lang ? ' The speaker is using ' + lang + '.' : '');
  const body = JSON.stringify({
    contents: [{ role: 'user', parts: [{ text: ask }, { inline_data: { mime_type: mime || 'audio/webm', data: b64 } }] }],
    generationConfig: { temperature: 0, maxOutputTokens: 400 }
  });
  /* Three names for the same class of model, because free-tier 503s ("high demand") are frequent and
     short: the first name that answers wins, and a 503 gets one immediate retry before moving on.
     gemini-3.5-flash is deliberately not here - it is the chat model with a 20-a-day budget, and
     spending it on listening would take away the answers. */
  for (const model of ['gemini-3.5-flash-lite', 'gemini-flash-lite-latest', 'gemini-3.1-flash-lite']) {
    try {
      let r = await timeout(fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent?key=' + encodeURIComponent(key), { method: 'POST', headers: { 'content-type': 'application/json' }, body }), 25000);
      if (r.status === 503) { await new Promise(res => setTimeout(res, 350)); r = await timeout(fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent?key=' + encodeURIComponent(key), { method: 'POST', headers: { 'content-type': 'application/json' }, body }), 25000); }
      if (!r.ok) { if (errs) errs.push('gemini ' + model + ' ' + r.status + ' ' + (await r.text()).slice(0, 120)); continue; }
      const j = await r.json();
      const t = ((j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || []).map(p => p.text || '').join('').trim();
      if (t) return t;
    } catch (e) { if (errs) errs.push('gemini err ' + String(e.message || e).slice(0, 80)); }
  }
  return '';
}
/* A worker never sends a sentence a person reads. The text stays in `content` so a client that predates the
   code still shows something, and the code is what a current client renders through the pack the person
   already has - because the pack has 105 languages and this file has two. The codes are distinct on purpose:
   "the answer timed out", "the build is busy" and "something went wrong" are three different situations and
   the person's next move differs, so collapsing them into one would be a lie told for tidiness. */
const jsonReply = (text, src, code, retrySeconds, resetsAt) => new Response(JSON.stringify({
  choices: [{ message: { content: text } }],
  ...(code ? { lucid_code: code } : {}),
  ...(retrySeconds ? { retry_seconds: retrySeconds } : {}),
  /* When the answer comes back is an instant, not a duration, and the client turns it into the clock the
     person's own phone shows. A number the worker cannot render in the right timezone is a number only. */
  ...(resetsAt ? { resets_at: resetsAt } : {}),
}), { headers: { ...CORS, 'content-type': 'application/json', 'x-lucid-source': src } });
/* Midnight UTC, as an epoch: when the free Workers AI pool is whole again. Computed rather than typed so a
   month boundary cannot make it a day wrong. */
function nextUtcMidnight(now) {
  const t = new Date(now || Date.now());
  return Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate() + 1, 0, 0, 0);
}
const sseOf = (stream, src) => new Response(stream, { headers: { ...CORS, 'content-type': 'text/event-stream', 'x-lucid-source': src } });
/* The text of an OpenAI-style SSE stream, joined back into one string. Used where the answer has to be
   read before it is sent (the compute step). A body that is not SSE is taken as text. */
async function readSseText(resp) {
  /* A hop does not hand back a Response: geminiSse returns the piped ReadableStream and sseOf is what
     wraps it. Calling resp.text() on that threw "resp.text is not a function", which the hop loop read
     as a provider failure and which then opened the breaker on the hop that had answered. Measured
     2026-12-20: four rows of exactly that, and every hard call answered with a badge. */
  let raw = '';
  if (resp && typeof resp.text === 'function') raw = await resp.text();
  else {
    const stream = (resp && resp.body) ? resp.body : resp;
    if (stream && typeof stream.getReader === 'function') {
      const rd = stream.getReader(), dec = new TextDecoder();
      for (;;) { const { done, value } = await rd.read(); if (done) break; raw += dec.decode(value, { stream: true }); }
    } else raw = String(resp == null ? '' : resp);
  }
  let out = '';
  for (const line of raw.split('\n')) {
    const t = line.trim();
    if (!t.startsWith('data:')) continue;
    const d = t.slice(5).trim();
    if (!d || d === '[DONE]') continue;
    try { const o = JSON.parse(d); for (const ch of (o.choices || [])) out += ((ch.delta || {}).content) || ''; }
    catch (e) {}
  }
  return out || raw;
}


const BUILD_RE = /\b(build|create|make|generate|design|write|code)\b[^.\n]{0,50}\b(website|web ?site|landing|web ?page|page|site|web ?app|app|game|dashboard|portfolio|presentation|slides?|deck|calculator|form)\b|(اعمل|اعملي|اعملّي|اعملى|صمم|صممي|انشئ|أنشئ|ابني|ابنيلي|اكتب|كوّن|جهز|جهّز)[^.\n]{0,50}(موقع|صفحة|صفحه|تطبيق|لعبة|لعبه|عرض تقديمي|بريزنتيشن|سلايدات|لوحة|حاسبة|ماكينة حساب)/i;
const BUILD_SYS = `You are Lucid's builder. The user wants a finished website, web app, game or presentation. Deliver it NOW, complete, in one reply.
Rules:
- Output ONE short sentence (in the user's language) then ONE complete, self-contained HTML file in a single \`\`\`html code block, then at most two short lines saying what you built. Never ask questions first. Never promise "I will make it" without the code.
- The file must be a full document (<!DOCTYPE html>, head with viewport meta, inline <style> and inline <script>). No external files, no build step. You may use system fonts and inline SVG/emoji/CSS gradients for visuals. Do not use external image URLs.
- Make it look professional and modern: strong hero, real sections with real copy written for the topic (no lorem ipsum, no placeholders), responsive mobile-first, good spacing and contrast, buttons that work, smooth interactions.
- If the user writes Arabic: Arabic text, lang="ar" dir="rtl", an Arabic-friendly font stack (Tahoma, system-ui).
- For websites and landing pages build, with real specific copy for the topic: sticky nav with anchor links, a hero (headline, subline, two buttons, gradient background), a stats strip, a services/features grid of 6 cards with emoji icons, a 3-step how-it-works, 2 testimonials, a 3-item FAQ using <details>, a contact form with a JS success message, and a footer. Use CSS variables, compact CSS (short rules, no repeated blocks), hover effects, and a simple scroll-reveal. Keep the whole file between 6 and 9 KB so it finishes fast. Make it beautiful, not long.
- Presentations: a full-screen slide deck in HTML (one section per slide, 8-12 slides, arrow keys and swipe and on-screen buttons to navigate, slide counter).
- Games and apps: fully working logic in inline JS, touch friendly.
- Finish the whole file, never cut it short.`;

const VOICE_SYS = ' You are on a live phone call right now, speaking out loud. Answer the question fully in speech: give the result first, then the two or three steps that justify it, then stop. Short by discipline, not by a cap - when the question has an answer in it, the answer and the reasons for it are what to say, and nothing else. No lists, no headings, no markdown, no emoji, no code unless he asks for code. Never open with "Sure", "Certainly", "Of course", or a summary of what you are about to say - answer. Say numbers and names plainly so they can be heard. Start by restating, in one short sentence, what you were given: the quantities, the rates and the dates. Then, whenever a number has to be calculated, write the calculation as an expression in double square brackets and never write the result yourself: the system replaces each bracket with the value it computed and you use that value. A bracket holds a calculation only: never put a comparison, an equation or a reason inside one - [[91=91]] and [[7=7]] are not calculations, and they reach the ear as 91 equals 91. Write the reason in words and use a bracket only where a number belongs. Numbers: [[108*13.2]], [[round(1875*0.45359237,1)]]. Dates: [[date(2026-03-03)+47d+25d]], which comes back as the date and its weekday. Only those forms are understood; anything else is refused and your answer is not sent. Egyptian Arabic when he speaks Arabic, English when he speaks English. Egyptian means the way people talk in Cairo, not Levantine and not MSA: never بدك or شو or هلق or منيح, and never a written sentence like \"الطرق السريعة المؤدية للمدخل\" - say \"الطرق اللي بتودي على المدخل\". Short sentences, the way a person talks to a friend.';

/* ---------------- provider accounting ----------------
   One row per provider attempt. The reason it exists: when the question was "how many AI calls does
   this make in a day and what is the success rate", nobody could answer it - not this agent, not the
   other product's - and a night went into probing instead. A row here is a query next time. It can
   never affect a reply: every failure is swallowed, and the insert rides on waitUntil. */
let usageReady = false;
async function usageEnsure(env) {
  if (usageReady || !env || !env.LUCID_DB) return;
  await env.LUCID_DB.prepare('CREATE TABLE IF NOT EXISTS usage (ts INTEGER NOT NULL, route TEXT NOT NULL, model TEXT NOT NULL, ok INTEGER NOT NULL, ms INTEGER NOT NULL, neurons INTEGER)').run();
  /* A table created before the neuron column existed gets it added rather than being left behind: the first
     version of this table had five columns, and a database that predates this line would otherwise never
     record a single neuron. On a table that already has it the ALTER fails with "duplicate column", which is
     the normal case and not an error worth reporting. Same for the token columns, added 2026-12-24 when the
     neuron count turned out to be underivable without them. */
  try { await env.LUCID_DB.prepare('ALTER TABLE usage ADD COLUMN neurons INTEGER').run(); } catch (e) {}
  try { await env.LUCID_DB.prepare('ALTER TABLE usage ADD COLUMN prompt_tokens INTEGER').run(); } catch (e) {}
  try { await env.LUCID_DB.prepare('ALTER TABLE usage ADD COLUMN completion_tokens INTEGER').run(); } catch (e) {}
  usageReady = true;
}
/* What the response says the call cost, when it says anything. Current Workers AI models return
   usage.neurons; a streamed answer or a raw Response has no JSON body to read, and those rows record null.
   The null is the point of this function: it says "this response did not carry a count", which a zero would
   not, and it is why no comment here has to make a claim about what Workers AI returns. */
const neuronsOf = (r) => {
  const n = r && r.usage && r.usage.neurons;
  return (typeof n === 'number' && isFinite(n)) ? n : null;
};
/* TOKENS, BECAUSE THAT IS WHAT THE RESPONSE ACTUALLY CARRIES. Measured 2026-12-24: every row in the usage
   table had a null neuron count - build 617, chat 527, tts 138, stt 71, vision 5, image 3, all of them null -
   because neuronsOf() reads usage.neurons and Workers AI does not return that field. It returns prompt and
   completion token counts. So the count is derived here, from the published per-model rates already recorded
   in this file, and the tokens are stored beside it so the derivation can be checked later without guessing
   which rate was in force. A null neuron count beside a token count is a fact; a null with no tokens is a
   row nobody can ever price. */
const tokensOf = (r) => {
  const u = (r && r.usage) || {};
  const p = typeof u.prompt_tokens === 'number' ? u.prompt_tokens : null;
  const c = typeof u.completion_tokens === 'number' ? u.completion_tokens : null;
  if (p === null && c === null) return null;
  return { prompt: p || 0, completion: c || 0 };
};
/* The published rates, per million tokens, read 2026-12-08 from
   https://developers.cloudflare.com/workers-ai/platform/pricing/ and recorded in the comment above. Matched
   by substring so a dated model id still finds its rate; an unmatched model gets no derivation rather than a
   guess, and its row keeps the tokens for whoever adds the rate. */
const NEURON_RATES = [
  ['qwen2.5-coder-32b', 60000, 90909],
  ['llama-3.3-70b', 26668, 204805],
  ['mistral-small-3.1-24b', 31876, 50488],
  ['llama-3.1-8b', 4119, 34868],
];
const neuronsFor = (model, tokens) => {
  if (!tokens) return null;
  const hit = NEURON_RATES.find(([needle]) => String(model || '').includes(needle));
  if (!hit) return null;
  const n = (tokens.prompt * hit[1] + tokens.completion * hit[2]) / 1e6;
  return Math.round(n * 100) / 100;
};
function usage(env, ctx, route, model, ok, ms, what) {
  if (!env || !env.LUCID_DB) return;
  /* `what` is either a token object from tokensOf() or a number a caller already had. Both are accepted, so a
     route that learns to pass tokens does not need every other route changed in the same commit. */
  const tokens = what && typeof what === 'object' ? what : null;
  const neurons = tokens ? neuronsFor(model, tokens) : (typeof what === 'number' && isFinite(what) ? what : null);
  const p = (async () => {
    try {
      await usageEnsure(env);
      await env.LUCID_DB.prepare('INSERT INTO usage (ts, route, model, ok, ms, neurons, prompt_tokens, completion_tokens) VALUES (?1,?2,?3,?4,?5,?6,?7,?8)')
        .bind(Date.now(), String(route).slice(0, 24), String(model).slice(0, 80), ok ? 1 : 0, Math.max(0, Math.round(ms)), neurons, tokens ? tokens.prompt : null, tokens ? tokens.completion : null).run();
    } catch (e) { /* accounting never breaks a reply */ }
  })();
  if (ctx && ctx.waitUntil) { try { ctx.waitUntil(p); } catch (e) {} }
  return p;
}

/* A build answer is a document or it is nothing. A text model handed a build prompt answers with an
   outline - "**Hero Section** * **Headline:" - which looks like a reply and is not a site. Shipping
   that is worse than saying the build is busy, so the answer is validated before anyone sees it. */
const isHtmlDoc = (t) => {
  const s = String(t || '');
  if (s.length < 400) return false;
  const opens = /<!doctype html|<html[\s>]/i.test(s);
  const closes = /<\/html>/i.test(s);
  const bodyish = /<(body|main|section|div|header)[\s>]/i.test(s);
  return opens && closes && bodyish;
};
const sseTextOf = (text, src) => new Response(
  'data: ' + JSON.stringify({ choices: [{ delta: { content: text } }] }) + '\n\ndata: [DONE]\n\n',
  { headers: { ...CORS, 'content-type': 'text/event-stream', 'x-lucid-source': src } });
const buildBusy = (ar) => new Response(JSON.stringify({ choices: [{ message: { content: ar
  ? 'البناء مشغول دلوقتي. استنى دقيقة وابعت تاني.'
  : 'The build is busy right now. Give it a minute and ask again.' } }], lucid_code: 'build_busy' }),
  { headers: { ...CORS, 'content-type': 'application/json', 'x-lucid-source': 'build-unavailable', 'x-lucid-build': 'unavailable', 'cache-control': 'no-store' } });

/* Gemini first for builds: its quota is its own, while Workers AI is a 10,000-neuron daily pool
   shared with the other DATUM products, and the build path was spending refusals out of it. Workers
   AI stays as the fallback, not the road. */
/* WHAT ONE BUILD COSTS IN WORKERS AI NEURONS
   The neuron count is recorded from the response itself when the response carries one (usage.neurons on
   current models), and the token counts are kept beside it. These per-model figures are the estimate for
   reading a row that has no count - a streamed answer, or a model that returns only tokens - and they are
   computed from Cloudflare's published rates, not measured: input from BUILD_SYS (1,831 chars, ~490 tokens),
   output from the 13,200-character document the build path actually returns (~3,300 tokens).
     qwen2.5-coder-32b-instruct   60,000 in / 90,909 out per M  -> ~329 neurons  (30 builds a day)
     llama-3.3-70b-instruct-fp8   26,668 in / 204,805 out per M -> ~689 neurons  (14 builds a day)
     mistral-small-3.1-24b        31,876 in / 50,488 out per M  -> ~182 neurons  (54 builds a day)
     llama-3.1-8b-instruct         4,119 in / 34,868 out per M  -> ~117 neurons  (85 builds a day)
   flux-1-schnell at 768x768 and 6 steps is ~68 neurons per image (146 images a day).
   Rates: https://developers.cloudflare.com/workers-ai/platform/pricing/ (read 2026-12-08).
   Which is why the order below is Gemini, Gemini lite, Pollinations, and Workers AI last: one build
   through the 70b is 7% of the whole account's daily allowance, shared with three other products. */
/* Whether asking again can plausibly help. A 5xx is a provider having a bad moment and one more attempt is
   worth its cost; a 429 is the key saying no, and asking the same key again 400ms later gets the same no for
   the same price. Measured 2026-12-14 over six days of this table: 172 build rows are "gemini-3.5-flash
   http429" and another 36 are the same refusal on a second full pass, which together with the 503s was 320 of
   the 344 failures on a route that runs 438 times a day. None of them produced an answer. */
const retryable = (status) => [500, 502, 503, 504].includes(status);
async function buildAnswer(env, ctx, bm) {
  /* Every provider is its own path with its own record. geminiCall walks the whole chain and reports
     only the last error, which made a 503 on flash-lite and a 503 on the pool look like the same
     failure; here each model is asked, recorded and backed off on its own. */
  /* Set when a Gemini model answers 429: the key has refused, so the second full pass over the same chain
     would be the same refusal at the same price. */
  let quotaHit = false;
  const askGemini = async (msgs, tag) => {
    const key = geminiKey(env);
    if (!key) return null;
    for (const step of GEMINI_CHAIN) {
      for (let attempt = 0; attempt < 3; attempt++) {
        const t0 = Date.now();
        try {
          const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + step.model + ':generateContent?key=' + encodeURIComponent(key);
          const r = await timeout(fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(geminiBody(msgs, 8192, step.thinking, 0)) }), 45000);
          if (!r.ok) {
            usage(env, ctx, 'build', (tag + ' ' + step.model + ' http' + r.status).slice(0, 80), 0, Date.now() - t0);
            if (r.status === 429) { quotaHit = true; break; }
            if (!retryable(r.status) || attempt === 2) break;
            await new Promise(z => setTimeout(z, 400 * (attempt + 1)));
            continue;
          }
          const j = await r.json();
          const parts = (j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || [];
          const text = parts.map(x => x.text || '').join('');
          const ok = isHtmlDoc(text);
          usage(env, ctx, 'build', (tag + ' ' + step.model + (ok ? '' : ' no-doc len=' + text.length + ' tail=' + text.slice(-40).replace(/\s+/g, ' '))).slice(0, 80), ok, Date.now() - t0);
          if (ok) return { text, model: step.model };
          break; /* a document-less answer from this model: the next model, not the same one again */
        } catch (e) {
          const msg = String((e && e.message) || e);
          usage(env, ctx, 'build', (tag + ' ' + step.model + ' ' + msg).slice(0, 80), 0, Date.now() - t0);
          if (attempt === 2) break;
          await new Promise(z => setTimeout(z, 400 * (attempt + 1)));
        }
      }
    }
    return null;
  };
  if (geminiKey(env)) {
    const first = await askGemini(bm, 'gemini');
    if (first) return { text: first.text, model: 'gemini ' + first.model };
    /* The retry pass is for a document-less answer, which a stricter instruction can fix. It is not for a
       refused key: that pass wrote 36 + 26 rows of the same 429 and 503 over six days and answered nothing. */
    if (!quotaHit) {
      const second = await askGemini([...bm, { role: 'user', content: 'Your previous answer was not a complete HTML document. Return ONE complete file now. It must start with <!DOCTYPE html> and end with </html>, and stay under 9 KB.' }], 'gemini retry');
      if (second) return { text: second.text, model: 'gemini ' + second.model };
    }
  }
  /* Third path, outside both clouds: Pollinations serves text the way it serves images. If it returns
     something that is not a document the contract refuses it, so the cost of trying is one attempt. */
  {
    const tp = Date.now();
    try {
      const text = String(await pollinations(bm, 'openai-fast') || '');
      const ok = isHtmlDoc(text);
      usage(env, ctx, 'build', ('pollinations' + (ok ? '' : ' no-doc len=' + text.length + ' tail=' + text.slice(-40).replace(/\s+/g, ' '))).slice(0, 80), ok, Date.now() - tp);
      if (ok) return { text, model: 'pollinations openai-fast' };
    } catch (e) {
      usage(env, ctx, 'build', ('pollinations ' + String((e && e.message) || e)).slice(0, 80), 0, Date.now() - tp);
    }
  }
  if (env.AI) {
    for (const m of [M.code, M.big, M.mistral]) {
      const t0 = Date.now();
      try {
        const r = await timeout(relayRun(m, { messages: bm, max_tokens: 4500 }), 45000);
        const text = textOf(r).trim();
        const ok = isHtmlDoc(text);
        /* The row carries the neuron count the response returned, and the token counts beside it, so a row
           with a null neuron count is one whose response did not carry a count rather than one nobody looked
           at. The per-model figures above buildAnswer are the estimate for exactly those rows. */
        const u = (r && r.usage) ? (' in=' + (r.usage.prompt_tokens == null ? '?' : r.usage.prompt_tokens) + ' out=' + (r.usage.completion_tokens == null ? '?' : r.usage.completion_tokens)) : '';
        usage(env, ctx, 'build', (m + u + (ok ? '' : ' no-doc len=' + text.length)).slice(0, 80), ok, Date.now() - t0, tokensOf(r));
        if (ok) return { text, model: m };
      } catch (e) { usage(env, ctx, 'build', (m + ' ' + String((e && e.message) || e)).slice(0, 80), 0, Date.now() - t0); }
    }
  }
  return null;
}

async function brain(env, body, ctx) {
  const voice = !!body.voice;
  let messages = withIdentity((body.messages || []).slice(-30));
  if (voice && messages[0]) messages[0] = { role: 'system', content: messages[0].content + VOICE_SYS };
  const lastU = [...messages].reverse().find(m => m.role === 'user');
  const forced = (body.messages || []).some(m => m.role === 'system' && /Always reply in/.test(m.content));
  const langRule = forced ? 'Follow the required reply language from the system message.' : /[\u0600-\u06FF]/.test(lastU ? lastU.content : '') ? 'Reply in Egyptian-dialect Arabic only.' : 'Reply in English only (the question is in English), no Arabic.';
  if (lastU) messages = messages.map(m => m === lastU ? { ...m, content: m.content + '\n\n(' + langRule + ')' } : m);
  if (!voice && lastU && BUILD_RE.test(lastU.content) && lastU.content.length < 1500) {
    const conv = messages.filter(m => m.role !== 'system');
    const bm = [{ role: 'system', content: BUILD_SYS }, ...conv];
    const built = await buildAnswer(env, ctx, bm);
    /* No document from any provider means the build did not happen. Say so plainly instead of
       letting an outline stand in for a site. */
    if (!built) return buildBusy(/[\u0600-\u06FF]/.test(String(lastU.content || '')));
    return sseTextOf(built.text, 'build ' + built.model);
  }
  /* THE ARITHMETIC LUCID DOES ITSELF, BEFORE A MODEL IS ASKED. The calculator is pure and costs nothing,
     so it runs on every written question and answers only the shapes it can prove: a question that carries
     its own date and an offset. Everything else - including a question that states a date this parser
     cannot read - returns null and the hops answer exactly as before. A written question only: the call
     path's own compute step and restatement check are left alone. */
  if (!voice && lastU) {
    const computed = calcAnswer(String(lastU.content || ''));
    if (computed) {
      usage(env, ctx, 'chat', 'calc', 1, 0);
      return sseTextOf(computed, 'calc');
    }
  }
  if (!voice && lastU) {
    const map = mapCoordinateAnswer(lastU.content);
    if (map) {
      usage(env, ctx, 'chat', 'maps', 1, 0);
      return sseTextOf(map, 'maps');
    }
  }
  const hard = isHard(messages, body.mode);
  /* One chain, one wall clock. A hard written question gets room to reason; a phone call does not,
     because a person waits through silence and hangs up. */
  /* A call is allowed to think. It used to be forbidden (budget 0 on every call, whatever the
     question), which made every spoken answer a first guess: the same model that solved a three-step
     word problem in text answered it wrong three times out of three on a call. A hard call gets the
     written path's 1024; any other call gets a floor, because a call that cannot think is a call that
     guesses, and the floor costs nothing when the answer is short. */
  const budget = voice ? (hard ? 1024 : 384) : (hard ? 1024 : 0);
  const t0 = Date.now();
  const keys = [env.GEMINI_API_KEY, env.GEMINI_API_KEY_2].filter(Boolean);
  const hops = [];
  const kv = env.LUCID_KV || null;
  const dayKey = 'neurons:' + new Date().toISOString().slice(0, 10);
  let neuronsToday = 0;
  try { neuronsToday = kv ? (parseInt(await kv.get(dayKey) || '0', 10) || 0) : 0; } catch (e) { neuronsToday = 0; }
  /* A THINKING HOP IS FOR A HARD QUESTION, NOT ONLY FOR A PHONE CALL. Until 2026-12-25 this read
     `voice && hard`, so a written hard question never reached a model that reasons, and the six-question
     test measured what that costs: the date question ("Tuesday 3 March 2026, what is 47 days later?") was
     answered "Monday, April 20, 2026" by gemini-3.5-flash-lite, where the answer is Sunday 19 April 2026 -
     wrong by a day in both the date and the weekday, with Gemini quota to spare. The neuron floor still
     applies, because this hop spends neurons; what changed is that a written hard question may spend them. */
  const reasonAllowed = voice && hard && neuronsToday < NEURON_FLOOR;
  const groqHop = env.GROQ_API_KEY ? { provider: 'groq', model: CHAT_GROQ_MODEL, kind: 'groq' } : null;
  /* A hard call needs a model that can think. flash-lite is marked thinking:false, so a thinking budget
     never reaches it, and a hard call it answered was answered with no reasoning at all. Measured
     2026-12-20: the same word problem, correct in text and wrong three times out of three on a call,
     all three answered by flash-lite. gpt-oss-120b reasons without being asked, so on a hard call it
     goes ahead of the non-thinking hop. It is not given to a simple call: it is slower. */
  let groqPlaced = false, reasonPlaced = false;
  for (const step of GEMINI_CHAIN) {
    if (voice && hard && !step.thinking && reasonAllowed && !reasonPlaced) { hops.push({ provider: 'workersai-reason', model: REASON_AI_MODELS[0], kind: 'reason' }); reasonPlaced = true; }
    if (voice && hard && !step.thinking && groqHop && !groqPlaced) { hops.push(groqHop); groqPlaced = true; }
    /* A WRITTEN HARD QUESTION GETS A THINKING HOP TOO, AND GROQ COMES FIRST BECAUSE IT COSTS NO NEURONS.
       Measured 2026-12-25: with the thinking hop gated on `voice && hard`, every written hard question was
       answered by gemini-3.5-flash-lite, and the date question came back wrong by a day in both the date and
       the weekday. Making the Workers AI reason hop available to text instead changed nothing, because
       reasonAllowed also needs neuronsToday < NEURON_FLOOR - the one hop that reasons is the one that runs out
       every afternoon. So a written hard question prefers Groq, which spends no neurons, and falls back to the
       Workers AI reason hop only when Groq has no key: the day the key is missing, behaviour is exactly what
       it was before this line existed. NEURON_FLOOR is deliberately untouched. */
    if (!voice && hard && !step.thinking && !groqPlaced && !reasonPlaced) {
      if (groqHop) { hops.push(groqHop); groqPlaced = true; }
      else if (reasonAllowed) { hops.push({ provider: 'workersai-reason', model: REASON_AI_MODELS[0], kind: 'reason' }); reasonPlaced = true; }
    }
    keys.forEach((k, i) => hops.push({ provider: 'gemini' + (i + 1), model: step.model, kind: 'gemini', key: k, thinking: step.thinking }));
  }
  if (groqHop && !groqPlaced) hops.push(groqHop);
  hops.push({ provider: 'workersai', model: CHAT_AI_MODEL, kind: 'ai' });
  /* What each hop is doing right now, read once instead of per hop. */
  const hopKeys = hops.map(h => 'hop:dead:' + h.provider + ' ' + h.model);
  const readBreaker = async (k) => { try { const v = kv ? await kv.get(k) : null; return v ? JSON.parse(v) : null; } catch (e) { return null; } };
  const states = kv ? await Promise.all(hopKeys.map(readBreaker)) : hopKeys.map(() => null);
  const skipped = [];
  /* A breaker on every hop must never be the reason nobody answers. Measured 2026-12-20 at 22:08:
     after a day of testing, every hop had tripped, all of them were skipped, and the app answered
     "The answer took too long" without trying anything - 99 errors in 154 calls. So when every hop is
     open, the one whose cooldown ends soonest is tried anyway and the header says breaker-override. */
  const nowMs = Date.now();
  const openAt = (st) => (st && st.until && Date.parse(st.until) > nowMs) ? Date.parse(st.until) : 0;
  if (states.length && states.every(st => openAt(st))) {
    let pick = 0;
    states.forEach((st, i) => { if (openAt(st) < openAt(states[pick])) pick = i; });
    skipped.push('breaker-override:' + hops[pick].provider + ' ' + hops[pick].model);
    states[pick] = null;
  }
  if (voice && hard && !reasonAllowed) skipped.push('workersai-reason pool-floor ' + neuronsToday + '/' + NEURON_POOL);
  let retryAfter = 0, attempted = 0, oursFails = 0, providerFails = 0;
  /* Set when a hop refused because the day's free allowance is spent, which is a fact about tomorrow and
     not about this minute. Declared here, beside the other counters, so the final badge can tell it apart. */
  let allocSpent = false;
  for (let n = 0; n < hops.length; n++) {
    const hop = hops[n], hopIndex = n + 1;
    const st = states[n];
    const left = CHAT_DEADLINE - (Date.now() - t0);
    const reserve = n === hops.length - 1 ? 0 : LAST_HOP_RESERVE;
    if (left - reserve < 700) { usage(env, ctx, 'chat', hop.provider + ' ' + hop.model + ' hop' + hopIndex + ' deadline', 0, 0); break; }
    if (st && st.until && Date.parse(st.until) > Date.now()) {
      /* Skipped, not failed: the record says the breaker opened it and why, so a transcript that reads
         "flash was skipped" does not get read as "flash was asked and refused". */
      skipped.push(hop.provider + ' ' + hop.model);
      usage(env, ctx, 'chat', hop.provider + ' ' + hop.model + ' hop' + hopIndex + ' breaker-open', 0, 0);
      continue;
    }
    const hopBudget = Math.min(hopDeadline(hop, voice, st), left - reserve);
    attempted++;
    const tp = Date.now();
    try {
      const r = await timeout((async () => {
        /* Gemini speaks its own SSE; the app reads OpenAI-style SSE, so the stream is converted here.
           Passing the raw Response through produced the body "[object Response]" - a live break caught
           by the first nonce question after the deploy. */
        if (hop.kind === 'gemini') { const g = await geminiCall(env, messages, voice ? 1200 : 2048, true, budget, hop.key, { model: hop.model, thinking: hop.thinking }); return geminiSse(g.res); }
        if (hop.kind === 'groq') return await groqCall(env, messages, voice ? 1200 : 2048);
        if (hop.kind === 'reason') {
          let bad = null;
          for (const m of REASON_AI_MODELS) {
            /* One name refusing must not take the hop with it: qwq-32b answered 5028 in 27ms and the
               exception left the loop, so the two names behind it were never tried. */
            try {
              const rr = await relayRun(m, { messages, stream: true, max_tokens: 2048 });
              if (rr && rr.ok) { hop.model = m; return rr; }
              bad = new Error('http' + (rr ? rr.status : '0'));
            } catch (e) { bad = e; }
          }
          throw bad || new Error('no-reason-model');
        }
        return await relayRun(CHAT_AI_MODEL, { messages, stream: true, max_tokens: 2048 });
      })(), hopBudget);
      const ms = Date.now() - tp;
      usage(env, ctx, 'chat', hop.provider + ' ' + hop.model + ' hop' + hopIndex, 1, ms);
      if (hop.kind === 'reason') {
        /* The pool is shared with the image path, so the spend is recorded on the day. A streamed answer
           does not report its token counts back, so this is an estimate from the prompt and a fixed
           output allowance, and the row says est-neurons rather than presenting it as measured. */
        const est = Math.ceil((JSON.stringify(messages).length / 4 + 1200) * 1.0);
        usage(env, ctx, 'reason', hop.model + ' est-neurons=' + est, 1, ms);
        if (kv && ctx && ctx.waitUntil) ctx.waitUntil((async () => { try { const cur = parseInt(await kv.get(dayKey) || '0', 10) || 0; await kv.put(dayKey, String(cur + est)); } catch (e) {} })());
      }
      /* Which hop carried the last answer, readable from /api/health. Provider, model and time only:
         no key material, ever. */
      try { if (env.LUCID_KV && ctx && ctx.waitUntil) ctx.waitUntil(env.LUCID_KV.put('chat:lasthop', JSON.stringify({ provider: hop.provider, model: hop.model, ms, at: new Date().toISOString() }))); } catch (e) {}
      if (kv && ctx && ctx.waitUntil) ctx.waitUntil((async () => { try { await kv.delete(hopKeys[n]); } catch (e) {} })());
      /* +think means the request carried a thinking budget, which only a step marked thinking can be sent:
       the label said +think for flash-lite too, a model that is never given thinkingConfig, so a header
       read as "the call was thinking" when the call was not. */
      const skipNote = skipped.length ? ' (skipped: ' + skipped.join(', ') + ' breaker)' : '';
      const label = hop.provider + ' ' + hop.model + (hop.kind === 'gemini' && hop.thinking && budget ? '+think' : '') + skipNote;
      /* EVERY CALL'S ANSWER IS COMPUTED BEFORE IT IS SPOKEN, NOT ONLY A HARD ONE. This was gated on
         `voice && hard`, and measured on the live worker on 1 Jan 2027 that gate is the whole failure: a
         person asked "عندي ٣٠٠ جنيه، اشتريت حاجة بـ ٢٥٠ وحاجة تانية بـ ٤٠، فاضل معايا كام؟", the question was
         not classified hard, so nothing evaluated the bracket and the TTS read the markup aloud - the
         transcript of the audio says "الفلوس اللي باقية معاك هي 30 - 250 - 40 جنيه", the remainder was never
         said, and a subtraction was read out instead of its result. The same gate let a date expression be
         spoken as "[[date(2026-03-03)+0d]]" inside a sentence. computePass is pure and costs nothing, so it
         runs on every voice answer now, and the log, the unverified figures and the tautology strip go with
         it. The cost is latency on a call: the answer is collected before it is spoken instead of streaming
         token by token. A call that reads markup aloud is worse than a call that starts a moment later. */
      if (voice) {
        const raw = await readSseText(r);
        const cp = computePass(raw);
        const given = restatement(cp.text);
        const refused = cp.log.some(l => /=REFUSED$/.test(l));
        const bad = unverifiedFigures(cp.text, cp.log, lastU && lastU.content, given);
        const invented = inventedLiterals(cp.log, lastU && lastU.content, given);
        const tag = ' compute=' + (cp.log.length ? cp.log.slice(0, 6).join(',') : 'none') +
                    (given ? ' given="' + given.slice(0, 120) + '"' : '') +
                    (bad.length ? ' UNVERIFIED=' + bad.join(',') : '') +
                    (invented.length ? ' INVENTED=' + invented.join(',') : '') +
                    (registerMarkers(cp.text).length ? ' REGISTER=' + registerMarkers(cp.text).join(',') : '');
        /* A bracket never ships. If the parser could not evaluate one, the answer is not sent at all:
           markup in a spoken answer is worse than no answer, and a figure guessed around it is worse
           still. The computed values that did evaluate are kept in the header so the failure is visible. */
        if (refused) {
          const arRef = /[\u0600-\u06FF]/.test(String(lastU ? lastU.content : ''));
          return sseTextOf(arRef ? 'مش قادر أحسب الجزء ده بشكل موثوق، فمش هخمّن. جرّب تسألني بطريقة تانية.'
                                 : 'I could not work that part out reliably, so I will not guess it. Ask me another way.',
                           label + tag + ' REFUSED=shipped-nothing');
        }
        /* The answer a person hears has the tautology removed; the log keeps the text the model wrote, so the
           difference between what was written and what was said stays visible on the same header. */
        const spoken = stripTautologies(cp.text, cp.log);
        return sseTextOf(spoken, label + tag + (spoken !== cp.text ? ' TAUTOLOGY-STRIPPED' : ''));
      }
      return sseOf(r, label);
    } catch (e) {
      const msg = String((e && e.message) || e);
      /* WHERE THE FAILURE CAME FROM. A provider refusing is a fact about the world and the breaker is
         the right answer. A throw inside our own client is a fact about us: on 2026-12-20 a TypeError
         in our own code was counted as a provider failure, opened the breaker on the hop that had just
         answered, and hid the bug behind an outage for an hour. So the two are counted apart, the
         breaker only ever responds to the provider, and the health row for ours is the loud one. */
      /* The pool's own words. Workers AI answers "you have used up your daily free allocation of 10,000
         neurons"; the relay hands the provider's message through, so this is where the chain learns that the
         refusal it just got is the day's allowance rather than a bad moment. It is matched, not guessed from
         a status: a 429 can be either. */
      if (/daily free allocation|free allocation of|used up your daily/i.test(msg)) allocSpent = true;
      const ours = (e instanceof TypeError) || (e instanceof ReferenceError) || (e instanceof SyntaxError) ||
                   /is not a function|is not defined|Cannot read|Cannot set|of undefined|of null/.test(msg);
      const hm = /http(\d+)/.exec(msg);
      /* THE STATUS WAS THE ONE FACT THIS ROW COULD NOT CARRY. geminiCall throws 'gemini-<model>-<status>',
         which carries no 'http', so it fell through to a 24-character cut: 'gemini-gemini-3.5-flash-429'
         truncated to exactly 'gemini-gemini-3.5-flash-', and a 429, a 503 and a dead fetch all read as the
         same row. Measured 2026-12-25: that is why the flash hop took three looks to explain. The status is
         read out of the message here, which also lets the badge below see a 429 and say "wait a minute"
         instead of "no model could be reached". */
      const sm = /-(\d{3})$/.exec(msg);
      const code = ours ? 'OURS ' + msg.slice(0, 60) : /timeout/.test(msg) ? 'timeout' : hm ? 'http' + hm[1] : (msg === 'no-key' ? 'no-key' : sm ? 'http' + sm[1] : msg.slice(0, 24));
      if (ours) oursFails++; else providerFails++;
      /* THE REASON, WHERE A READER CAN SEE IT. The status alone cannot say whether the day's quota is spent
         or the model is not entitled on this key; the provider's sentence can. It goes into the 24h usage
         rows so it survives a restart, and into KV so /api/health shows it without a query. */
      const whyText = ((/\bhttp\d{3}\s+([\s\S]+)$/.exec(msg) || [])[1] || '').trim();
      if (!ours && whyText) {
        usage(env, ctx, 'chat', (hop.provider + ' ' + hop.model + ' why ' + whyText).slice(0, 90), 0, 0);
        if (env.LUCID_KV && ctx && ctx.waitUntil) ctx.waitUntil((async () => { try { await env.LUCID_KV.put('chat:lastwhy', JSON.stringify({ provider: hop.provider, model: hop.model, code, why: whyText.slice(0, 300), at: new Date().toISOString() })); } catch (e) {} })());
      }
      if (/http429|http402|4006/.test(code)) retryAfter = retryAfter || 60;
      usage(env, ctx, 'chat', hop.provider + ' ' + hop.model + ' hop' + hopIndex + ' ' + code, 0, Date.now() - tp);
      if (kv && ctx && ctx.waitUntil) ctx.waitUntil((async () => {
        try { const k = 'err:' + (ours ? 'ours' : 'provider') + ':' + new Date().toISOString().slice(0, 10); const cur = parseInt(await kv.get(k) || '0', 10) || 0; await kv.put(k, String(cur + 1)); } catch (e) {}
      })());
      if (ours) continue;
      if (kv && ctx && ctx.waitUntil) ctx.waitUntil((async () => {
        try {
          const prev = await readBreaker(hopKeys[n]);
          const now = Date.now();
          const recent = prev && prev.at && (now - Date.parse(prev.at) < BREAKER_WINDOW_MS) ? (prev.n || 1) : 0;
          const n2 = recent + 1;
          const next = { n: n2, at: new Date(now).toISOString(), why: code };
          if (n2 >= BREAKER_AFTER) next.until = new Date(now + BREAKER_COOLDOWN_MS).toISOString();
          await kv.put(hopKeys[n], JSON.stringify(next));
        } catch (e) {}
      })());
    }
  }
  /* Nothing answered. Say so and say when to come back - never a spinner without a deadline. */
  return chatBadge(/[\u0600-\u06FF]/.test(String(lastU ? lastU.content : '')), retryAfter, attempted, attempted > 0 && providerFails === 0 && oursFails > 0, allocSpent);
}


/* ---- the compute step ------------------------------------------------------------------------
   Measured 2026-12-20, six call runs: five miscalculated a step and then reported a number
   consistent with that miscalculation. The model is honest about a sum it got wrong, so the fix is
   not a bigger model: the model writes the calculation, this evaluates it, and the value in the
   answer is the evaluated one.

   No eval and no Function: a recursive-descent parser over digits, . + - * / % and parentheses, and
   anything else in the expression is a refusal. A parser that accepts a call would let a model smuggle
   one in, and a compute step that can be bypassed is worse than none. */
function arithEval(src) {
  const s = String(src);
  let i = 0;
  const ws = () => { while (i < s.length && /\s/.test(s[i])) i++; };
  /* 47d is forty-seven days and 3w is twenty-one: the letter is a unit marker and nothing else, so a
     bare d or w is a refusal. Measured 2026-12-20: the model wrote 3w and the whole date refused, which
     withheld the answer - correct behaviour for an unknown form, and the form was worth having. */
  const num = () => {
    ws(); const m = /^\d+(\.\d+)?/.exec(s.slice(i)); if (!m) throw new Error('num');
    i += m[0].length;
    let v = parseFloat(m[0]);
    if (s[i] === 'd') i++;
    else if (s[i] === 'w') { i++; v = v * 7; }
    return v;
  };
  /* round(x) and round(x, n) are the only names this parser knows. A whitelist of one function is
     still a whitelist: anything else is a refusal, so a model cannot reach a call through it. */
  const ident = () => {
    ws();
    /* date(2026-03-03) is a day number, and adding days to it is plain integer arithmetic, so the
       calendar stays inside the same no-eval parser. The result is formatted back as a date by
       computePass, which is the only place that knows the value is a day rather than a quantity. */
    const dm = /^date\s*\(\s*(\d{4})-(\d{2})-(\d{2})\s*\)/.exec(s.slice(i));
    if (dm) {
      i += dm[0].length;
      const y = +dm[1], mo = +dm[2], da = +dm[3];
      const t = Date.UTC(y, mo - 1, da);
      const back = new Date(t);
      if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== da) throw new Error('date');
      return Math.round(t / 86400000);
    }
    const im = /^int\s*\(/.exec(s.slice(i));
    if (im) {
      i += im[0].length;
      const v = expr(); ws();
      if (s[i] !== ')') throw new Error('int-paren');
      i++;
      return v < 0 ? Math.ceil(v) : Math.floor(v);
    }
    const m = /^round\s*\(/.exec(s.slice(i));
    if (!m) return null;
    i += m[0].length;
    const v = expr();
    ws();
    let digits = 0;
    if (s[i] === ',') { i++; digits = num(); ws(); }
    if (s[i] !== ')') throw new Error('round-paren');
    i++;
    if (!(digits >= 0 && digits <= 6)) throw new Error('round-digits');
    const f = Math.pow(10, digits);
    return Math.round(v * f) / f;
  };
  const factor = () => { ws(); const r = ident(); if (r !== null) return r; if (s[i] === '(') { i++; const v = expr(); ws(); if (s[i] !== ')') throw new Error('paren'); i++; return v; } if (s[i] === '-') { i++; return -factor(); } return num(); };
  const term = () => { let v = factor(); for (;;) { ws(); const c = s[i]; if (c === '*' || c === '/' || c === '%') { i++; const r = factor(); v = c === '*' ? v * r : c === '/' ? v / r : v % r; } else return v; } };
  function expr() { let v = term(); for (;;) { ws(); const c = s[i]; if (c === '+' || c === '-') { i++; const r = term(); v = c === '+' ? v + r : v - r; } else return v; } }
  const v = expr(); ws();
  if (i !== s.length) throw new Error('trailing');
  if (!isFinite(v)) throw new Error('infinite');
  return v;
}
/* Every [[expression]] becomes its value. The log keeps the expression and the value, so a wrong
   number can be traced to the arithmetic or to the model in one look. */
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
function dayToDate(days) {
  const d = new Date(days * 86400000);
  const iso = d.toISOString().slice(0, 10);
  return iso + ' (' + WEEKDAYS[d.getUTCDay()] + ')';
}
function computePass(text) {
  const log = [];
  const out = String(text).replace(/\[\[([^\[\]]{1,160})\]\]/g, (m, e) => {
    try {
      const v = arithEval(e);
      if (/date\s*\(/.test(e)) { const ds = dayToDate(v); log.push(e.trim() + '=' + ds); return ds; }
      const r = Math.round(v * 1e6) / 1e6; log.push(e.trim() + '=' + r); return String(r);
    }
    /* A bracket the parser refuses is never shipped as markup: the person would see or hear [[...]].
       The expression stays, without its brackets, and the log says REFUSED so the answer is not read as
       computed. */
    catch (err) { log.push(e.trim() + '=REFUSED'); return e.trim(); }
  });
  return { text: out, log };
}

/* A REASON THAT IS DELETED BY BEING COMPUTED. The call prompt tells the model to put each calculation in a
   bracket and never write the result itself, and computePass replaces every bracket with its bare value. A
   reason written inside a bracket therefore arrives with its reasoning removed: "because [[91/13]] equals 7"
   reaches the ear as "7 equals 7", and "[[13*7]] = ninety-one" as "91 equals ninety-one". Measured on the live
   worker on 1 Jan 2027, three runs of the same question: "91 equals 91", "which equals 7", "91 equals
   ninety-one" - each one a right answer explained by a tautology.
   So a tautological clause is removed before the answer is spoken, and what the person hears keeps the number
   and loses only the false reason. When the clause was the whole answer, the bare computed value is what is
   said instead of a truncated sentence. A sentence that states a real, multi-step reason does not match the
   pattern and is left exactly as it is; the controls in tools/release/lucid-spoken-reason.test.mjs hold both
   halves of that - the planted tautologies must go, and a genuine explanation must survive untouched. */
const NUM_ONES = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
  eighteen: 18, nineteen: 19 };
const NUM_TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
function spokenNum(tok) {
  /* The call path speaks Arabic as often as English, and an Arabic answer writes its figures in
     Arabic-Indic digits. A guard that only reads Latin digits would pass "٩١ يساوي ٩١" untouched. */
  const s = String(tok || '').trim().toLowerCase().replace(/,/g, '')
    .replace(/[\u0660-\u0669]/g, c => String(c.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, c => String(c.charCodeAt(0) - 0x06F0));
  if (/^\d+(\.\d+)?$/.test(s)) return parseFloat(s);
  const parts = s.split(/[\s-]+/).filter(Boolean);
  if (!parts.length) return null;
  let total = 0, cur = 0, seen = false;
  for (const p of parts) {
    if (p in NUM_ONES) { cur += NUM_ONES[p]; seen = true; }
    else if (p in NUM_TENS) { cur += NUM_TENS[p]; seen = true; }
    else if (p === 'hundred') { cur = (cur || 1) * 100; seen = true; }
    else return null;
  }
  return seen ? total + cur : null;
}
/* "N equals N", "N is N", "which equals N" where both sides are the same value, in digits or in words. */
const FIGURE = '(\\d[\\d,]*(?:\\.\\d+)?|[\\u0660-\\u0669]+|[a-z]+(?:-[a-z]+)?)';
const TAUTOLOGY = new RegExp('(?:^|[^\\w])(' + FIGURE.slice(1, -1) + ')\\s+(?:equals|is equal to|is|makes|يساوي|بتساوي|تساوي|يساوى)\\s+(' + FIGURE.slice(1, -1) + ')(?![\\w])', 'gi');
function tautologySpans(sentence) {
  const out = [];
  TAUTOLOGY.lastIndex = 0;
  let m;
  while ((m = TAUTOLOGY.exec(sentence))) {
    const a = spokenNum(m[1]), b = spokenNum(m[2]);
    if (a === null || b === null || a !== b) continue;
    out.push({ start: m.index, end: m.index + m[0].length });
  }
  return out;
}
function tidySpoken(s) {
  return String(s)
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([.,;:!?])/g, '$1')
    .replace(/,\s*,/g, ',')
    .replace(/(?:,\s*)?\b(?:and|but|while|which|because|since)\s*([.!?])/gi, '$1')
    .replace(/^[\s,;]+/, '')
    .trim();
}
/* THE REGISTER, MADE VISIBLE. He asked for Egyptian, casual, the way a person talks to him, and measured on
   the live worker on 1 Jan 2027 the call answer slipped twice: "بدك تتفادى الزحمة" is Levantine, and "الطرق
   السريعة المؤدية للمدخل بتشهد تكدس" is written MSA with an Egyptian verb dropped into it. A prompt is a wish;
   this is the check that says whether the wish was granted, on the same header that already names the compute
   log, so the next drifting answer is a row rather than an opinion. It names what it found and never rewrites:
   the words are the model's to choose, and the fault is only worth seeing. */
const LEVANTINE = ['بدك', 'بدكم', 'بدها', 'بدنا', 'شو ', 'هلق', 'منيح', 'كتير', 'هيك'];
const MSA_WRITTEN = ['المؤدية', 'يتعين', 'بناءً على', 'وبالتالي فإن', 'تجدر الإشارة'];
function registerMarkers(text) {
  const s = String(text || '');
  const hits = [];
  LEVANTINE.forEach(w => { if (s.indexOf(w) >= 0) hits.push(w.trim()); });
  MSA_WRITTEN.forEach(w => { if (s.indexOf(w) >= 0) hits.push(w); });
  return hits.slice(0, 6);
}
function stripTautologies(text, log) {
  const src = String(text || '');
  const values = [];
  (log || []).forEach(l => { const v = String(l).split('=')[1]; if (v && v !== 'REFUSED' && !values.includes(v)) values.push(v); });
  const sentences = src.split(/(?<=[.!?])\s+/).filter(Boolean);
  const kept = [];
  for (const sentence of sentences) {
    const spans = tautologySpans(sentence);
    if (!spans.length) { kept.push(sentence); continue; }
    /* A "because" clause that contains a tautology is not a reason any more: the whole clause goes, and the
       answer keeps the sentence that carries its number. */
    const because = sentence.search(/\b(?:because|since)\b|لأن|لان|بسبب/i);
    if (because >= 0 && spans.some(sp => sp.start > because)) {
      const head = tidySpoken(sentence.slice(0, because));
      kept.push(/[.!?]$/.test(head) ? head : head + '.');
      continue;
    }
    let out = sentence;
    for (const sp of spans.slice().sort((x, y) => y.start - x.start)) {
      const before = out.slice(0, sp.start);
      const after = out.slice(sp.end);
      const cutBefore = before.replace(/(?:\s*,?\s*(?:and|but|while|which|that))?\s*$/i, '');
      const cutAfter = after.replace(/^\s*,?\s*/, '');
      out = cutBefore + (cutBefore && cutAfter && !/^[.!?]/.test(cutAfter) ? ', ' : '') + cutAfter;
    }
    kept.push(tidySpoken(out));
  }
  const stripped = tidySpoken(kept.join(' '));
  /* WHAT IS LEFT MUST STILL ANSWER. A sentence without a figure in it, or one too short to be an answer, is
     not a shorter answer - it is the answer gone. The computed value is what gets said then. */
  const words = stripped.split(/\s+/).filter(Boolean);
  const hasFigure = /\d/.test(stripped) || words.some(w => spokenNum(w) !== null);
  if (!words.length || words.length < 3 || !hasFigure) return values.length ? values.join(', ') : stripped;
  return stripped;
}

/* ---- the arithmetic LUCID does itself --------------------------------------------------------
   Measured 2026-12-25: asked "Today is Tuesday 3 March 2026. What weekday and date is 47 days later?", the
   hop that answered said "Monday, April 20, 2026" - wrong by a day in the date and in the weekday, twice,
   on two builds. A calendar offset is not a language task: it has one right answer and it belongs in code
   that can be tested. These functions are pure - no network, no clock of their own (the caller passes the
   date the question is about) - and every one of them returns null rather than a guess. The cases live in
   tools/release/lucid-calc.test.mjs, which imports this file and drives these functions in the bytes that
   ship. */
const CALC_DAY_MS = 86400000;
function calcParseDate(s) {
  if (typeof s !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s.trim());
  if (!m) return null;
  const y = +m[1], mo = +m[2], d = +m[3];
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const t = Date.UTC(y, mo - 1, d);
  const back = new Date(t);
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) return null;
  return t;
}
function calcFormatDate(t) {
  const d = new Date(t);
  return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0');
}
const calcWeekday = (t) => WEEKDAYS[new Date(t).getUTCDay()];
const calcAddDays = (t, n) => t + n * CALC_DAY_MS;
const calcDaysBetween = (a, b) => Math.round((b - a) / CALC_DAY_MS);
/* Unit conversion for the questions that ask for one. Factors are exact where the definition is exact. */
const CALC_UNITS = {
  km_mi: 0.621371, mi_km: 1.609344,
  l_gal: 0.264172, gal_l: 3.785412,
  kg_lb: 2.204623, lb_kg: 0.45359237,
  c_f: (c) => c * 9 / 5 + 32, f_c: (f) => (f - 32) * 5 / 9,
};
function calcConvert(value, from, to) {
  const k = from + '_' + to;
  if (!(k in CALC_UNITS)) return null;
  const f = CALC_UNITS[k];
  return typeof f === 'function' ? f(value) : value * f;
}
/* The three shapes the chat sees most: "N days after <date>", "weekday of <date>", and a unit conversion.
   Each returns a short, complete sentence with the answer in it, or null when the question is not one of
   these shapes - null means "let the model answer", never a guess. */
function answerDateQuestion(text, today) {
  const t = String(text || '');
  const iso = t.match(/(\d{4})-(\d{2})-(\d{2})/);
  const base = iso ? calcParseDate(iso[0]) : (today ? calcParseDate(today) : null);
  if (base == null) return null;
  const plus = t.match(/(\d+)\s*days?\s*(?:later|after|from now|ahead)/i);
  if (plus) {
    const at = calcAddDays(base, +plus[1]);
    return plus[1] + ' days after ' + calcFormatDate(base) + ' (a ' + calcWeekday(base) + ') is ' + calcWeekday(at) + ' ' + calcFormatDate(at) + '.';
  }
  const minus = t.match(/(\d+)\s*days?\s*(?:earlier|before|ago)/i);
  if (minus) {
    const at = calcAddDays(base, -minus[1]);
    return minus[1] + ' days before ' + calcFormatDate(base) + ' (a ' + calcWeekday(base) + ') was ' + calcWeekday(at) + ' ' + calcFormatDate(at) + '.';
  }
  const wd = t.match(/what (?:weekday|day of the week) is (?:on )?(\d{4}-\d{2}-\d{2})/i);
  if (wd) {
    const d = calcParseDate(wd[1]);
    if (d != null) return calcFormatDate(d) + ' is a ' + calcWeekday(d) + '.';
  }
  return null;
}
/* A QUESTION THAT STATES ITS OWN "today" IS ANSWERED AGAINST THAT DATE, NOT AGAINST THE CLOCK. Asked
   "Today is Tuesday 3 March 2026, what is 47 days later", a calculator that used the real date would
   answer a different question correctly, which is the worst kind of right answer. Three outcomes, kept
   apart on purpose: 'YYYY-MM-DD' when the text states a date this parser can read, null when it states a
   date it cannot read (never fall back to the clock - that is how a wrong date gets a confident answer),
   and undefined when it states none at all. */
const CALC_MONTHS = { january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12 };
function calcStatedDate(text) {
  const s = String(text || '');
  const m1 = /\b(\d{1,2})\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})\b/.exec(s);
  const m2 = /\b([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})\b/.exec(s);
  let y = 0, mo = 0, d = 0;
  if (m1 && CALC_MONTHS[m1[2].toLowerCase()]) { d = +m1[1]; mo = CALC_MONTHS[m1[2].toLowerCase()]; y = +m1[3]; }
  else if (m2 && CALC_MONTHS[m2[1].toLowerCase()]) { mo = CALC_MONTHS[m2[1].toLowerCase()]; d = +m2[2]; y = +m2[3]; }
  if (y) {
    const iso = String(y) + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0');
    return calcParseDate(iso) != null ? iso : null;
  }
  if (/\btoday\b[^.\n]{0,30}?\b(is|it is)\b/i.test(s)) return null;
  return undefined;
}
/* A RATE TIMES A DISTANCE TIMES A PRICE IS NOT A LANGUAGE TASK EITHER. Measured 2026-12-25 on 1.10.165,
   three consecutive asks of "A car uses 7.4 litres per 100 km. Fuel costs 13.2 EGP per litre. What does a
   385 km trip cost, to the nearest pound?" came back 376 EGP, 376 EGP, 38 EGP from the same hop. Two right
   and one wrong is worse than always wrong, because it looks like it works and quietly charges him a tenth
   of the fare. The three numbers are read from the question, the arithmetic is done here, and anything
   missing returns null so the model answers exactly as before. */
function answerRateQuestion(text) {
  const s = String(text || '');
  const cons = /(\d+(?:\.\d+)?)\s*(?:litres?|liters?|l)\b[^.\n]{0,14}?(?:per|\/)\s*100\s*(?:km|kilometres?|kilometers?)/i.exec(s);
  if (!cons) return null;
  /* The "100 km" belongs to the consumption figure, so it is cut out before the distance is read: otherwise
     the trip length comes back as 100 and every answer is wrong in a way that looks plausible. */
  const rest = s.slice(0, cons.index) + ' ' + s.slice(cons.index + cons[0].length);
  const price = /(\d+(?:\.\d+)?)\s*([A-Za-z$€£.]{0,6})?\s*(?:per|\/)\s*(?:litre|liter|l)\b/i.exec(rest);
  if (!price) return null;
  const dist = /(\d+(?:\.\d+)?)\s*(?:km|kilometres?|kilometers?)\b/i.exec(rest);
  if (!dist) return null;
  const per100 = parseFloat(cons[1]), unit = parseFloat(price[1]), km = parseFloat(dist[1]);
  if (!(per100 > 0 && unit > 0 && km > 0)) return null;
  const litres = per100 * km / 100;
  const cost = Math.round(litres * unit);
  const cur = (price[2] || '').trim();
  const L = String(Math.round(litres * 100) / 100);
  return 'A ' + km + ' km trip at ' + per100 + ' litres per 100 km uses ' + L + ' litres, which at ' + unit +
    (cur ? ' ' + cur : '') + ' per litre costs ' + cost + (cur ? ' ' + cur : '') + '.';
}
/* What the chat asks before it asks a model. A question with no date in it is not this shape, and a
   question whose date cannot be read is not answered here either: both fall through to the hops. */
// Coordinate map replies are free and deterministic. The external map opens only
// when the reader clicks; LUCID never sends a chat, address, or GPS location to OSM.
function mapCoordinateAnswer(text) {
  const input = String(text || '').trim();
  if (!input || input.length > 140) return null;
  const normalized = input.replace(/[٠-٩]/g, (n) => String(n.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (n) => String(n.charCodeAt(0) - 0x6f0))
    .replace(/٫/g, '.').replace(/−/g, '-');
  const match = normalized.match(/^(?:map|show(?: this)? on (?:a|the) map|خريطة|خريطه|وريني على الخريطة|وريني على الخريطه)\s*:?\s+(-?\d{1,3}(?:\.\d{1,8})?)\s*[,،]\s*(-?\d{1,3}(?:\.\d{1,8})?)\s*[?؟]?$/i);
  if (!match) return null;
  const lat = Number(match[1]), lon = Number(match[2]);
  // OSM's map view uses Web Mercator, which cannot display polar coordinates.
  if (Math.abs(lat) > 85.05112878 || Math.abs(lon) > 180) return null;
  const href = 'https://www.openstreetmap.org/?mlat=' + lat + '&mlon=' + lon + '#map=15/' + lat + '/' + lon;
  return /[\u0600-\u06FF]/.test(input)
    ? 'دي نقطة عند خط عرض ' + lat + ' وخط طول ' + lon + '. [افتحها على OpenStreetMap](' + href + ').'
    : 'The pin is at latitude ' + lat + ' and longitude ' + lon + '. [Open it in OpenStreetMap](' + href + ').';
}

function answerArithmetic(text) {
  const input = String(text || '').trim();
  if (!input || input.length > 160) return null;
  const prefix = /^(?:(?:calculate|compute|what is)\b|احسب(?:لي)?(?=\s|:))\s*:?\s*/i;
  const explicit = prefix.test(input);
  const expr = input.replace(prefix, '').replace(/\s*[?؟]$/, '').trim()
    .replace(/[٠-٩]/g, (n) => String(n.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (n) => String(n.charCodeAt(0) - 0x6f0))
    .replace(/٫/g, '.').replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
  // A date, a range, percentages, and prose are not bare arithmetic requests.
  if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(expr) || (!explicit && /^\d+[-/]\d+$/.test(expr))) return null;
  if (!/^[0-9.()+*/\- \t]+$/.test(expr) || !/\d\s*[+*/-]|\)\s*[+*/-]/.test(expr)) return null;
  try {
    const value = arithEval(expr);
    if (Number.isInteger(value) && !Number.isSafeInteger(value)) return null;
    const number = Number(value.toPrecision(12));
    return expr + (number === value ? ' = ' : ' ≈ ') + number;
  } catch { return null; }
}

function calcAnswer(text) {
  const s = String(text || '');
  const rate = answerRateQuestion(s);
  if (rate) return rate;
  const arithmetic = answerArithmetic(s);
  if (arithmetic !== null) return arithmetic;
  const stated = calcStatedDate(s);
  if (stated === null) return null;
  if (stated === undefined && !/\d{4}-\d{2}-\d{2}/.test(s)) return null;
  const c = cairoParts();
  return answerDateQuestion(s, stated || (c.year + '-' + c.month + '-' + c.day));
}
/* The numbers the answer states that the compute step did not produce. A figure over 100 that is in
   neither the evaluated results nor the question is the shape of a sum done in the model's head. */
/* The numbers an expression uses that appear in neither the question nor the restatement. A model that
   invents a quantity is doing something different from a model that computes the wrong thing with the
   right numbers, and measured 2026-12-20 both looked identical in the log: 150*1.2*(240/(150*12+190*19))
   shipped "7.985213 loaves" as fact, and 240 and 190 were in neither place. Small constants and the
   ordinary calendar ones are not quantities, so they are not flagged. */
const COMMON = new Set(['7', '12', '24', '60', '100', '365', '1000']);
function inventedLiterals(log, question, given) {
  const have = new Set();
  const pool = (String(question || '') + ' ' + String(given || '')).replace(/,/g, '');
  (pool.match(/\d+(\.\d+)?/g) || []).forEach(n => { have.add(n); have.add(String(parseFloat(n))); });
  const out = new Set();
  log.forEach(l => {
    const e = l.split('=')[0];
    (String(e).match(/\d+(\.\d+)?/g) || []).forEach(n => {
      const v = parseFloat(n);
      if (v < 10) return;
      if (COMMON.has(n) || have.has(n) || have.has(String(v))) return;
      out.add(n);
    });
  });
  return Array.from(out).slice(0, 6);
}
function restatement(text) {
  /* The model restates what it was given before it computes: quantities, rates, dates. It goes in the
     log because a wrong setup with correct arithmetic reads as more trustworthy than either alone, and
     the only defence is being able to see the setup next to the sums. */
  const first = String(text || '').split(/(?<=[.!?])\s/)[0] || '';
  return first.trim().slice(0, 240);
}
function unverifiedFigures(text, log, question, given) {
  const got = new Set();
  log.forEach(l => { const v = l.split('=')[1]; if (v && v !== 'REFUSED') got.add(v); });
  /* A figure the question or the restatement already states is an input, not an unverified result.
     Flagging an input is how a flag teaches everyone to ignore it. */
  const q = (String(question || '') + ' ' + String(given || '')).replace(/,/g, '');
  const seen = new Set();
  (String(text).replace(/,/g, '').match(/\d+(\.\d+)?/g) || []).forEach(n => {
    const v = parseFloat(n);
    if (!(v > 100)) return;
    if (got.has(n) || got.has(String(v))) return;
    if (q.indexOf(n) >= 0) return;
    seen.add(n);
  });
  return Array.from(seen).slice(0, 6);
}
function b64ToBytes(b64) { const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
async function imagePrompt(env, prompt) {
  // faithful translation only (no creative rewrite), then a fixed quality suffix
  const hasAr = /[\u0600-\u06FF]/.test(prompt);
  let subject = prompt;
  if (hasAr && env.AI) {
    const tp0 = Date.now();
    try {
      const r = await timeout(relayRun('@cf/meta/llama-3.3-70b-instruct-fp8-fast', { messages: [
        { role: 'system', content: 'You translate Egyptian Arabic image requests into English. The user wants a PICTURE of something. Output ONLY the English description of what the picture shows (the subject, its action and details), without words like "make", "draw", "image of". Translate literally and keep EVERY noun, animal, object, color and action exactly. Never add or invent anything. Examples: "اعمل صورة عن قطة بتشرب شاي" -> "a cat drinking tea"; "ارسم عربية حمرا" -> "a red car"; "صورة ولد بيلعب كورة" -> "a boy playing football".' },
        { role: 'user', content: prompt }], max_tokens: 80, temperature: 0 }), 15000);
      const t = textOf(r).trim().replace(/^"|"$/g, '').replace(/\n.*/s, '');
      if (t && !/[\u0600-\u06FF]/.test(t)) subject = t;
      /* This call cost neurons and was recorded nowhere: the Arabic image path translated the prompt
         through the 70b and no row said so. It is recorded here now, with whatever the response returned. */
      usage(env, ctx, 'image', '@cf/meta/llama-3.3-70b-instruct-fp8-fast translate', 1, Date.now() - tp0, tokensOf(r));
    } catch (e) { usage(env, ctx, 'image', '@cf/meta/llama-3.3-70b-instruct-fp8-fast translate failed', 0, Date.now() - tp0); }
  }
  return subject + ', highly detailed, sharp focus, beautiful natural lighting, high quality';
}
async function handleImage(env, body, ctx) {
  const prompt = String(body.prompt || '').slice(0, 800);
  if (!prompt) return new Response('no prompt', { status: 400, headers: CORS });
  const en = await imagePrompt(env, prompt);
  const jsonImg = (b64, src) => new Response(JSON.stringify({ image: b64, prompt: en }), { headers: { ...CORS, 'content-type': 'application/json', 'x-lucid-source': src } });
  /* Pollinations first, and deliberately: it is free and keyless, while the Workers AI pool is a
     10,000-neuron daily allowance shared with three other DATUM products. Image was the first thing
     refused every day, and a refusal that costs nothing upstream is the right primary. Workers AI
     stays behind it. A failure here records the status and the first words of the body, because a
     bare "it failed" is what made the last investigation take a night. */
  const tp = Date.now();
  try {
    /* POST with the prompt in the body: a prompt in a URL path is written down by every proxy and log on the way. */
    const r = await timeout(fetch('https://image.pollinations.ai/v1/images/generations', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ prompt: en, size: '768x768', n: 1, response_format: 'b64_json', model: 'flux', nologo: true })
    }), 45000);
    const ct = (r.headers.get('content-type') || '').toLowerCase();
    if (r.ok) {
      if (/json/.test(ct)) {
        const j = await r.json();
        const b64 = (j && j.data && j.data[0] && (j.data[0].b64_json || j.data[0].b64)) || (j && j.image) || '';
        if (b64) { usage(env, ctx, 'image', 'pollinations', 1, Date.now() - tp); return jsonImg(String(b64).replace(/^data:[^,]+,/, ''), 'pollinations'); }
        usage(env, ctx, 'image', 'pollinations empty-json', 0, Date.now() - tp);
      } else {
        const buf = new Uint8Array(await r.arrayBuffer());
        if (buf.byteLength > 2000) {
          let s2 = ''; for (let i = 0; i < buf.length; i += 8192) s2 += String.fromCharCode.apply(null, buf.subarray(i, i + 8192));
          usage(env, ctx, 'image', 'pollinations', 1, Date.now() - tp);
          return jsonImg(btoa(s2), 'pollinations');
        }
        usage(env, ctx, 'image', 'pollinations small ' + ct + ' ' + buf.byteLength, 0, Date.now() - tp);
      }
    } else {
      const snip = (await r.text()).slice(0, 70).replace(/\s+/g, ' ');
      usage(env, ctx, 'image', ('pollinations ' + r.status + ' ' + snip).slice(0, 80), 0, Date.now() - tp);
    }
  } catch (e) {
    usage(env, ctx, 'image', ('pollinations err ' + String((e && e.message) || e)).slice(0, 80), 0, Date.now() - tp);
  }
  if (env.AI) {
    for (const [m, args] of [['@cf/black-forest-labs/flux-1-schnell', { prompt: en, steps: 6 }], ['@cf/bytedance/stable-diffusion-xl-lightning', { prompt: en }]]) {
      const ti = Date.now();
      try {
        const r = await timeout(relayRun(m, args), 40000);
        if (r && r.image) { usage(env, ctx, 'image', m, 1, Date.now() - ti, tokensOf(r)); return jsonImg(r.image, m); }
        if (r instanceof ReadableStream || (r && r.getReader)) {
          const buf = new Uint8Array(await new Response(r).arrayBuffer());
          let s2 = ''; for (let i = 0; i < buf.length; i += 8192) s2 += String.fromCharCode.apply(null, buf.subarray(i, i + 8192));
          usage(env, ctx, 'image', m, 1, Date.now() - ti);
          return jsonImg(btoa(s2), m);
        }
        usage(env, ctx, 'image', m, 0, Date.now() - ti, tokensOf(r));
      } catch (e) { usage(env, ctx, 'image', (m + ' ' + String((e && e.message) || e)).slice(0, 80), 0, Date.now() - ti); }
    }
  }
  return new Response(JSON.stringify({ error: 'busy' }), { status: 502, headers: { ...CORS, 'content-type': 'application/json' } });
}

async function handleVision(env, body, ctx) {
  const data = String(body.image || '').replace(/^data:[^,]+,/, '');
  if (!data || !env.AI) return new Response(JSON.stringify({ error: 'no image' }), { status: 400, headers: { ...CORS, 'content-type': 'application/json' } });
  const bytes = [...b64ToBytes(data)];
  const prompt = body.prompt || 'Describe this image in one short sentence, then transcribe every piece of visible text exactly as written, line by line, keeping numbers and their order. Do not invent anything you cannot see.';
  const errs = [];
  const mime = (String(body.image || '').match(/^data:([^;,]+)[;,]/) || [])[1] || 'image/jpeg';
  if (geminiKey(env)) {
    /* A 503 or a 429 from Gemini is the model being busy for a moment, not the model being unable to
       read images. Treating it as a provider failure moves a request that would have worked onto a
       dead Workers AI model, so a busy upstream gets a short backoff and the same provider again. */
    for (let attempt = 0; attempt < 3; attempt++) {
      const tg = Date.now();
      try {
        const g = await geminiVision(env, data, mime, prompt);
        usage(env, ctx, 'vision', 'gemini ' + g.model, 1, Date.now() - tg);
        return new Response(JSON.stringify({ text: g.text }), { headers: { ...CORS, 'content-type': 'application/json', 'x-lucid-source': 'gemini ' + g.model } });
      } catch (e) {
        const msg = String((e && e.message) || e);
        usage(env, ctx, 'vision', ('gemini' + (attempt ? ' retry' + attempt : '') + ' ' + msg).slice(0, 80), 0, Date.now() - tg);
        errs.push('gemini: ' + msg.slice(0, 140));
        if (!/-(429|500|502|503|504)|overload|unavailable|busy|timeout/i.test(msg) || attempt === 2) break;
        await new Promise(r => setTimeout(r, 400 * (attempt + 1)));
      }
    }
  }
  const dataUrl = 'data:' + mime + ';base64,' + data;
  const msgInput = { messages: [{ role: 'user', content: [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: dataUrl } }] }], max_tokens: 600 };
  const tries = [
    ['@cf/mistralai/mistral-small-3.1-24b-instruct', msgInput],
    ['@cf/meta/llama-3.2-11b-vision-instruct', msgInput],
    ['@cf/meta/llama-4-scout-17b-16e-instruct', msgInput]
  ];
  for (const [m, input] of tries) {
    const tv = Date.now();
    try {
      const r = await timeout(relayRun(m, input), 40000);
      const t = textOf(r).trim() || (r && r.description) || '';
      if (t) { usage(env, ctx, 'vision', m, 1, Date.now() - tv, tokensOf(r)); return new Response(JSON.stringify({ text: t }), { headers: { ...CORS, 'content-type': 'application/json', 'x-lucid-source': m } }); }
      usage(env, ctx, 'vision', m, 0, Date.now() - tv, tokensOf(r));
      errs.push(m + ': empty');
    } catch (e) { usage(env, ctx, 'vision', m, 0, Date.now() - tv); errs.push(m + ': ' + String(e.message || e).slice(0, 140)); }
  }
  return new Response(JSON.stringify({ error: 'vision busy', detail: errs }), { status: 502, headers: { ...CORS, 'content-type': 'application/json' } });
}

async function handleStt(env, body, ctx, via) {
  /* `via` comes from a header the app never sends (x-lucid-stt-via). It exists so the latency harness
     can ask for one recogniser at a time and compare them on the same clip; with the header absent
     the order and the fallbacks below are exactly what shipped. A query string cannot reach it. */
  const b64 = String(body.audio || '').replace(/^data:[^,]+,/, '');
  if (!b64) return new Response(JSON.stringify({ error: 'no audio' }), { status: 400, headers: { ...CORS, 'content-type': 'application/json' } });
  const errs = [];
  const lang = body.lang && /^[a-z]{2,3}$/.test(body.lang) ? body.lang : undefined;
  const mime = String(body.mime || 'audio/webm').slice(0, 40);
  /* Gemini first: it answers in about 1.7 s, transcribes Egyptian Arabic accurately, and does not
     touch the neuron allowance that every other part of Lucid spends. */
  if (via === 'hedge') {
    /* Fire both recognisers and take whichever answers first. The same clip on one provider measured
       0.9 s and 8.6 s, which is queueing, and queueing is what a hedge beats: the tail stops being the
       person's problem. The loser cannot be cancelled from here (the Workers AI run takes no signal and
       geminiStt owns its fetch), so it finishes in the background and its text is dropped - the price is
       double the recogniser quota for that turn. An empty answer never wins the race. */
    const th0 = Date.now();
    const never = () => new Promise(() => {});
    const w = (env && env.AI)
      ? timeout(relayRun('@cf/openai/whisper-large-v3-turbo', lang ? { audio: b64, language: lang } : { audio: b64 }), 30000)
          .then((r) => String((r && r.text) || '').trim()).catch(() => '')
      : Promise.resolve('');
    const g = Promise.resolve(geminiStt(env, b64, mime, lang, errs)).catch(() => '');
    const win = await Promise.race([
      g.then((t) => (t ? { t, who: 'gemini' } : never())),
      w.then((t) => (t ? { t, who: 'whisper' } : never()))
    ]);
    usage(env, ctx, 'stt', 'hedge ' + win.who, 1, Date.now() - th0);
    return new Response(JSON.stringify({ text: win.t, via: 'hedge:' + win.who }), { headers: { ...CORS, 'content-type': 'application/json' } });
  }
  const ts0 = Date.now();
  if (via !== 'whisper') {
    const gt = await geminiStt(env, b64, mime, lang, errs);
    usage(env, ctx, 'stt', 'gemini', gt ? 1 : 0, Date.now() - ts0);
    if (gt) return new Response(JSON.stringify({ text: gt, via: 'gemini' }), { headers: { ...CORS, 'content-type': 'application/json' } });
  }
  if (env.AI && via !== 'gemini') {
    try {
      const tw = Date.now();
      const r = await timeout(relayRun('@cf/openai/whisper-large-v3-turbo', lang ? { audio: b64, language: lang } : { audio: b64 }), 30000);
      const t = (r.text || '').trim();
      if (t) { usage(env, ctx, 'stt', '@cf/openai/whisper-large-v3-turbo', 1, Date.now() - tw, tokensOf(r)); return new Response(JSON.stringify({ text: t, via: 'whisper' }), { headers: { ...CORS, 'content-type': 'application/json' } }); }
      usage(env, ctx, 'stt', '@cf/openai/whisper-large-v3-turbo', 0, Date.now() - tw, tokensOf(r));
      errs.push('whisper: empty');
    } catch (e) { errs.push(String(e.message || e).slice(0, 140)); }
    const tw1 = Date.now();
    try {
      const r = await timeout(relayRun('@cf/openai/whisper', { audio: [...b64ToBytes(b64)] }), 30000);
      const t1 = (r.text || '').trim();
      usage(env, ctx, 'stt', '@cf/openai/whisper', t1 ? 1 : 0, Date.now() - tw1, tokensOf(r));
      return new Response(JSON.stringify({ text: t1, via: 'whisper-1' }), { headers: { ...CORS, 'content-type': 'application/json' } });
    } catch (e) { usage(env, ctx, 'stt', '@cf/openai/whisper failed', 0, Date.now() - tw1); errs.push(String(e.message || e).slice(0, 140)); }
  }
  return new Response(JSON.stringify({ error: 'stt busy', detail: errs }), { status: 502, headers: { ...CORS, 'content-type': 'application/json' } });
}
/* Every synthesis records which provider actually served it, so /api/health can report the
   voice chain in one call instead of anyone diffing response headers between deploys. */
const ttsSeen = { last: {}, at: null };
async function handleTts(url, env, ctx) {
  const text = (url.searchParams.get('text') || '').slice(0, 400);
  if (!text) return new Response('no text', { status: 400, headers: CORS });
  const isAr = /[\u0600-\u06FF]/.test(text);
  const lang = (url.searchParams.get('lang') || (isAr ? 'ar' : 'en')).slice(0, 5);
  const audioHdr = (ct, src) => ({ ...CORS, 'content-type': ct, 'x-lucid-tts': src, 'x-lucid-tts-ai': String(!!(env && env.AI)), 'cache-control': 'no-store' });
  /* The modern voice first. Gemini's neural voices speak Egyptian Arabic properly, which neither
     Workers AI (aura covers English and Spanish only) nor translate_tts (which reads MSA even when
     the words are Egyptian, and caps at 200 characters) can do. */
  const tt0 = Date.now();
  /* ?voice= is for the audition sheet only; it never changes what the app asks for. */
  const asked = String(url.searchParams.get('voice') || '').trim();
  /* ?stream=1 is the new path and the default is untouched, so a player that cannot consume a stream
     yet keeps the answer it has always had. */
  if (url.searchParams.get('stream') === '1') {
    const gs = await geminiTtsStream(env, text, lang, asked);
    if (gs) {
      usage(env, ctx, 'tts', 'gemini stream', 1, Date.now() - tt0);
      return new Response(gs.stream, { headers: { ...audioHdr(gs.ct, gs.src), 'x-accel-buffering': 'no' } });
    }
  }
  const g = await geminiTts(env, text, lang, asked);
  usage(env, ctx, 'tts', 'gemini ' + (g ? g.src : ''), g ? 1 : 0, Date.now() - tt0);
  if (g) { ttsSeen.last[lang] = g.src; ttsSeen.at = new Date().toISOString(); return new Response(g.bytes, { headers: audioHdr(g.ct, g.src) }); }
  /* Workers AI first: the text stays inside the account. aura covers English and Spanish only;
     melotts is deprecated and does not cover Arabic, so those replies still fall through to the third party below. */
  const AI_TTS = [];
  if (!isAr && lang.startsWith('en')) AI_TTS.push(['@cf/deepgram/aura-2-en', 'luna'], ['@cf/deepgram/aura-1', 'luna']);
  if (!isAr && lang.startsWith('es')) AI_TTS.push(['@cf/deepgram/aura-2-es', 'celeste']);
  if (env && env.AI && AI_TTS.length) {
    for (const [m, speaker] of AI_TTS) {
      const ta0 = Date.now();
      try {
        const r = await timeout(relayRaw(m, { text, speaker }), 20000);
        const ct = (r && r.headers && r.headers.get('content-type')) || '';
        if (r && r.body && /audio|octet/.test(ct)) { const buf = await r.arrayBuffer(); if (buf.byteLength > 1000) { usage(env, ctx, 'tts', m, 1, Date.now() - ta0); ttsSeen.last[lang] = m; ttsSeen.at = new Date().toISOString(); return new Response(buf, { headers: audioHdr(ct.includes('audio') ? ct : 'audio/mpeg', m) }); } }
        usage(env, ctx, 'tts', m, 0, Date.now() - ta0);
      } catch (e) { usage(env, ctx, 'tts', m, 0, Date.now() - ta0); }
    }
  }
  const t0g = Date.now();
  try {
    const r = await timeout(fetch('https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=' + encodeURIComponent(lang) + '&q=' + encodeURIComponent(text.slice(0, 200)), { headers: { 'user-agent': 'Mozilla/5.0 (Linux; Android 13) Chrome/130 Mobile Safari/537.36' } }), 15000);
    const ct = r.headers.get('content-type') || '';
    if (r.ok && /audio/.test(ct)) { const buf = await r.arrayBuffer(); if (buf.byteLength > 500) { usage(env, ctx, 'tts', 'google', 1, Date.now() - t0g); ttsSeen.last[lang] = 'google'; ttsSeen.at = new Date().toISOString(); return new Response(buf, { headers: audioHdr('audio/mpeg', 'google') }); } }
  } catch (e) {}
  return new Response('tts busy', { status: 502, headers: CORS });
}

/* GET /api/health          the voice chain and what each language last used
   GET /api/health?tts=1    actually synth a word per language and report who answered and how fast */
async function handleHealth(url, env, req) {
  try { return await healthBody(url, env, req); }
  catch (e) {
    /* A degraded health check still answers JSON: an HTML page here reads as "the app is alive". */
    return new Response(JSON.stringify({ ok: false, error: String((e && e.message) || e).slice(0, 160) }), { status: 500, headers: { ...CORS, 'content-type': 'application/json', 'cache-control': 'no-store' } });
  }
}
async function healthBody(url, env, req) {
  const ai = !!(env && env.AI);
  const chain = {
    en: ai ? ['@cf/deepgram/aura-2-en', '@cf/deepgram/aura-1', 'google'] : ['google'],
    es: ai ? ['@cf/deepgram/aura-2-es', 'google'] : ['google'],
    ar: ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts', 'gemini-3.1-flash-tts-preview', 'google']
  };
  /* the build is read from the payload the site is actually serving, so this field cannot drift
     from the deployment the way a hand-bumped constant does */
  let build = 'unknown';
  try {
    const r = await env.ASSETS.fetch(new URL('/sw.js', url));
    const t = await r.text();
    const m = /const C\s*=\s*"([^"]+)"/.exec(t);
    if (m) build = m[1];
  } catch (e) {}
  /* Which hop carried the last chat answer, so "who is serving this" is answerable from the endpoint
     alone. Provider, model and ms - no key material. */
  let chatLast = null;
  try { if (env && env.LUCID_KV) chatLast = JSON.parse((await env.LUCID_KV.get('chat:lasthop')) || 'null'); } catch (e) {}
  /* Why the last hop that failed failed, in the provider's own words. A 429 that says the day's quota is
     spent and a 429 that says the model is not enabled look identical by status and need different fixes. */
  try { if (env && env.LUCID_KV) out.chatLastError = JSON.parse((await env.LUCID_KV.get('chat:lastwhy')) || 'null'); } catch (e) {}
  /* Today's chat failures, split by where they came from. A provider refusing is the world; a throw in
     our own client is us, and the two are not the same event. Reading them apart is what turns a night
     like 2026-12-20 into one look instead of three versions. */
  const errDay = new Date().toISOString().slice(0, 10);
  let chatErrors = { provider: 0, ours: 0 };
  try {
    if (env && env.LUCID_KV) {
      chatErrors = {
        provider: parseInt((await env.LUCID_KV.get('err:provider:' + errDay)) || '0', 10) || 0,
        ours: parseInt((await env.LUCID_KV.get('err:ours:' + errDay)) || '0', 10) || 0
      };
    }
  } catch (e) {}
  const out = { ok: true, build, at: new Date().toISOString(), ai, chain, last: ttsSeen.last, lastAt: ttsSeen.at, chatLast, chatErrors, probe: null };
  /* WHICH PROVIDER KEYS ARE PRESENT, AS BOOLEANS, WITH NO GATE AT ALL. The first shape gated this behind
     x-aethon-internal equal to TELEGRAM_WEBHOOK_SECRET, and that was wrong twice over: the secret is not
     guaranteed present on every environment, and no lane could read it to satisfy the gate, so the field was
     a blind spot that cost a run every time somebody asked "is the key set". Which providers are configured is
     not a secret worth a permanent blind spot - this endpoint already says which model answered the last
     question. Presence only: never a value, never a prefix, never a length. */
  out.providers = {
    groq: !!(env && env.GROQ_API_KEY),
    /* THE NAMES ARE THE ONES THE CHAIN READS, NOT THE ONES THAT SOUND RIGHT. The first version checked
       GOOGLE_API_KEY || GEMINI_API_KEY_1 and answered false on a deployment where gemini1 answered every
       question in the same minute - a presence check that says absent while the provider is plainly working.
       The chat chain builds its keys from GEMINI_API_KEY and GEMINI_API_KEY_2 (line 713), and the image route
       accepts GEMINI_KEY as well, so those are what is checked. */
    gemini: !!(env && (env.GEMINI_API_KEY || env.GEMINI_API_KEY_2 || env.GEMINI_KEY || env.GOOGLE_API_KEY)),
    pollinations: !!(env && env.POLLINATIONS_API_KEY),
    workersai: !!(env && env.AI)
  };

  /* GET /api/health reads back the last 24 hours of provider outcomes, so "how many calls, what
     succeeded" is one request instead of a night of probing. */
  if (env && env.LUCID_DB) {
    try {
      await usageEnsure(env);
      const r = await env.LUCID_DB.prepare('SELECT route, model, ok, COUNT(*) AS n, AVG(ms) AS ms FROM usage WHERE ts >= ?1 GROUP BY route, model, ok ORDER BY n DESC LIMIT 40')
        .bind(Date.now() - 86400000).all();
      const rows = r.results || [];
      const tot = rows.reduce((a, x) => a + Number(x.n), 0);
      const bad = rows.filter(x => !x.ok).reduce((a, x) => a + Number(x.n), 0);
      out.usage24h = { calls: tot, errors: bad, rows: rows.map(x => ({ route: x.route, model: x.model, ok: !!x.ok, n: Number(x.n), avgMs: Math.round(Number(x.ms) || 0) })) };
    } catch (e) { out.usage24h = { error: String((e && e.message) || e).slice(0, 120) }; }
  }
  if (url.searchParams.get('tts') === '1') {
    out.probe = {};
    const words = { en: 'hello', es: 'hola', ar: 'مرحبا' };
    for (const lang of Object.keys(words)) {
      const t0 = Date.now();
      try {
        const r = await handleTts(new URL('https://x/api/tts?lang=' + lang + '&text=' + encodeURIComponent(words[lang])), env);
        const buf = await r.arrayBuffer();
        out.probe[lang] = { status: r.status, provider: r.headers.get('x-lucid-tts'), bytes: buf.byteLength, ms: Date.now() - t0 };
      } catch (e) { out.probe[lang] = { status: 0, provider: null, error: String((e && e.message) || e).slice(0, 120), ms: Date.now() - t0 }; }
    }
  }
  return new Response(JSON.stringify(out), { headers: { ...CORS, 'content-type': 'application/json', 'cache-control': 'no-store' } });
}

/* ---------------- search ----------------
   Every source here is keyword-shaped, and the caller sends a sentence: an Arabic question carries
   words like النهاردة and آخر that are not its subject, so a keyword index answers nothing, and one
   that answers with a 200 and no items is a failure, not a success. So: reduce the sentence to its
   content words, ask each source with those, and count only parsed items as an answer. */
const AR_STOP = new Set(('النهاردة اليوم دلوقتي الآن الان آخر اخر إيه ايه إزاى ازاي إزاي في من على عن ليه ليش كام امتى إمتى مين ماذا هل ما هو هي أفضل افضل أحسن احسن عايز عاوز محتاج ممكن لوسمحت لو سمحت أنا انا إنت انت كيف لماذا متى أين اين هذا هذه ذلك التي الذي اللي يا مع بدون عند قد كان كانت يكون تكون بس كمان برضه بردو كده كدا فين وين فينك دة ده دي دول بقى خلاص كمان كمان عشان علشان لاني لأني ازاى أزاى فيه فيها منه منها عني عنى ليا لي').split(/\s+/));
const EN_STOP = new Set(('the a an of for to in on at is are was were what which how when where who why do does did i you we they it my your latest today current newest about please tell me give show').split(/\s+/));
function keyTerms(q) {
  const words = String(q).replace(/[؟?.,!،;:"'()\[\]]/g, ' ').split(/\s+/).filter(Boolean);
  const kept = words.filter(w => !AR_STOP.has(w) && !EN_STOP.has(w.toLowerCase()) && w.length > 1);
  return (kept.length ? kept : words).join(' ');
}
const unent = (x) => String(x).replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, '')
  .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
const UA_MOB = { 'user-agent': 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36' };

async function srcDuck(q, ar) {
  const r = await timeout(fetch('https://html.duckduckgo.com/html/?q=' + encodeURIComponent(q) + (ar ? '&kl=eg-ar' : ''), { headers: UA_MOB }), 12000);
  const html = await r.text();
  if (!r.ok || !/result__a/.test(html)) return [];          /* a challenge page is a failure, not an empty answer */
  const out = [];
  const re = /<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?(?:class="result__snippet"[^>]*>([\s\S]*?)<\/a>)?/g;
  let m;
  while ((m = re.exec(html)) && out.length < 5) {
    let u = m[1].replace(/&amp;/g, '&');
    const dd = u.match(/[?&]uddg=([^&]+)/); if (dd) u = decodeURIComponent(dd[1]);
    if (!/^https?:/.test(u)) continue;
    out.push({ title: unent(m[2]), url: u, snippet: unent(m[3] || ''), src: 'ddg' });
  }
  return out;
}
async function srcNews(q, ar) {
  const r = await timeout(fetch('https://news.google.com/rss/search?q=' + encodeURIComponent(q) + (ar ? '&hl=ar&gl=EG&ceid=EG:ar' : '&hl=en-US&gl=US&ceid=US:en'), { headers: UA_MOB }), 10000);
  const xml = await r.text();
  const out = []; const re = /<item>([\s\S]*?)<\/item>/g; let m;
  const tag = (x, t) => { const k = x.match(new RegExp('<' + t + '>([\\s\\S]*?)</' + t + '>')); return k ? unent(k[1]) : ''; };
  while ((m = re.exec(xml)) && out.length < 5) {
    const u = tag(m[1], 'link'); if (u) out.push({ title: tag(m[1], 'title'), url: u, snippet: tag(m[1], 'source'), src: 'news' });
  }
  return out;
}
async function srcWiki(q, ar) {
  const lang = ar ? 'ar' : 'en';
  const r = await timeout(fetch('https://' + lang + '.wikipedia.org/w/api.php?action=query&list=search&format=json&srlimit=5&srsearch=' + encodeURIComponent(q), { headers: { 'user-agent': 'LucidBot/1.0 (lucid-aethon.pages.dev)' } }), 10000);
  const j = await r.json().catch(() => ({}));
  return ((j.query && j.query.search) || []).map(x => ({ title: x.title, url: 'https://' + lang + '.wikipedia.org/wiki/' + encodeURIComponent(String(x.title).replace(/ /g, '_')), snippet: unent(x.snippet || ''), src: 'wiki' }));
}
async function srcBing(q, ar) {
  const r = await timeout(fetch('https://www.bing.com/news/search?format=rss&mkt=' + (ar ? 'ar-EG' : 'en-US') + '&q=' + encodeURIComponent(q), { headers: UA_MOB }), 12000);
  const xml = await r.text();
  const out = []; const re = /<item>([\s\S]*?)<\/item>/g; let m;
  const tag = (x, t) => { const k = x.match(new RegExp('<' + t + '>([\\s\\S]*?)</' + t + '>')); return k ? unent(k[1]) : ''; };
  while ((m = re.exec(xml)) && out.length < 5) {
    const u = tag(m[1], 'link'); if (u) out.push({ title: tag(m[1], 'title'), url: u, snippet: tag(m[1], 'description'), src: 'bing' });
  }
  return out;
}

async function handleSearch(url) {
  const q = (url.searchParams.get('q') || '').slice(0, 200);
  if (!q) return new Response(JSON.stringify({ results: [] }), { headers: { ...CORS, 'content-type': 'application/json' } });
  const ar = /[\u0600-\u06FF]/.test(q);
  const terms = keyTerms(q);
  const out = [];
  const seen = new Set();
  /* Matching a word is not answering a question. A result whose title and snippet share no token
     with what was asked is noise, however highly the index ranked it: a singer's page for a question
     about the pyramids. Tokens of three letters or more, compared after stripping the Arabic article. */
  const stem = (w) => String(w).replace(/^(ال|وال|بال|كال|فال)/, '').toLowerCase();
  const want = new Set(terms.split(/\s+/).map(stem).filter(w => w.length >= 3));
  const relevant = (x) => {
    if (!want.size) return true;
    const hay = new Set((String(x.title || '') + ' ' + String(x.snippet || '')).split(/[^\p{L}\p{N}]+/u).map(stem).filter(Boolean));
    for (const w of want) if (hay.has(w)) return true;
    return false;
  };
  /* A sign-in page is never an answer. Both engines answer a blocked or odd query with their own
     account wall, and one of those reached the chat as a card titled "Sign in to Microsoft 365":
     the search had run for a real news question, and the login page was offered as the answer. Any
     result whose address or title is a login prompt is dropped before it can become a card. */
  const LOGIN_URL = /(accounts\.google\.com|login\.microsoftonline\.com|login\.live\.com|myaccount\.microsoft\.com|appleid\.apple\.com|login\.yahoo\.com)|(\/|\b)(login|signin|sign-in|sign_in|auth|oauth|sso)(\/|\b|$)/i;
  const LOGIN_TITLE = /(sign in|sign-in|sign into|log in|log-in|تسجيل الدخول|دخول الحساب)/i;
  const isLoginPage = (x) => LOGIN_URL.test(String(x.url || '')) || LOGIN_TITLE.test(String(x.title || ''));
  const take = (items) => { for (const x of items) { if (!x.url || seen.has(x.url) || isLoginPage(x) || !relevant(x)) continue; seen.add(x.url); out.push(x); } };
  for (const src of [srcDuck, srcNews, srcWiki, srcBing]) {
    if (out.length >= 6) break;
    try { take(await src(terms, ar)); } catch (e) {}
    /* One source that answers badly should not stop the next one: keep asking until six items. */
  }
  return new Response(JSON.stringify({ results: out.slice(0, 6), terms, lang: ar ? 'ar' : 'en' }), { headers: { ...CORS, 'content-type': 'application/json' } });
}


/* A release list used to be read here: a single page of a hundred releases, newest lucid-* tag by
   prefix. Nothing called it - every download resolves through datum-dl in handleDl - so it was dead
   code that would have been wrong the moment it was wired up: the repo takes hundreds of releases a
   day from other products, and a hundred of them can land between two LUCID cuts. Removed rather than
   paged, because paging a function nobody calls is a maintenance bill with no reader.
   tests/lucid-worker-releases.mjs keeps it that way: a single-page release read may not come back
   without a loop and a named bound. */

/* One release table only: downloads are resolved by datum-dl, never here. */
/* Every id the page can ask for has to be here. 'mac-intel' and 'linux-deb' were in the page's
   own list and in datum-dl, but not in this one, so both answered 404 'unknown platform': an Intel
   Mac user who was correctly routed to the Intel dmg got nothing at all. */
/* 'android' was absent until 9 December, and the rule it was waiting on is the one written here: a link
   that serves the newest build because every later one failed its gate is worse than a link that serves
   nothing. That rule is met - lucid-control-gate.yml run 48336633878 passed both legs, the control build
   1.9.97 (sha b78fd774...) and the build under test 1.9.98 (sha dec0815a...) - and /latest/lucid/android
   resolves to 1.9.97, the build that passed there. It goes back in now. 1.9.98 is the first build that
   also has to clear the panel gate before it is published at all, so this route can only ever serve a
   build that got through a gate. */
const DL_OS = new Set(['linux', 'linux-deb', 'windows', 'mac', 'mac-intel', 'android']);
/* The web build as a zip, for anyone who wants to run LUCID from their own folder. The shared download
   worker resolves /latest/lucid/web from releases tagged lucid-web-v<build>, and no LUCID web release
   had ever been published, so the route answered 404 while a good zip sat inside a payload release.
   Pinning the route to a payload path hid that and would rot on the next payload. The web deploy now
   publishes lucid-web-v<build> (release 473584183, asset lucid-v806-web.zip), so the route resolves the
   build itself and the pin is gone. */
const DL_WEB = 'https://datum-dl.pages.dev/latest/lucid/web';

async function handleDl(id, search) {
  if (id === 'web') return new Response(null, { status: 302, headers: { location: DL_WEB, 'cache-control': 'no-store' } });
  if (!DL_OS.has(id)) return new Response('unknown platform', { status: 404, headers: { 'cache-control': 'no-store' } });
  /* The download worker caches the release list for 600s and only ?refresh=1 bypasses it. Dropping the
     query here made that documented switch unreachable from the site: minutes after a release, /dl/mac
     still answered with the previous tag and nothing the caller did could change it. */
  return new Response(null, { status: 302, headers: { location: 'https://datum-dl.pages.dev/latest/lucid/' + id + (search || ''), 'cache-control': 'no-store' } });
}

/* Build-side files must never be served. A missing asset falls through to the app shell, so an old
   deployment's guard script can keep answering 200 from an edge cache entry long after it left the
   deployment. Answering these paths here, with no-store, makes the response a 404 and replaces that
   stale entry instead of letting it look like a served secret.

   Every entry carries the reason it is here, and tools/release/asset-refs.mjs fails the build when
   one does not. A deny list is where an inconvenient path would go to be quietly 404ed; an entry
   nobody can explain is treated as a defect in the list, not a fact about the site. */
const NEVER_SERVED = new Map([
  ['/bidi-guard.mjs', 'build-side guard script; never a site file'],
  ['/renameguard.mjs', 'build-side guard script; never a site file'],
  ['/deployguard.mjs', 'build-side guard script, kept in tools/release; never a site file'],
  ['/i18nguard.mjs', 'build-side guard script; never a site file'],
  ['/deploy-manifest.txt', 'written by the deploy step, not shipped to a browser'],
  ['/.i18n-pin.json', 'pin file read by the i18n gate, not shipped'],
  ['/.rtl-bidi-floors.json', 'floors read by the RTL gate, not shipped'],
  ['/package.json', 'the repo manifest; a site has no reason to serve one'],
  ['/.cf-pages-token', 'a credential file; serving it would hand out a deploy token'],
  ['/DEPLOYGUARD.md', 'build documentation, not a site page'],
  ['/gen-app-trees.mjs', 'generator script that builds the app trees, not a site file'],
  ['/AUDIT-cache-and-storage.md', 'audit notes, not a site page'],
]);

/* ---------- Translate: a bulk cell route with its own accounting and its own key ----------
   One person's conversation and a fill of a few hundred requests are different workloads, and one
   must never starve the other. So this route:
     - counts its own requests in its own table (trday), capped at TRANSLATE_REQUESTS_PER_DAY;
     - reads and writes its own per-cell cache (trcache), so a retry asks only the cells that failed
       and a repeated fill spends nothing;
     - uses GEMINI_API_KEY_2 only. It never falls back to the chat key. A fill that quietly borrows
       the chat key is the starvation this route exists to prevent, arriving through the back door,
       so when the cap is reached or the second key is dry this route stops and says which.
   Results come back one per cell, in the order asked. One bad cell never fails the batch, and a
   cell with no usable answer never comes back as English wearing a success flag. */
const TRANSLATE_REQUESTS_PER_DAY = 250;   /* the backlog is 13,163 gap cells plus 89 lists: about 221 requests of 100.
                                             This bounds how much traffic the lane throws at the route. It is NOT the
                                             quota guard: one request can be ten model calls, so a request cap alone
                                             cannot keep a fill inside an allowance. The guard is AI_CALLS_PER_DAY. */
const TRANSLATE_CELLS_PER_REQUEST = 100;  /* measured 11 December: 100 cells in one request parses clean */
const TRANSLATE_MAX_CELLS = 1000;
const TRANSLATE_DEADLINE = 25000;
const TRANSLATE_MODEL = 'gemini-3.5-flash-lite';
const TR_PLACEHOLDER = /\{\{[^}]*\}\}|\{[A-Za-z0-9_.:-]+\}|%\{\w+\}|%[sd]|<\/?[a-z][a-z0-9]*[^>]*>/g;
const TR_BRAND = /\b(LUCID|DATUM|ORION|PRISM|FORGE|EON|SENTRIX|ALMAHDY|Code Canvas)\b/g;
const trTally = (s, re) => { const m = String(s == null ? '' : s).match(re) || []; return m.map(x => x.trim()).sort().join('|'); };

/* ---------- One allowance, two routes ----------
   GEMINI_API_KEY_2 is shared: this route translates with it, and the paper reader's vision route
   will read with it. The free allowance is per project, so a route that counts only its own traffic
   believes it owns the whole allowance, and the two of them together is how a fill dies at cell 3,000
   with nobody able to say why. Both routes draw from this one table, and the caps are set to sum
   under the allowance rather than each sizing itself: translate 450 model calls a day, vision 40,
   about 490 under the free tier's ~500. If one route needs more, raise it and lower the other; do
   not raise the total.
   A route that spends the second key calls aiBudgetTake(env, day, '<its route name>') once per model
   call and stops when ok is false. A route name with no cap is refused rather than allowed. */
const AI_CALLS_PER_DAY = { translate: 450, vision: 40 };
/* The route caps above are one row per day for the whole route, so without this a single caller could
   spend the day's allowance for everybody and the fill and the paper reader would both get a cap error
   for the rest of the day: a denial of service with a tidy message. These are per caller, keyed on the
   same hashed cf-connecting-ip the chat limit uses, and they sit inside the route cap rather than
   replacing it. */
const AI_CALLER_PER_DAY = { translate: 60, vision: 20 };
const AI_ALLOWANCE_PER_DAY = 500;   /* the free tier's own number, so the caps can be checked against it */
let budgetReady = false;
async function aiBudgetEnsure(env) {
  if (budgetReady) return;
  await env.LUCID_DB.prepare('CREATE TABLE IF NOT EXISTS aibudget (d TEXT NOT NULL, route TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (d, route))').run();
  await env.LUCID_DB.prepare('CREATE TABLE IF NOT EXISTS ipday (d TEXT NOT NULL, route TEXT NOT NULL, ip TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (d, route, ip))').run();
  budgetReady = true;
}
/* Who is calling, when there is no cf-connecting-ip to say so. A Worker calling this Worker carries no
   cf-connecting-ip, so hashing the header's absence would put every one of that caller's requests in
   one bucket shared with every other Worker caller - and a per-caller cap that silently collapses into
   a per-yard cap is the thing it was built to prevent. Cloudflare still tells us the network and the
   colo the request came through, so a caller without an IP is bucketed by ASN and colo and the code
   says so in the key itself, where it can be seen in the table. */
/* How long until the counters roll over, in seconds, so a caller can queue instead of guessing. The day
   rolls at Cairo midnight, which is when every counter in this worker resets. */
function secondsToCairoMidnight() {
  const c = cairoParts();
  const mins = (24 * 60) - (parseInt(c.hour, 10) * 60 + parseInt(c.minute, 10));
  return Math.max(60, mins * 60);
}
async function aiCallerKey(req) {
  const ip = req.headers.get('cf-connecting-ip');
  if (ip) return 'ip:' + await limitKey(req);
  const cf = (req && req.cf) || {};
  const asn = cf.asn != null ? String(cf.asn) : 'noasn';
  const colo = cf.colo || 'nocolo';
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('lucid-caller|' + asn + '|' + colo));
  return 'asncolo:' + asn + ':' + colo + ':' + Array.from(new Uint8Array(d)).slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('');
}
async function aiCallerTake(env, day, route, ip) {
  const cap = AI_CALLER_PER_DAY[route];
  if (!cap) return { ok: false, used: null, cap: 0, error: 'unknown_route' };
  const row = await env.LUCID_DB.prepare('INSERT INTO ipday (d, route, ip, n) VALUES (?1, ?2, ?3, 1) ON CONFLICT(d, route, ip) DO UPDATE SET n = n + 1 RETURNING n').bind(day, route, ip).first();
  const n = row && typeof row.n === 'number' ? row.n : null;
  if (n == null) return { ok: false, used: null, cap, error: 'unavailable' };
  return { ok: n <= cap, used: n, cap, error: null };
}
async function aiBudgetTake(env, day, route) {
  const cap = AI_CALLS_PER_DAY[route];
  if (!cap) return { ok: false, used: null, cap: 0, error: 'unknown_route' };
  const row = await env.LUCID_DB.prepare('INSERT INTO aibudget (d, route, n) VALUES (?1, ?2, 1) ON CONFLICT(d, route) DO UPDATE SET n = n + 1 RETURNING n').bind(day, route).first();
  const n = row && typeof row.n === 'number' ? row.n : null;
  if (n == null) return { ok: false, used: null, cap, error: 'unavailable' };
  return { ok: n <= cap, used: n, cap, error: null };
}
let trReady = false;
async function trEnsure(env) {
  if (trReady) return;
  await env.LUCID_DB.prepare('CREATE TABLE IF NOT EXISTS trday (d TEXT PRIMARY KEY, n INTEGER NOT NULL)').run();
  await env.LUCID_DB.prepare('CREATE TABLE IF NOT EXISTS trcache (h TEXT PRIMARY KEY, locale TEXT NOT NULL, src TEXT NOT NULL, t TEXT NOT NULL, model TEXT NOT NULL, ts INTEGER NOT NULL)').run();
  await env.LUCID_DB.prepare('CREATE TABLE IF NOT EXISTS trlog (ts INTEGER NOT NULL, locale TEXT NOT NULL, cells INTEGER NOT NULL, ok INTEGER NOT NULL, failed INTEGER NOT NULL, skipped INTEGER NOT NULL, model TEXT NOT NULL, ms INTEGER NOT NULL)').run();
  await aiBudgetEnsure(env);
  trReady = true;
}
/* The cap is one row per day, incremented and read in one statement: a fill cannot spend two
   requests out of one read, the way a read-then-write would let it. */
async function trTake(env, day) {
  const row = await env.LUCID_DB.prepare('INSERT INTO trday (d, n) VALUES (?1, 1) ON CONFLICT(d) DO UPDATE SET n = n + 1 RETURNING n').bind(day).first();
  return row && typeof row.n === 'number' ? row.n : null;
}
async function trHash(locale, src) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('lucid-tr|' + TRANSLATE_MODEL + '|v1|' + locale + '|' + src));
  return Array.from(new Uint8Array(d)).slice(0, 16).map(b => b.toString(16).padStart(2, '0')).join('');
}
function trBody(items, locale) {
  const lines = items.map((it, i) => (i + 1) + '. ' + it.s).join('\n');
  const sys = 'You translate interface strings. Translate each numbered line from English into the locale "' + locale
    + '". Reply with JSON only, no prose: {"t":[{"i":<line number>,"t":"<translation>"}]}. Keep every placeholder, '
    + '{token}, %s, HTML tag and brand name exactly as it appears. One entry per line, same order, no numbering or notes in the text.';
  return {
    systemInstruction: { parts: [{ text: sys }] },
    contents: [{ role: 'user', parts: [{ text: lines }] }],
    generationConfig: { temperature: 0.1, maxOutputTokens: Math.min(8192, items.length * 160 + 200), responseMimeType: 'application/json' }
  };
}
function trParse(txt) {
  const raw = String(txt || '');
  /* A model that answers with a top-level array - [{"i":1,"t":"..."}] - is a valid answer, and the
     first version of this only looked for the first '{', which on an array is the first element and
     produced "unparseable" for a batch the model had actually answered. Whichever opener comes first
     decides where the value starts; the matching closer ends it. */
  const ob = raw.indexOf('{'), oa = raw.indexOf('[');
  const at = ob < 0 ? oa : (oa < 0 ? ob : Math.min(ob, oa));
  const end = Math.max(raw.lastIndexOf('}'), raw.lastIndexOf(']'));
  if (at < 0 || end <= at) return null;
  let obj;
  try { obj = JSON.parse(raw.slice(at, end + 1)); } catch (e) { return null; }
  const arr = obj && (Array.isArray(obj.t) ? obj.t : (Array.isArray(obj) ? obj : null));
  if (!arr) return null;
  const map = new Map();
  for (const e of arr) {
    const i = Number(e && e.i);
    if (!Number.isFinite(i) || map.has(i)) continue;
    map.set(i, e && e.t == null ? '' : String(e.t));
  }
  return map;
}
async function handleTranslate(req, env) {
  const out = (o, code) => new Response(JSON.stringify(o), { status: code || 200, headers: { ...CORS, 'content-type': 'application/json', 'cache-control': 'no-store' } });
  if (req.method === 'OPTIONS') return new Response(null, { headers: { ...CORS, 'access-control-allow-headers': 'content-type' } });
  if (req.method !== 'POST') return out({ error: 'method' }, 405);
  if (!env || !env.LUCID_DB) return out({ error: 'unavailable' }, 503);
  const key = (env && env.GEMINI_API_KEY_2) || '';
  if (!key) return out({ error: 'no_translate_key', detail: 'GEMINI_API_KEY_2 is not set; this route does not use the chat key' }, 503);
  let body = {};
  try { body = await req.json(); } catch (e) { return out({ error: 'bad_json' }, 400); }
  const locale = String((body && body.locale) || '').trim();
  const asked = Array.isArray(body && body.cells) ? body.cells : null;
  if (!locale || !asked || !asked.length) return out({ error: 'bad_request', detail: 'locale and a non-empty cells[] are required' }, 400);
  if (asked.length > TRANSLATE_MAX_CELLS) return out({ error: 'too_many_cells', max: TRANSLATE_MAX_CELLS }, 413);
  const cells = asked.map((c, i) => ({ k: String((c && c.k) != null ? c.k : i), s: String((c && c.s) != null ? c.s : '') }));
  const t0 = Date.now();
  const c = cairoParts(), day = c.year + '-' + c.month + '-' + c.day;
  let used;
  try { await trEnsure(env); used = await trTake(env, day); } catch (e) { return out({ error: 'unavailable' }, 503); }
  if (used == null) return out({ error: 'unavailable' }, 503);
  if (used > TRANSLATE_REQUESTS_PER_DAY) {
    return out({ error: 'translate_cap', scope: 'route', limit: TRANSLATE_REQUESTS_PER_DAY, used: used - 1, resets: 'midnight Cairo', key: 'second', advice: 'the whole route has spent its day; no caller can translate again until midnight Cairo, and retrying today will not help', retry_after_seconds: secondsToCairoMidnight() }, 429);
  }
  const caller = await aiCallerKey(req);
  const ipr = await aiCallerTake(env, day, 'translate', caller);
  /* Two different refusals, named as two: this caller has spent its own share (try tomorrow, others are
     unaffected) or the route's whole day is gone (retrying cannot help anyone). A caller that cannot
     tell them apart retries the wrong one. */
  if (!ipr.ok) return out({ error: 'caller_cap', scope: 'caller', route: 'translate', limit: ipr.cap, used: ipr.used == null ? null : ipr.used - 1, resets: 'midnight Cairo', advice: 'this caller has used its own share of the day; other callers are unaffected and retrying today will not help', retry_after_seconds: secondsToCairoMidnight() }, 429);
  /* One answer per distinct source string: the same English twice in a batch is one cell asked. */
  const uniq = new Map();
  for (const cell of cells) if (cell.s.trim() && !uniq.has(cell.s)) uniq.set(cell.s, { s: cell.s, h: null, t: null, cached: false, error: null });
  const items = [...uniq.values()];
  try {
    const hashes = await Promise.all(items.map(it => trHash(locale, it.s)));
    items.forEach((it, i) => { it.h = hashes[i]; });
    for (let i = 0; i < items.length; i += 15) {
      const slice = items.slice(i, i + 15);
      const sql = 'SELECT h, t FROM trcache WHERE h IN (' + slice.map((_, j) => '?' + (j + 1)).join(',') + ')';
      const r = await env.LUCID_DB.prepare(sql).bind(...slice.map(it => it.h)).all();
      const got = new Map(((r && r.results) || []).map(x => [x.h, x.t]));
      for (const it of slice) if (got.has(it.h)) { it.t = got.get(it.h); it.cached = true; }
    }
  } catch (e) { /* a cache that cannot answer is a cache miss, not a failed request */ }
  const pending = items.filter(it => !it.cached && it.s.trim());
  const empty = items.filter(it => !it.s.trim());
  for (const it of empty) it.error = 'empty';
  let keyDry = null, stopReason = null, model = TRANSLATE_MODEL, okCount = 0, budgetUsed = null, budgetCap = null;
  const fresh = [];
  for (let i = 0; i < pending.length; i += TRANSLATE_CELLS_PER_REQUEST) {
    const chunk = pending.slice(i, i + TRANSLATE_CELLS_PER_REQUEST);
    const left = TRANSLATE_DEADLINE - (Date.now() - t0);
    if (left < 6000) { for (const it of chunk) it.error = 'not_attempted'; stopReason = stopReason || 'deadline'; continue; }
    /* The allowance is spent per model call, before the call, so a route that has run out stops with
       the cells it did not ask marked not_attempted rather than half-answering a batch. */
    const bud = await aiBudgetTake(env, day, 'translate');
    if (!bud.ok) {
      for (const it of pending.slice(i)) it.error = 'not_attempted';
      stopReason = bud.error === 'unavailable' ? 'budget_unavailable' : 'budget';
      budgetUsed = bud.used; budgetCap = bud.cap;
      break;
    }
    budgetUsed = bud.used; budgetCap = bud.cap;
    const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + TRANSLATE_MODEL + ':generateContent?key=' + encodeURIComponent(key);
    let res = null, j = null, fail = null;
    /* A provider that is momentarily unavailable is not a cell the model could not read. One retry,
       inside the same deadline, and then the batch says provider_error: the caller retries those cells
       later, and never learns that a busy minute was its own mistake. */
    for (let attempt = 1; attempt <= 2; attempt++) {
      fail = null; res = null; j = null;
      const leftNow = TRANSLATE_DEADLINE - (Date.now() - t0);
      try {
        res = await timeout(fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(trBody(chunk, locale)) }), Math.min(20000, Math.max(4000, leftNow - 2000)));
        if (!res.ok) {
          fail = 'http_' + res.status;
          if (res.status === 429 || res.status === 403) keyDry = 'second_key_' + res.status;
        } else {
          j = await res.json();
        }
      } catch (e) { fail = 'fetch_' + (e && e.message === 'timeout' ? 'timeout' : 'error'); }
      const retryable = fail && /^http_5|^http_408|^fetch_/.test(fail);
      if (!retryable || attempt === 2 || (TRANSLATE_DEADLINE - (Date.now() - t0)) < 8000) break;
      await new Promise(r => setTimeout(r, 700));
    }
    if (keyDry) {
      /* The second key is dry: this route stops here and hands back what it did not ask. It does not
         try the chat key. That is the whole point of the route. */
      for (const it of pending.slice(i)) it.error = 'not_attempted';
      stopReason = keyDry;
      break;
    }
    if (fail) {
      /* Three different things, three different codes: the key is spent (429/403), the provider is
         unavailable (5xx, a fetch that never landed), or an answer arrived and could not be read. */
      const code = (fail === 'http_429' || fail === 'http_403') ? 'refused'
        : /^http_5|^http_408|^fetch_/.test(fail) ? 'provider_error' : 'unparseable';
      for (const it of chunk) it.error = code;
      stopReason = stopReason || fail;
      continue;
    }
    const block = j && j.promptFeedback && j.promptFeedback.blockReason;
    if (block) { for (const it of chunk) it.error = 'refused'; stopReason = stopReason || 'blocked_' + block; continue; }
    const cand = j && j.candidates && j.candidates[0];
    const txt = cand && cand.content && cand.content.parts ? cand.content.parts.map(x => x && x.text || '').join('') : '';
    const map = trParse(txt);
    if (!map) { for (const it of chunk) it.error = 'unparseable'; stopReason = stopReason || 'unparseable'; continue; }
    for (let n = 0; n < chunk.length; n++) {
      const it = chunk[n], got = map.get(n + 1);
      if (got == null) { it.error = 'unparseable'; continue; }
      const t = String(got).trim();
      if (!t) { it.error = 'empty'; continue; }
      if (trTally(it.s, TR_PLACEHOLDER) !== trTally(t, TR_PLACEHOLDER)) { it.error = 'placeholder_mismatch'; continue; }
      const want = trTally(it.s, TR_BRAND), have = trTally(t, TR_BRAND);
      if (want && want !== have) { it.error = 'brand_translated'; continue; }
      it.t = t;
      fresh.push(it);
    }
  }
  okCount = items.filter(it => it.t && !it.error).length;
  /* Only answers that passed every check are cached. A refused or mismatched cell is not a result. */
  try {
    for (let i = 0; i < fresh.length; i += 15) {
      const slice = fresh.slice(i, i + 15);
      const vals = slice.map((_, j) => '(' + ['?1','?2','?3','?4','?5','?6'].map((_, k) => '?' + (j * 6 + k + 1)).join(',') + ')').join(',');
      const params = [];
      for (const it of slice) params.push(it.h, locale, it.s, it.t, TRANSLATE_MODEL, Date.now());
      await env.LUCID_DB.prepare('INSERT INTO trcache (h, locale, src, t, model, ts) VALUES ' + vals + ' ON CONFLICT(h) DO NOTHING').bind(...params).run();
    }
  } catch (e) { /* the answers stand even when the cache write does not */ }
  const bySrc = new Map(items.map(it => [it.s, it]));
  const results = cells.map(cell => {
    const it = bySrc.get(cell.s);
    if (!it) return { k: cell.k, ok: false, error: 'empty' };
    if (it.t) return { k: cell.k, ok: true, t: it.t, cached: !!it.cached };
    return { k: cell.k, ok: false, error: it.error || 'unparseable' };
  });
  const failed = results.filter(r => !r.ok).length;
  const ms = Date.now() - t0;
  try {
    await env.LUCID_DB.prepare('INSERT INTO trlog (ts, locale, cells, ok, failed, skipped, model, ms) VALUES (?1,?2,?3,?4,?5,?6,?7,?8)')
      .bind(Date.now(), locale, cells.length, okCount, failed, results.filter(r => r.error === 'not_attempted').length, model, ms).run();
  } catch (e) {}
  const payload = { locale, model, results, ok: okCount, failed,
    requests_used: used, requests_limit: TRANSLATE_REQUESTS_PER_DAY,
    calls_used: budgetUsed, calls_limit: budgetCap === null ? AI_CALLS_PER_DAY.translate : budgetCap,
    allowance_per_day: AI_ALLOWANCE_PER_DAY };
  if (stopReason) payload.stopped = stopReason;
  if (keyDry) payload.key_dry = keyDry;
  return out(payload, keyDry ? 429 : 200);
}

/* ---------- Vision: read one image with the second key, on its own accounting ----------
   The paper reader's route. It exists because the model that ships in that reader gets 0 of 24
   prices right on a real sheet, while free Gemini reads most of them - so the route is the
   difference between a reader that invents numbers and one that reads them. It is not the chat
   route and it is not /api/image: it holds no conversation, keeps no history, and spends nothing
   from the chat limit or the chat cache.
   Failures are distinct on purpose, because a caller acts differently on each:
     429 model_spent  - the model(s) answered 429/403. Try another model or come back; the scan is
                        not broken. The answer names which model was spent.
     429 vision_cap   - this route's own day is spent (requests, or the shared model-call allowance).
                        Stop for the day; do not retry.
     502 model_failed - the model answered something else, or answered nothing usable. A real failure.
   It uses GEMINI_API_KEY_2 only, and its model calls draw from the same aibudget row the translate
   route shares, so the two together stay inside the free allowance instead of each believing it
   owns the whole thing.
   Contract note for callers: send a User-Agent. Cloudflare answers a request without one with 403
   and the body "error code: 1010", which reads like a permission problem and is not - a Worker's
   fetch sends no User-Agent by default, so the Al-Mahdi lane's first deploy would have failed every
   scan. A caller that gets 403 with 1010 in it should set one and retry. */
const VISION_REQUESTS_PER_DAY = 40;
const VISION_MAX_B64 = 8 * 1024 * 1024;
const VISION_MODELS = {
  'flash-lite': 'gemini-3.5-flash-lite',
  'flash': 'gemini-3.5-flash',
  'gemini-3.5-flash-lite': 'gemini-3.5-flash-lite',
  'gemini-3.5-flash': 'gemini-3.5-flash'
};
const VISION_AUTO = ['gemini-3.5-flash-lite', 'gemini-3.5-flash'];
let visReady = false;
async function visEnsure(env) {
  if (visReady) return;
  await env.LUCID_DB.prepare('CREATE TABLE IF NOT EXISTS visreq (d TEXT PRIMARY KEY, n INTEGER NOT NULL)').run();
  await aiBudgetEnsure(env);
  visReady = true;
}
async function visTake(env, day) {
  const row = await env.LUCID_DB.prepare('INSERT INTO visreq (d, n) VALUES (?1, 1) ON CONFLICT(d) DO UPDATE SET n = n + 1 RETURNING n').bind(day).first();
  return row && typeof row.n === 'number' ? row.n : null;
}
async function handleVisionRead(req, env) {
  const out = (o, code) => new Response(JSON.stringify(o), { status: code || 200, headers: { ...CORS, 'content-type': 'application/json', 'cache-control': 'no-store' } });
  if (req.method === 'OPTIONS') return new Response(null, { headers: { ...CORS, 'access-control-allow-headers': 'content-type' } });
  if (req.method !== 'POST') return out({ error: 'method' }, 405);
  if (!env || !env.LUCID_DB) return out({ error: 'unavailable' }, 503);
  const key = (env && env.GEMINI_API_KEY_2) || '';
  if (!key) return out({ error: 'no_vision_key', detail: 'GEMINI_API_KEY_2 is not set; this route does not use the chat key' }, 503);
  let body = {};
  try { body = await req.json(); } catch (e) { return out({ error: 'bad_json' }, 400); }
  const prompt = String((body && body.prompt) || '').trim();
  let image = String((body && body.image) || '');
  const mime = String((body && body.mime) || 'image/jpeg');
  if (!prompt) return out({ error: 'bad_request', detail: 'prompt is required' }, 400);
  if (!image) return out({ error: 'bad_request', detail: 'image (base64) is required' }, 400);
  image = image.replace(/^data:[^;]+;base64,/, '');
  if (!/^[A-Za-z0-9+/=\s]+$/.test(image.slice(0, 4096))) return out({ error: 'bad_request', detail: 'image is not base64' }, 400);
  if (image.length > VISION_MAX_B64) return out({ error: 'image_too_large', max: VISION_MAX_B64 }, 413);
  const asked = String((body && body.model) || 'auto').trim();
  const chain = asked === 'auto' ? VISION_AUTO.slice() : (VISION_MODELS[asked] ? [VISION_MODELS[asked]] : null);
  if (!chain) return out({ error: 'unknown_model', models: Object.keys(VISION_MODELS) }, 400);
  const t0 = Date.now();
  const c = cairoParts(), day = c.year + '-' + c.month + '-' + c.day;
  let used;
  try { await visEnsure(env); used = await visTake(env, day); } catch (e) { return out({ error: 'unavailable' }, 503); }
  if (used == null) return out({ error: 'unavailable' }, 503);
  if (used > VISION_REQUESTS_PER_DAY) return out({ error: 'vision_cap', scope: 'route', detail: 'requests', limit: VISION_REQUESTS_PER_DAY, used: used - 1, resets: 'midnight Cairo', advice: 'the whole route has spent its day; no caller can read again until midnight Cairo, and retrying today will not help', retry_after_seconds: secondsToCairoMidnight() }, 429);
  const caller = await aiCallerKey(req);
  const ipr = await aiCallerTake(env, day, 'vision', caller);
  if (!ipr.ok) return out({ error: 'caller_cap', scope: 'caller', route: 'vision', limit: ipr.cap, used: ipr.used == null ? null : ipr.used - 1, resets: 'midnight Cairo', advice: 'this caller has used its own share of the day; other callers are unaffected and retrying today will not help', retry_after_seconds: secondsToCairoMidnight() }, 429);
  const spent = [];
  for (const model of chain) {
    const bud = await aiBudgetTake(env, day, 'vision');
    if (!bud.ok) {
      const why = bud.error === 'unavailable' ? 'unavailable' : 'model_calls';
      return out({ error: why === 'unavailable' ? 'unavailable' : 'vision_cap', scope: 'route', detail: why, limit: bud.cap, used: bud.used == null ? null : bud.used - 1, spent, resets: 'midnight Cairo', advice: 'the shared model-call allowance for the day is spent; no caller can read again until midnight Cairo', retry_after_seconds: secondsToCairoMidnight() }, why === 'unavailable' ? 503 : 429);
    }
    const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent?key=' + encodeURIComponent(key);
    const gbody = {
      contents: [{ role: 'user', parts: [{ text: prompt }, { inline_data: { mime_type: mime, data: image } }] }],
      generationConfig: { temperature: 0, maxOutputTokens: 4096 }
    };
    let res = null, j = null, status = 0;
    try {
      res = await timeout(fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(gbody) }), 30000);
      status = res.status;
      if (res.ok) j = await res.json();
    } catch (e) { return out({ error: 'model_failed', detail: e && e.message === 'timeout' ? 'timeout' : 'fetch', model, spent }, 502); }
    if (!res.ok) {
      if (status === 429 || status === 403) { spent.push(model); continue; }
      return out({ error: 'model_failed', status, model, spent }, 502);
    }
    const block = j && j.promptFeedback && j.promptFeedback.blockReason;
    if (block) return out({ error: 'model_failed', detail: 'blocked_' + block, model, spent }, 502);
    const cand = j && j.candidates && j.candidates[0];
    const text = cand && cand.content && cand.content.parts ? cand.content.parts.map(x => (x && x.text) || '').join('').trim() : '';
    if (!text) return out({ error: 'model_failed', detail: 'empty_answer', model, spent }, 502);
    return out({ model, text, ms: Date.now() - t0, spent, requests_used: used, requests_limit: VISION_REQUESTS_PER_DAY, calls_used: bud.used, calls_limit: bud.cap }, 200);
  }
  return out({ error: 'model_spent', models: chain, spent, detail: 'every model in the chain answered 429/403; the scan is not broken, the models are spent', resets: 'midnight Cairo' }, 429);
}

/* ---------- Daily message limit, enforced here (the client counter is display only) ----------
   DAILY_LIMIT is the one number to change. The day rolls over at Cairo local midnight.
   There are no accounts yet, so the key is a hash of the caller's IP: it is a speed bump for a
   guest (changing network resets it), not a hard limit. The counter is the D1 binding LUCID_DB.
   It fails closed: if the counter cannot be written and read atomically, the message is refused
   rather than let through uncounted. KV is not used for this and cannot decide a model call. */
const DAILY_LIMIT = 50;
function cairoParts() {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const o = {}; f.formatToParts(new Date()).forEach(p => { o[p.type] = p.value; });
  return o;
}
async function limitKey(req) {
  const ip = req.headers.get('cf-connecting-ip') || 'unknown';
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('lucid-limit|' + ip));
  return Array.from(new Uint8Array(d)).slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('');
}
async function checkLimit(req, env) {
  /* One atomic statement per message: the counter is incremented and read in the same statement,
     so parallel requests cannot lose counts the way a read-then-write does.
     Fail closed. If the counter cannot be written and read, the request is refused. An uncounted
     model call is an unbounded bill; a refused one is a person told to come back. */
  if (!env || !env.LUCID_DB) return { unavailable: true };
  try {
    const c = cairoParts(), day = c.year + '-' + c.month + '-' + c.day;
    const key = day + ':' + await limitKey(req);
    const row = await env.LUCID_DB.prepare('INSERT INTO lim (k, n, d) VALUES (?1, 1, ?2) ON CONFLICT(k) DO UPDATE SET n = n + 1 RETURNING n').bind(key, day).first();
    if (!row || typeof row.n !== 'number') return { unavailable: true };
    if (Math.random() < 0.01) { try { await env.LUCID_DB.prepare('DELETE FROM lim WHERE d < ?1').bind(day).run(); } catch (e) {} }
    if (row.n > DAILY_LIMIT) {
      const mins = (24 * 60) - (parseInt(c.hour, 10) * 60 + parseInt(c.minute, 10));
      return { over: true, limit: DAILY_LIMIT, hours: Math.floor(mins / 60), minutes: mins % 60 };
    }
    /* Not refused: hand the count back so every reply can carry it. The client shows a line only in
       the last five, and the number comes from this same atomic statement, not from a second read. */
    return { used: row.n, limit: DAILY_LIMIT };
  } catch (e) { return { unavailable: true }; }
}
/* Same response, extra headers. Used to carry the day's count on a streamed reply, where the body
   cannot say anything about it. */
function withHeaders(res, extra) {
  if (!extra || !Object.keys(extra).length) return res;
  const h = new Headers(res.headers);
  for (const k of Object.keys(extra)) h.set(k, extra[k]);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
}
function limitReply(l, body) {
  const ar = /[\u0600-\u06FF]/.test(JSON.stringify((body && body.messages || []).slice(-1)));
  if (l.unavailable) {
    const um = ar ? 'الخدمة مشغولة دلوقتي ومقدرناش نحسب رسايلك، فمش هبعت طلب من غير ما أعدّه. جرّب تاني بعد شوية.'
      : 'The service is busy and I could not count this message, so I will not send an uncounted request. Try again in a little while.';
    return new Response(JSON.stringify({ error: 'limit_unavailable', message: um }), { status: 503, headers: { ...CORS, 'content-type': 'application/json', 'cache-control': 'no-store', 'retry-after': '60' } });
  }
  const ta = l.hours + ' ساعة و' + l.minutes + ' دقيقة', te = l.hours + 'h ' + l.minutes + 'm';
  const msg = ar
    ? 'وصلت للحد اليومي (' + l.limit + ' رسالة). هيتجدد على منتصف الليل بتوقيت القاهرة، يعني بعد ' + ta + '.'
    : 'You have reached the daily limit of ' + l.limit + ' messages. It resets at midnight Cairo time, in ' + te + '.';
  return new Response(JSON.stringify({ error: 'daily_limit', message: msg, limit: l.limit, resets_in_minutes: l.hours * 60 + l.minutes }), { status: 429, headers: { ...CORS, 'content-type': 'application/json', 'cache-control': 'no-store', 'retry-after': String(l.hours * 3600 + l.minutes * 60) } });
}

/* ---------- Memory ----------
   What LUCID remembers about a person, stored in the D1 binding LUCID_DB and readable by them.
   There are no accounts yet, so the owner is a random key the browser makes once and keeps in
   localStorage; only its hash is stored, so the key cannot be recovered from the database.
   Nothing is inferred on the way out: what comes back is exactly the text that was written.
   When the store cannot answer, the endpoint says so with a code the client translates, rather
   than returning an empty list that would read as "nothing remembered". */
const MEM_MAX_ITEMS = 200, MEM_MAX_CHARS = 1000;
async function memOwner(req) {
  const raw = String(req.headers.get('x-lucid-mem') || '').trim();
  if (!/^[A-Za-z0-9-]{16,80}$/.test(raw)) return null;
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('lucid-mem|' + raw));
  return Array.from(new Uint8Array(d)).slice(0, 16).map(b => b.toString(16).padStart(2, '0')).join('');
}
let memReady = false;
async function memEnsure(env) {
  if (memReady) return;
  await env.LUCID_DB.prepare('CREATE TABLE IF NOT EXISTS mem (o TEXT NOT NULL, id TEXT NOT NULL, t TEXT NOT NULL, ts INTEGER NOT NULL, PRIMARY KEY (o, id))').run();
  memReady = true;
}
async function handleMemory(req, env) {
  const out = (o, code) => new Response(JSON.stringify(o), { status: code || 200, headers: { ...CORS, 'content-type': 'application/json', 'cache-control': 'no-store' } });
  if (req.method === 'OPTIONS') return new Response(null, { headers: { ...CORS, 'access-control-allow-headers': 'content-type,x-lucid-mem' } });
  if (req.method !== 'POST') return out({ error: 'method' }, 405);
  const owner = await memOwner(req);
  if (!owner) return out({ error: 'no_device' }, 400);
  if (!env || !env.LUCID_DB) return out({ error: 'unavailable' }, 503);
  let body = {};
  try { body = await req.json(); } catch (e) { return out({ error: 'bad_json' }, 400); }
  const op = String(body.op || '');
  try {
    await memEnsure(env);
    if (op === 'list') {
      const r = await env.LUCID_DB.prepare('SELECT id, t, ts FROM mem WHERE o = ?1 ORDER BY ts DESC LIMIT ?2').bind(owner, MEM_MAX_ITEMS).all();
      const items = (r.results || []).map(x => ({ id: x.id, text: x.t, ts: x.ts }));
      return out({ items, count: items.length, max: MEM_MAX_ITEMS });
    }
    if (op === 'save') {
      const text = String(body.text == null ? '' : body.text).trim();
      if (!text) return out({ error: 'empty' }, 400);
      if (text.length > MEM_MAX_CHARS) return out({ error: 'too_long', max: MEM_MAX_CHARS }, 400);
      /* The same sentence saved twice is one memory, not two rows. Saying something again should not
         fill the list with duplicates the person then has to delete one by one; the existing item is
         returned so the caller still gets an id. Only an exact match counts - two different sentences
         are never merged, because deciding they mean the same thing is not the store's call. */
      const dup = await env.LUCID_DB.prepare('SELECT id, t, ts FROM mem WHERE o = ?1 AND t = ?2 LIMIT 1').bind(owner, text).first();
      if (dup) return out({ ok: true, item: { id: dup.id, text: dup.t, ts: dup.ts }, duplicate: true });
      const n = await env.LUCID_DB.prepare('SELECT count(*) AS n FROM mem WHERE o = ?1').bind(owner).first();
      if (n && n.n >= MEM_MAX_ITEMS) return out({ error: 'full', max: MEM_MAX_ITEMS }, 409);
      const id = crypto.randomUUID().replace(/-/g, '').slice(0, 16), ts = Date.now();
      await env.LUCID_DB.prepare('INSERT INTO mem (o, id, t, ts) VALUES (?1, ?2, ?3, ?4)').bind(owner, id, text, ts).run();
      return out({ ok: true, item: { id, text, ts } });
    }
    if (op === 'forget') {
      const id = String(body.id || '');
      if (!id) return out({ error: 'no_id' }, 400);
      const r = await env.LUCID_DB.prepare('DELETE FROM mem WHERE o = ?1 AND id = ?2').bind(owner, id).run();
      return out({ ok: true, removed: (r && r.meta && r.meta.changes) || 0 });
    }
    if (op === 'clear') {
      const r = await env.LUCID_DB.prepare('DELETE FROM mem WHERE o = ?1').bind(owner).run();
      return out({ ok: true, removed: (r && r.meta && r.meta.changes) || 0 });
    }
    return out({ error: 'unknown_op' }, 400);
  } catch (e) {
    return out({ error: 'unavailable' }, 503);
  }
}

/* ---------- Telegram bot ----------
   Same brain as the web app (brain() above), no second prompt. Secrets come from the Pages
   environment only: TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET. Memory and the rate limit use
   LUCID_KV when it is bound and fall back to this isolate's memory when it is not. */
const TG_RATE_MS = 3000, TG_HIST = 12, TG_MAX = 4000;
const tgMem = new Map();
async function tgGet(env, k) { if (env.LUCID_KV) { try { return await env.LUCID_KV.get(k); } catch (e) {} } return tgMem.has(k) ? tgMem.get(k) : null; }
async function tgPut(env, k, v, ttl) { if (env.LUCID_KV) { try { await env.LUCID_KV.put(k, v, { expirationTtl: Math.max(60, ttl || 604800) }); return; } catch (e) {} } tgMem.set(k, v); }
async function tgDel(env, k) { if (env.LUCID_KV) { try { await env.LUCID_KV.delete(k); } catch (e) {} } tgMem.delete(k); }
async function tgApi(env, method, body) {
  const r = await fetch('https://api.telegram.org/bot' + env.TELEGRAM_BOT_TOKEN + '/' + method, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });
  return r.json().catch(() => ({}));
}
function tgSplit(text) {
  const out = []; let t = String(text || '').trim();
  while (t.length > TG_MAX) {
    let cut = t.lastIndexOf('\n\n', TG_MAX); if (cut < TG_MAX / 2) cut = t.lastIndexOf('\n', TG_MAX);
    if (cut < TG_MAX / 2) cut = t.lastIndexOf(' ', TG_MAX); if (cut < TG_MAX / 2) cut = TG_MAX;
    out.push(t.slice(0, cut).trim()); t = t.slice(cut).trim();
  }
  if (t) out.push(t); return out;
}
async function tgSend(env, chat, text) { for (const part of tgSplit(text)) await tgApi(env, 'sendMessage', { chat_id: chat, text: part, disable_web_page_preview: true }); }
async function readBrain(res) {
  const ct = res.headers.get('content-type') || '';
  if (ct.includes('application/json')) { const j = await res.json().catch(() => ({})); return (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || ''; }
  const rd = res.body.getReader(), dec = new TextDecoder(); let buf = '', out = '';
  while (true) {
    const { done, value } = await rd.read(); if (done) break; buf += dec.decode(value, { stream: true });
    let i; while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!line.startsWith('data:')) continue; const d = line.slice(5).trim(); if (d === '[DONE]') continue;
      try { const j = JSON.parse(d); const c = j.response != null ? j.response : j.choices && j.choices[0] && j.choices[0].delta && j.choices[0].delta.content; if (c != null) out += String(c); } catch (e) {}
    }
  }
  return out;
}
const tgIsAr = t => /[\u0600-\u06FF]/.test(String(t || ''));
const TGT = {
  start: ['أهلا بيك، أنا Lucid من DATUM. ابعتلي أي سؤال أو صورة وهرد عليك. اكتب /new عشان نبدأ محادثة جديدة.', 'Hi, I am Lucid from DATUM. Send me a question or a photo and I will answer. Type /new to start a fresh conversation.'],
  fresh: ['تمام، بدأنا محادثة جديدة.', 'Done. Fresh conversation started.'],
  wait: ['استنى كام ثانية بين كل رسالة والتانية.', 'Please wait a few seconds between messages.'],
  fail: ['حصلت مشكلة ومقدرتش أرد دلوقتي. ابعت رسالتك تاني بعد شوية.', 'Something went wrong and I could not answer. Please send that again in a moment.'],
  photo: ['مقدرتش أقرأ الصورة دي. جرّب تبعتها تاني.', 'I could not read that photo. Try sending it again.']
};
const tgT = (k, ar) => TGT[k][ar ? 0 : 1];
async function tgPhotoText(env, msg) {
  const ph = msg.photo[msg.photo.length - 1];
  const f = await tgApi(env, 'getFile', { file_id: ph.file_id });
  const path = f && f.result && f.result.file_path; if (!path) throw new Error('no file');
  const r = await fetch('https://api.telegram.org/file/bot' + env.TELEGRAM_BOT_TOKEN + '/' + path);
  if (!r.ok) throw new Error('download');
  const bytes = new Uint8Array(await r.arrayBuffer()); let bin = ''; for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
  const v = await handleVision(env, { image: 'data:image/jpeg;base64,' + btoa(bin) });
  const j = await v.json().catch(() => ({})); if (!j.text) throw new Error('vision');
  return j.text;
}
async function tgHandle(env, update) {
  const msg = update && update.message; if (!msg || !msg.chat) return;
  const chat = msg.chat.id, uid = update.update_id;
  if (uid != null) { if (await tgGet(env, 'tg:seen:' + uid)) return; await tgPut(env, 'tg:seen:' + uid, '1', 3600); }
  let text = String(msg.text || msg.caption || '').trim(); const ar0 = tgIsAr(text);
  const cmd = text.split(/\s+/)[0].toLowerCase().replace(/@\w+$/, '');
  if (cmd === '/start' || cmd === '/help') return tgSend(env, chat, tgT('start', ar0));
  if (cmd === '/new') { await tgDel(env, 'tg:hist:' + chat); return tgSend(env, chat, tgT('fresh', ar0)); }
  if (!text && !msg.photo) return;
  const last = parseInt(await tgGet(env, 'tg:rate:' + chat) || '0', 10) || 0, now = Date.now();
  if (now - last < TG_RATE_MS) return tgSend(env, chat, tgT('wait', ar0));
  await tgPut(env, 'tg:rate:' + chat, String(now), 60);
  const lm = await checkLimit(new Request('https://tg/', { headers: { 'cf-connecting-ip': 'tg-' + chat } }), env);
  if (lm && (lm.over || lm.unavailable)) { const r = limitReply(lm, { messages: [{ role: 'user', content: text }] }); const j = await r.json(); return tgSend(env, chat, j.message); }
  await tgApi(env, 'sendChatAction', { chat_id: chat, action: 'typing' });
  try {
    if (msg.photo) {
      let d; try { d = await tgPhotoText(env, msg); } catch (e) { return tgSend(env, chat, tgT('photo', ar0)); }
      text = '[Photo the user sent. What it shows: ' + d + ']\n' + (text || 'Tell me about this photo.');
    }
    let hist = []; try { hist = JSON.parse(await tgGet(env, 'tg:hist:' + chat) || '[]'); } catch (e) {}
    hist.push({ role: 'user', content: text });
    const res = await brain(env, { messages: hist.slice(-TG_HIST) });
    let reply = (await readBrain(res)).trim(); if (!reply) throw new Error('empty');
    hist.push({ role: 'assistant', content: reply });
    await tgPut(env, 'tg:hist:' + chat, JSON.stringify(hist.slice(-TG_HIST)), 604800);
    await tgSend(env, chat, reply);
  } catch (e) { await tgSend(env, chat, tgT('fail', ar0 || tgIsAr(text))); }
}
async function tgRoute(req, env, ctx, url) {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_WEBHOOK_SECRET) return new Response('not configured', { status: 503, headers: { 'cache-control': 'no-store' } });
  if (url.pathname === '/api/telegram/register') {
    if (req.method !== 'POST' || req.headers.get('x-setup-secret') !== env.TELEGRAM_WEBHOOK_SECRET) return new Response('forbidden', { status: 403 });
    const r = await tgApi(env, 'setWebhook', { url: url.origin + '/api/telegram', secret_token: env.TELEGRAM_WEBHOOK_SECRET, allowed_updates: ['message'], drop_pending_updates: true });
    return new Response(JSON.stringify({ ok: !!r.ok, description: r.description || null }), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
  }
  if (req.method !== 'POST' || req.headers.get('x-telegram-bot-api-secret-token') !== env.TELEGRAM_WEBHOOK_SECRET) return new Response('forbidden', { status: 403 });
  let update; try { update = await req.json(); } catch (e) { return new Response('bad json', { status: 400 }); }
  const work = tgHandle(env, update).catch(() => {});
  if (ctx && ctx.waitUntil) ctx.waitUntil(work); else await work;
  return new Response('ok');
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (NEVER_SERVED.has(url.pathname)) return new Response('not found', { status: 404, headers: { 'content-type': 'text/plain', 'cache-control': 'no-store' } });
    if (url.pathname.startsWith('/dl/') && (req.method === 'GET' || req.method === 'HEAD')) return handleDl(url.pathname.slice(4).replace(/\/$/, ''), url.search);
    if (url.pathname === '/api/telegram' || url.pathname === '/api/telegram/register') return tgRoute(req, env, ctx, url);
    if (url.pathname === '/api/chat') {
      if (req.method === 'OPTIONS') return new Response(null, { headers: { ...CORS, 'access-control-allow-headers': 'content-type' } });
      if (req.method !== 'POST') return new Response('POST only', { status: 405 });
      let body; try { body = await req.json(); } catch (e) { return new Response('bad json', { status: 400 }); }
      const lm = await checkLimit(req, env);
      if (lm && (lm.over || lm.unavailable)) return limitReply(lm, body);
      const counted = lm ? { 'x-lucid-used': String(lm.used), 'x-lucid-limit': String(lm.limit),
                             'access-control-expose-headers': 'x-lucid-used, x-lucid-limit' } : {};
      try { return withHeaders(await brain(env, body, ctx), counted); } catch (e) { return jsonReply('Something went wrong. Please try again.', 'error', 'something_went_wrong'); }
    }
    if (url.pathname === '/api/search') return handleSearch(url);
    if (url.pathname === '/api/tts') return handleTts(url, env, ctx);
    if (url.pathname === '/api/health') return handleHealth(url, env, req);
    if (url.pathname === '/api/memory') return handleMemory(req, env);
    if (url.pathname === '/api/translate') return handleTranslate(req, env);
    if (url.pathname === '/api/vision-read') return handleVisionRead(req, env);
    if (url.pathname === '/api/stt') {
      if (req.method === 'OPTIONS') return new Response(null, { headers: { ...CORS, 'access-control-allow-headers': 'content-type' } });
      let body; try { body = await req.json(); } catch (e) { return new Response('bad json', { status: 400 }); }
      try { return await handleStt(env, body, ctx, (req.headers.get('x-lucid-stt-via') || '').toLowerCase()); } catch (e) { return new Response(JSON.stringify({ error: 'failed' }), { status: 500, headers: { ...CORS, 'content-type': 'application/json' } }); }
    }
    if (url.pathname === '/api/image' || url.pathname === '/api/vision') {
      if (req.method === 'OPTIONS') return new Response(null, { headers: { ...CORS, 'access-control-allow-headers': 'content-type' } });
      let body; try { body = await req.json(); } catch (e) { return new Response('bad json', { status: 400 }); }
      try { return url.pathname === '/api/image' ? await handleImage(env, body, ctx) : await handleVision(env, body, ctx); } catch (e) { return new Response(JSON.stringify({ error: 'failed' }), { status: 500, headers: { ...CORS, 'content-type': 'application/json' } }); }
    }
    /* An unknown /api/ path is not the app. Every real route returns above this line, so anything still
       here under /api/ does not exist - and the single-page fallback used to answer it with the HTML
       page and a 200. Measured today: /api/ping answered 200 text/html, and another agent reading the
       site concluded there was a ping endpoint to health-check against. A missing API route answers 404
       with JSON, never the page. */
    if (url.pathname.startsWith('/api/')) {
      return new Response(JSON.stringify({ error: 'no such endpoint', path: url.pathname }), {
        status: 404,
        headers: { ...CORS, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
      });
    }
    const asset = await env.ASSETS.fetch(req);
    /* A missing pack must not answer 200. The site falls back to the app for unknown paths, so
       /i18n/typo.js used to return the HTML page with a success status: a loader that checks "did the
       fetch work" got yes, every key then fell back to English, and the language looked loaded while
       showing English. That is the worst failure a language feature can have, because nothing looks
       wrong. So a pack path that comes back as HTML is a 404 with JSON, and the content type is not
       HTML, so no loader can mistake it for a pack. */
    if (/^\/i18n\/[^/]+\.js$/.test(url.pathname) && /text\/html/i.test(asset.headers.get('content-type') || '')) {
      const code = url.pathname.slice('/i18n/'.length, -'.js'.length);
      return new Response(JSON.stringify({ error: 'no such pack', code }), {
        status: 404,
        headers: { ...CORS, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-lucid-missing-pack': url.pathname }
      });
    }
    return asset;
  }
};
