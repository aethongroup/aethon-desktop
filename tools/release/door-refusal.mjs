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

/* THE REOPEN FLOOR IS ABOVE THE OBSERVATION, NOT AT IT. We watched it clear inside 90 minutes; re-permitting at 90
   would, about half the time, re-permit a door that has not opened yet, and the retry then burns the window it was
   waiting for. 120 is a floor chosen against a single observation, and it doubles on each further refusal so a short
   window cannot become a hammer. */
export const PRODUCT_CAP_REOPEN_MINUTES = 120;
export const PRODUCT_CAP_MAX_ATTEMPTS = 2;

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
    code: 'product_cap_reached',
    test: /product_cap/i,
    meaning: "this product's own cap is reached, which is not the account's allocation",
    /* MEASURED ONCE, AND THE SENTENCE SAYS SO. 2026-12-31: a fill was refused at 08:09Z and a single probe with
       the same body shape answered http 200 at 09:43:43Z, so the window was under 90 minutes. One observation is a
       hypothesis with a date attached, not a property of the door: if the next refusal clears in 40 minutes or
       takes five hours, this number is updated and this comment is updated with it. Until then it is what we saw. */
    clears: 'a short window - measured once on 2026-12-31: refused 08:09Z, answered 200 at 09:43:43Z, so under 90 minutes; one observation, dated, and not defended if a later one disagrees',
    retry: 'after the reopen window below, with the wait doubling on each further refusal',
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
  for (const c of CAUSES) if (c.test.test(s)) return { code: c.code, meaning: c.meaning, clears: c.clears, retry: c.retry, named: c.code !== 'http_429' };
  return { code: 'unrecognised', meaning: 'the door refused in words this file does not know', clears: 'nothing is known: keep the raw text and probe before spending again', retry: 'after a probe answers, not on a guess', named: false };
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
/* THE CLEARING CONDITION, WITHOUT THE WHOLE SENTENCE. A run that stops needs to tell the reader which of the two
   fates a cell has - waits for a reset, or was never asked - and "the door was busy" is neither of them. */
export function clearsFor(text) {
  const c = classifyRefusal(text);
  return c && c.clears ? c.clears : 'nothing is known about this one';
}

export function refusalSentence(text) {
  const c = classifyRefusal(text);
  const reset = resetFrom(text);
  /* The codes that do not clear today are the ones where a missing reset costs a week of budget: name the
     instant when the door named one, and say plainly when it did not. */
  /* product_cap_reached IS NOT ONE OF THESE. It was, until 2026-12-31, and the record then held a refusal that had
     measurably ended - the door answered a probe ninety minutes later - while the preflight refused every run for
     the rest of the UTC day. A code belongs here only when something observed says it does not clear inside the day;
     for the account codes and the pool breaker that is still true, and for this one it is now known to be false. */
  const doesNotClearToday = c.code === 'account_quota' || c.code === 'pool_cooling';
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
  /* A CAP THAT NAMES NO RESET MUST STILL SAY WHAT CLEARS IT, AND MUST SAY THE NUMBER WAS MEASURED RATHER THAN KNOWN.
     The old case asserted the words "reset not stated" - true, and useless: it told a reader the door had said
     nothing, and told them nothing about when to come back, so a run that had measurably ended was refused for the
     rest of the UTC day. */
  const silent = refusalSentence('http 429 product_cap_reached');
  const silentOk = /measured once on 2026-12-31/.test(silent) && !/does not clear until the day turns/.test(silent);
  console.log((silentOk ? '  ok   ' : 'FAIL ') + 'a cap that names no reset says what will clear it, and that the window was measured once: ' + silent);
  if (!silentOk) bad++;
  const epoch = refusalSentence('http 429 account_quota {"resets_at": 1798761600}');
  const epochOk = /resets 2027-01-01T00:00:00\.000Z/.test(epoch);
  console.log((epochOk ? '  ok   ' : 'FAIL ') + 'an epoch-seconds reset is read as an instant: ' + epoch);
  if (!epochOk) bad++;
  if (bad) { console.log(bad + ' case(s) failed'); process.exit(1); }
  console.log('self-check passed: the four refusal codes are told apart, an unknown one is not dressed as a known one, and the sentence names the cause and the clearing condition');
  process.exit(0);
}
