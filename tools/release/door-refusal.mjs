#!/usr/bin/env node
/* THE DOOR HAS FOUR WAYS OF SAYING NO, AND THEY CLEAR DIFFERENTLY.
 *
 * Measured 2026-12-23: the fill was refused four times in one night with four different words - pool_cooling,
 * account_quota (the 4006 body), rate_limited, and a bare http 429 - and every one of them was reported with
 * the same instruction: "wait for the door's window (fifteen minutes)". That sentence is true for one of the
 * four. The 30-minute probe answered ok at 03:13:13Z while rate_limited was still being returned, so a lane
 * that followed the instruction would have waited for a window that was not the one it was in.
 *
 * A refusal sentence that gives the same instruction for four causes teaches everyone to wait for the wrong
 * thing, so the classification lives here, once, and both fillers ask it rather than each carrying a copy.
 *
 * The order matters: pool_cooling and account_quota are named by the body, rate_limited is named by the body,
 * and a 429 or 403 with no recognised body is the edge refusing without saying why.
 */

export const CAUSES = [
  {
    code: 'pool_cooling',
    test: /pool_cooling/i,
    meaning: "the account pool's breaker is open",
    clears: 'a pool window: the breaker closes on its own, and the window runs from the last attempt, not from the last real spend',
    retry: 'after the window, not before it',
  },
  {
    code: 'account_quota',
    test: /account_quota|4006/i,
    meaning: "the day's Workers AI allocation is spent",
    clears: 'the next UTC day; nothing inside the day will change it',
    retry: 'tomorrow, at the first minute of the UTC day',
  },
  {
    code: 'rate_limited',
    test: /rate_limited|rate.?limit/i,
    meaning: "this door's own rate limiter, which is not the account pool",
    clears: 'its own schedule, which is not the pool window; a later attempt with a longer gap is the only thing that clears it',
    retry: 'later, with a longer gap than the last attempt, and not by waiting for a pool reset that does not apply',
  },
  {
    code: 'daily_cap_reached',
    test: /daily_cap/i,
    meaning: "this worker's own daily cap is reached, which is not the account's allocation",
    clears: 'the next UTC day, the same boundary the account allocation uses',
    retry: 'tomorrow, at the first minute of the UTC day',
  },
  {
    code: 'product_cap_reached',
    test: /product_cap/i,
    meaning: "this product's own cap for the period is reached, which is not the account and not the day",
    clears: "when that product's cap resets, which is not tonight and not on a probe",
    retry: 'when the product cap resets, not before',
  },
  {
    code: 'http_429',
    test: /http\s*4(29|03)/i,
    meaning: 'the edge refused and named no cause',
    clears: 'nothing is known about this one: probe before spending again',
    retry: 'after a probe answers, not on a guess',
  },
];

