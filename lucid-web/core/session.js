/* LUCID core: the two authorities every surface mirrors, and the one event shape.
 *
 * The island is a surface onto LUCID, not a second LUCID. That only holds if the state it draws has one
 * owner. Two surfaces each keeping their own player drift apart the moment one of them pauses, and two
 * countdowns drift apart within a second. So playback and the timer live here, in core, and a surface
 * (the app, the Android overlay, the Windows strip) sends commands and renders what it is given.
 *
 * Everything here is pure: a clock is injected, so the tests drive time instead of sleeping.
 */

/* ---------------------------------------------------------------- media ---- */

/* One queue, one position, one playing flag. The position is derived from the clock, never accumulated
   by a timer, so a surface that was not listening while it happened still reads the right position when
   it comes back. */
export function createMediaSession({ now = () => Date.now() } = {}) {
  let queue = [];
  let index = -1;
  let playing = false;
  let positionMs = 0;
  let startedAt = 0; // clock reading when playback last started

  const item = () => (index >= 0 && index < queue.length ? queue[index] : null);

  function settle() {
    /* Fold the elapsed time into the stored position. Called before every read and every command, so
       positionMs is always the truth as of the last moment anyone looked. */
    if (playing) {
      const t = now();
      positionMs += Math.max(0, t - startedAt);
      startedAt = t;
    }
  }

  function clamp() {
    const it = item();
    if (!it) { positionMs = 0; return; }
    const dur = Number(it.durationMs) || 0;
    if (dur > 0 && positionMs > dur) positionMs = dur;
    if (positionMs < 0) positionMs = 0;
  }

  function load(items, start = 0) {
    queue = (items || []).filter(it => it && it.id);
    index = queue.length ? Math.min(Math.max(0, start), queue.length - 1) : -1;
    positionMs = 0;
    playing = false;
    startedAt = now();
    return state();
  }

  function play() {
    if (!item()) return state();
    settle(); clamp();
    const dur = Number(item().durationMs) || 0;
    if (dur > 0 && positionMs >= dur) positionMs = 0; // playing a finished track restarts it
    playing = true;
    startedAt = now();
    return state();
  }

  function pause() {
    settle(); clamp();
    playing = false;
    return state();
  }

  const toggle = () => (playing ? pause() : play());

  function step(delta) {
    if (!queue.length) return state();
    settle();
    index = (index + delta + queue.length) % queue.length;
    positionMs = 0;
    startedAt = now();
    return state(); // playing stays as it was: next while paused stays paused
  }

  const next = () => step(1);
  const prev = () => step(-1);

  function seek(ms) {
    settle();
    positionMs = Math.max(0, Number(ms) || 0);
    clamp();
    startedAt = now();
    return state();
  }

  function state() {
    settle(); clamp();
    const it = item();
    const dur = it ? Number(it.durationMs) || 0 : 0;
    return {
      playing,
      index,
      count: queue.length,
      item: it ? { id: it.id, title: it.title || '', artist: it.artist || '', art: it.art || '', durationMs: dur } : null,
      positionMs: Math.round(positionMs),
      /* A surface draws a progress bar from this and nothing else. 0 when there is no track, rather
         than NaN, because a bar that renders NaN looks like a bug in the surface. */
      progress: dur > 0 ? Math.min(1, Math.max(0, positionMs / dur)) : 0,
    };
  }

  return { load, play, pause, toggle, next, prev, seek, state };
}

/* ----------------------------------------------------------------- timer ---- */

/* One countdown. A surface starts it, stops it or clears it; it never runs its own. `remainingMs` is
   derived from the clock for the same reason the position is: an overlay that was not drawn for a
   minute must show the right number the moment it is drawn again. */
export function createTimer({ now = () => Date.now() } = {}) {
  let endsAt = 0;      // clock reading when it expires; 0 when idle
  let durationMs = 0;
  let pausedLeft = 0;  // remaining when paused, so pausing does not lose time
  let running = false;

  function start(ms) {
    const d = Number(ms) || 0;
    if (d <= 0) throw new Error('a timer needs a positive duration');
    durationMs = d;
    endsAt = now() + d;
    pausedLeft = 0;
    running = true;
    return state();
  }

  function stop() { // pause, keeping the remainder
    if (running) {
      pausedLeft = Math.max(0, endsAt - now());
      running = false;
    }
    return state();
  }

  function resume() {
    if (!running && pausedLeft > 0) {
      endsAt = now() + pausedLeft;
      pausedLeft = 0;
      running = true;
    }
    return state();
  }

  function clear() {
    endsAt = 0; durationMs = 0; pausedLeft = 0; running = false;
    return state();
  }

  function state() {
    const remaining = running ? Math.max(0, endsAt - now()) : pausedLeft;
    return {
      running,
      /* expired is a state of its own, not "remaining is zero": a timer that was never started also has
         zero remaining, and a surface must not paint a finished ring for a timer nobody set. */
      expired: running && remaining === 0,
      durationMs,
      remainingMs: Math.round(remaining),
      progress: durationMs > 0 ? Math.min(1, Math.max(0, 1 - remaining / durationMs)) : 0,
    };
  }

  return { start, stop, resume, clear, state };
}

/* -------------------------------------------------------------- calendar ---- */

/* The surfaces read the calendar, core defines what a calendar event is. That keeps one shape for the
   Android overlay and the Windows strip without giving core a second auth scope, and it makes "there is
   no event" a value the surfaces must render as nothing rather than an empty box.
   An event that cannot be understood is not an event: it is null, which is the same thing as no event,
   because a half-read event drawn on a strip is worse than no line at all. */
export function normalizeCalendarEvent(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const title = String(raw.title || raw.summary || '').trim();
  const start = raw.startISO || raw.start || raw.begin || '';
  const startMs = Date.parse(start);
  if (!title || !Number.isFinite(startMs)) return null;
  const endMs = Date.parse(raw.endISO || raw.end || '');
  return {
    title,
    startISO: new Date(startMs).toISOString(),
    /* An event with no readable end still has a start, and a strip can show "now" for it. Inventing a
       one-hour end would be making up data. */
    endISO: Number.isFinite(endMs) ? new Date(endMs).toISOString() : '',
    allDay: raw.allDay === true,
    location: String(raw.location || '').trim(),
  };
}

/* What a surface draws next, from the events it can see: the next one that has not ended yet, or null.
   A surface with no calendar permission passes an empty list and gets null, which is the honest answer. */
export function nextCalendarEvent(list, atMs = Date.now()) {
  const events = (Array.isArray(list) ? list : []).map(normalizeCalendarEvent).filter(Boolean);
  let best = null;
  let bestStart = Infinity;
  for (const e of events) {
    const startMs = Date.parse(e.startISO);
    const endMs = e.endISO ? Date.parse(e.endISO) : startMs;
    if (endMs < atMs) continue;
    if (startMs < bestStart) { best = e; bestStart = startMs; }
  }
  return best;
}
