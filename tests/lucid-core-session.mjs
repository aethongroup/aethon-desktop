/* The core session's own tests. Pure, so they run in a second and can drive time instead of sleeping.
   Each case names the fault it is about: a check that cannot fail for the thing in front of it is not a
   test of that thing. */
import { createMediaSession, createTimer, normalizeCalendarEvent, nextCalendarEvent } from '../lucid-web/core/session.js';

let failed = 0;
function check(name, ok, detail = '') {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${ok || !detail ? '' : ' -> ' + detail}`);
}

/* A clock the test owns. */
function clock(t0 = 1_000_000) {
  let t = t0;
  return { now: () => t, advance: ms => { t += ms; } };
}

const track = (id, dur) => ({ id, title: id.toUpperCase(), durationMs: dur });

/* ------------------------------------------------------------------ media -- */
{
  const c = clock();
  const m = createMediaSession({ now: c.now });
  m.load([track('a', 10_000), track('b', 20_000)]);
  check('a fresh queue is paused at the start', m.state().playing === false && m.state().index === 0);

  m.play();
  c.advance(4_000);
  check('the position follows the clock, not a ticker', m.state().positionMs === 4_000, JSON.stringify(m.state()));
  check('progress is a fraction of the track', Math.abs(m.state().progress - 0.4) < 1e-9);

  m.pause();
  c.advance(5_000);
  check('a pause does not advance the position', m.state().positionMs === 4_000);

  m.play();
  c.advance(1_000);
  check('resuming continues from where it paused', m.state().positionMs === 5_000);

  const s = m.next();
  check('next moves the queue and restarts the position', s.index === 1 && s.positionMs === 0 && s.item.id === 'b');
  check('next keeps playing, so a strip does not silently stop', s.playing === true);

  m.seek(19_500);
  c.advance(2_000);
  check('a track cannot run past its own length', m.state().positionMs === 20_000 && m.state().progress === 1);

  m.play();
  check('playing a finished track starts it again', m.state().positionMs === 0);

  const w = m.next(); // wraps to the first
  check('next wraps around the queue', w.index === 0 && w.item.id === 'a');

  const empty = createMediaSession({ now: c.now });
  const e = empty.play();
  check('play on an empty queue is a state, not a crash', e.item === null && e.playing === false && e.progress === 0);
  check('an empty queue reports progress 0, never NaN', !Number.isNaN(e.progress));
}

/* ------------------------------------------------------------------ timer -- */
{
  const c = clock();
  const t = createTimer({ now: c.now });
  check('a timer nobody set is not expired', t.state().expired === false && t.state().remainingMs === 0);

  t.start(60_000);
  c.advance(15_000);
  check('the countdown follows the clock', t.state().remainingMs === 45_000, JSON.stringify(t.state()));

  t.stop();
  c.advance(30_000);
  check('a stopped timer holds its remainder', t.state().remainingMs === 45_000 && t.state().running === false);

  t.resume();
  c.advance(45_000);
  const done = t.state();
  check('a finished timer says expired, once', done.expired === true && done.remainingMs === 0);

  t.clear();
  check('a cleared timer is not expired and has no duration', t.state().expired === false && t.state().durationMs === 0);

  let threw = '';
  try { t.start(0); } catch (e) { threw = e.message; }
  check('a zero-length timer is refused rather than run', /positive duration/.test(threw), threw);
}

/* --------------------------------------------------------------- calendar -- */
{
  const at = Date.parse('2026-12-10T09:00:00Z');
  const ev = normalizeCalendarEvent({ summary: ' Standup ', start: '2026-12-10T09:30:00Z', end: '2026-12-10T09:45:00Z' });
  check('a surface event becomes the one shape', ev && ev.title === 'Standup' && ev.startISO === '2026-12-10T09:30:00.000Z');
  check('an event with no end keeps an empty end rather than inventing one', normalizeCalendarEvent({ title: 'x', startISO: '2026-12-10T09:30:00Z' }).endISO === '');

  check('a half-read event is not an event', normalizeCalendarEvent({ startISO: '2026-12-10T09:30:00Z' }) === null);
  check('an unparseable start is not an event', normalizeCalendarEvent({ title: 'x', startISO: 'soon' }) === null);
  check('nothing at all is null, not an empty box', normalizeCalendarEvent(null) === null && normalizeCalendarEvent(undefined) === null);

  const list = [
    { title: 'past', start: '2026-12-10T08:00:00Z', end: '2026-12-10T08:30:00Z' },
    { title: 'later', start: '2026-12-10T11:00:00Z', end: '2026-12-10T11:30:00Z' },
    { title: 'next', start: '2026-12-10T09:10:00Z', end: '2026-12-10T09:20:00Z' },
    { title: 'broken', start: 'nope' },
  ];
  const n = nextCalendarEvent(list, at);
  check('the next event is the soonest one that has not ended', n && n.title === 'next', JSON.stringify(n));
  check('no calendar permission reads as no event', nextCalendarEvent([], at) === null && nextCalendarEvent(null, at) === null);
}

console.log(failed ? `selftest FAILED: ${failed} case(s)` : 'selftest passed: playback, the timer and the event shape all hold');
process.exit(failed ? 1 : 0);