/* A body can name its cause; anything else is the unnamed case. Pure, so the self-test proves each branch. */
export function classifyRefusal(text) {
  const s = String(text == null ? '' : text);
  const of = (c) => ({ code: c.code, meaning: c.meaning, clears: c.clears, retry: c.retry, named: true });
  /* THE CODES THE BODY NAMES ARE TESTED BEFORE THE CATCH-ALL. http_429's test is /http\s*4(29|03)/, which matches
     every 429 including the ones whose body says exactly what it was - so a body-named code has to be read first
     or it is never seen. That ordering was measured, not chosen: with the array walked in order, a body carrying
     {"code":"something_new_cap"} came back as http_429. */
  for (const c of CAUSES) if (c.code !== 'http_429' && c.test.test(s)) return of(c);
  /* AN UNKNOWN CODE IS STILL A CODE. Reporting it as "unrecognised" throws away the one word the door chose, and
     the next reader has to research a refusal the run already held in its hands. Measured 2026-12-31: a run was
     refused with product_cap_reached, a word AI-SPEND.md did not list, and nothing in the log could say whether
     the door had said it or this file had guessed it. So the door's own word is kept as the code. */
  const quoted = s.match(/["']?(?:code|error|rejected|reason)["']?\s*[:=]\s*["']?([a-z][a-z0-9_]{2,40})["']?/i);
  if (quoted) return { code: quoted[1], meaning: 'a refusal this file has no rule for, named by the door itself as "' + quoted[1] + '"', clears: "nothing is known about this one: the code is the door's own word, and what clears it is not written here", retry: 'after a probe answers, not on a guess', named: true };
  for (const c of CAUSES) if (c.test.test(s)) return of(c);
  const bare = s.match(/\b([a-z][a-z0-9]*(?:_[a-z0-9]+){1,3})\b/);
  if (bare) return { code: bare[1], meaning: 'a refusal this file has no rule for, named by the door itself as "' + bare[1] + '"', clears: "nothing is known about this one: the code is the door's own word, and what clears it is not written here", retry: 'after a probe answers, not on a guess', named: true };
  return { code: 'unrecognised', meaning: 'the door refused in words this file does not know, and named no code', clears: 'nothing is known: keep the raw text and probe before spending again', retry: 'after a probe answers, not on a guess', named: false };
}

/* A cap is only as useful as the moment it clears. A refusal that names a reset is worth keeping; one that
   does not must SAY it does not, because "clears on when that product's cap resets" reads as if the reader
   knows when, and a cap with no stated reset is the kind that silently eats a week (main, 2026-12-30).
   The three shapes a door uses, in the order they are trusted: an ISO instant, an epoch-seconds field, and
   a Retry-After header in seconds. Anything else returns null and the sentence says so in words. */
export function resetFrom(text) {
  const s = String(text == null ? '' : text);
  const iso = s.match(/\b(20\d\d-\d\d-\d\dT\d\d:\d\d(?::\d\d)?Z)\b/);
  if (iso) return iso[1];
  const epoch = s.match(/["']?(?:reset|resets_at|reset_at|retry_after)["']?\s*[:=]\s*["']?(\d{9,12})/i);
  if (epoch) return new Date(Number(epoch[1]) * 1000).toISOString();
  const secs = s.match(/retry-after:\s*(\d+)/i);
  if (secs) return 'in ' + secs[1] + 's';
  return null;
}

/* One sentence, used by every filler, so a run's log says which of the four it was and what would clear it. */
export function refusalSentence(text) {
  const c = classifyRefusal(text);
  const reset = resetFrom(text);
  /* The codes that do not clear today are the ones where a missing reset costs a week of budget: name the
     instant when the door named one, and say plainly when it did not. */
  const doesNotClearToday = c.code === 'product_cap_reached' || c.code === 'account_quota' || c.code === 'pool_cooling';
  const when = reset ? '; resets ' + reset : (doesNotClearToday ? '; cap reached, reset not stated' : '');
  return 'refused (' + c.code + '): ' + c.meaning + '; clears on ' + c.clears + when + ' - retry ' + c.retry;
}

if (process.argv[1] && /door-refusal\.mjs$/.test(process.argv[1]) && process.argv.includes('--selftest')) {
  const cases = [
    ['http 429 pool_cooling', 'pool_cooling'],
    ['http 429 account_quota', 'account_quota'],
    ['cloudflare 4006: the account is out of neurons', 'account_quota'],
    ['http 429 rate_limited', 'rate_limited'],
    ['http 429 product_cap_reached', 'product_cap_reached'],
    ['http 429', 'http_429'],
    ['http 429 daily_cap_reached', 'daily_cap_reached'],
    ['http 429 {"code":"something_new_cap"}', 'something_new_cap'],
    ['http 429 {"rejected":"unsupported_language"}', 'unsupported_language'],
    ['http 403', 'http_429'],
    ['something else entirely', 'unrecognised'],
  ];
  let bad = 0;
  for (const [text, want] of cases) {
    const got = classifyRefusal(text);
    const ok = got.code === want;
    console.log((ok ? '  ok   ' : 'FAIL ') + JSON.stringify(text) + ' -> ' + got.code + (ok ? '' : ' (expected ' + want + ')'));
    if (!ok) bad++;
  }
  /* The sentence has to carry the cause and the clearing condition, or it is the sentence this replaces. */
  const s = refusalSentence('http 429 rate_limited');
  const carries = /rate_limited/.test(s) && /rate limiter/.test(s) && /longer gap/.test(s) && /not the pool window/.test(s);
  console.log((carries ? '  ok   ' : 'FAIL ') + 'the sentence names the cause and what clears it: ' + s);
  if (!carries) bad++;
  /* A cap that names its reset must print it; a cap that names none must say so, not imply one is known. */
  const named = refusalSentence('http 429 product_cap_reached resets_at 2027-01-01T00:00:00Z');
  const namedOk = /resets 2027-01-01T00:00:00Z/.test(named);
  console.log((namedOk ? '  ok   ' : 'FAIL ') + 'a cap that names its reset prints it: ' + named);
  if (!namedOk) bad++;
  const silent = refusalSentence('http 429 product_cap_reached');
  const silentOk = /cap reached, reset not stated/.test(silent);
  console.log((silentOk ? '  ok   ' : 'FAIL ') + 'a cap that names no reset says so in words: ' + silent);
  if (!silentOk) bad++;
  const epoch = refusalSentence('http 429 account_quota {"resets_at": 1798761600}');
  const epochOk = /resets 2027-01-01T00:00:00\.000Z/.test(epoch);
  console.log((epochOk ? '  ok   ' : 'FAIL ') + 'an epoch-seconds reset is read as an instant: ' + epoch);
  if (!epochOk) bad++;
  if (bad) { console.log(bad + ' case(s) failed'); process.exit(1); }
  console.log('self-check passed: the four refusal codes are told apart, an unknown one is not dressed as a known one, and the sentence names the cause and the clearing condition');
  process.exit(0);
}
