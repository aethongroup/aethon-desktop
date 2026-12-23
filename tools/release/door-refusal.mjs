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
  for (const c of CAUSES) if (c.test.test(s)) return { code: c.code, meaning: c.meaning, clears: c.clears, retry: c.retry, named: c.code !== 'http_429' };
  return { code: 'unrecognised', meaning: 'the door refused in words this file does not know', clears: 'nothing is known: keep the raw text and probe before spending again', retry: 'after a probe answers, not on a guess', named: false };
}

/* One sentence, used by every filler, so a run's log says which of the four it was and what would clear it. */
export function refusalSentence(text) {
  const c = classifyRefusal(text);
  return 'refused (' + c.code + '): ' + c.meaning + '; clears on ' + c.clears + ' - retry ' + c.retry;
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
  if (bad) { console.log(bad + ' case(s) failed'); process.exit(1); }
  console.log('self-check passed: the four refusal codes are told apart, an unknown one is not dressed as a known one, and the sentence names the cause and the clearing condition');
  process.exit(0);
}
