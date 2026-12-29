# tools/ci/ai-day-total.jsonl - a MID-MORNING READING of a day, not its total

Read the name as it was meant, not as it reads: every line here is taken between about 11:39Z and 11:53Z of
the day it names and is never revised, so it is a FLOOR. Measured 2026-12-29 from the file's own stamps -
25th 11:45:06Z, 26th 11:39:19Z, 27th 11:45:07Z, 28th 11:53:26Z - against the analytics, which show 456 calls
at 17:00Z on the 28th: spend that happened after the line was written and is therefore not in it. The
11,710-neuron hour of 29 Dec never appeared here at all, and a file called "day total" is why nobody looked.

WHAT A DAY COST IS IN THE OTHER FILE. tools/ci/ai-day-cost.jsonl carries one line per day that is over,
written the next morning at the same 11:17Z run (the schedule stays where it is: that hour is outside the
window where the Workers AI door is shut). Its lines carry `kind: "closed"` and `means: "the day is over:
this is what it cost"`; the lines here carry `kind: "reading"` and `means: "a floor: the day was still
running when this was read"`. Two files rather than one, because a consumer that wants what a day cost
should not have to filter a file whose other lines are partial readings - that filter is exactly the step
that got skipped.

The file is the account's own count of Workers AI spend, one JSON object per line, written by
`.github/workflows/ai-day-total.yml` (daily at 01:17 UTC, plus a dispatch with a `day` input for a day that was
missed). `tools/release/ai-day-total.mjs` is the only writer; it reads `aiInferenceAdaptiveGroups` for the day.

JSONL cannot carry a header comment, so the conventions live here. They are not decoration: two of them are
mistakes that already reached other lanes.

## The conventions

1. **The last line for a day is the day's total.** A read taken while the day is still running is partial: it is
   true when it is taken and wrong as a daily total. Consumers take the last line for the day - never the first,
   never a sum, never the highest.
2. **A zero is a read, not an absence.** On 2026-12-18 the file carried three lines for that day, two of them
   `totalNeurons: 0` with 43 and 64 calls. Zero neurons with calls recorded is what an early read of a running day
   looks like; it does not mean nothing was spent.
3. **The number is list-price equivalent, not what is left of the allocation.** It counts refused work too, so it
   can exceed the 10,000-neuron free allowance. Measured 2026-12-20: 12,693.2 for a day that was still running.
4. **This total and the free allocation are different quantities, and neither is a denominator for the other.**
   The allocation is Cloudflare's own unit, capped at 10,000 a day; this line is the analytics total, which is
   list-price equivalent and counts refused work. Measured 2026-12-21: a refusal (4006) arrived while the day's
   own count stood at 5,691, and the account has recorded 76,392 in a day with no refusal. So a line here can be
   five times the cap without a refusal, and a refusal can land at half of it. Do not print this number beside
   "of 10,000" as if one measured the other, and do not use either to predict when the next refusal comes: the
   only boundary evidence we can read is a call that answers after one that refused.
5. **A day with no line is a day nobody read.** Nothing is inferred for it. The dispatch exists so a missed day can
   be read later; that is the only way a lost day is recovered, and it is a read, not a reconstruction.

## The mistake that made these rules

2026-12-18 read `2,605.99` at 15:24 UTC and `25,261.63` once the day had closed. The first number was true when
it was taken and wrong as a daily total, and every figure downstream of it - a budget check, a lane's booked
share, a "the day is spent" decision - was wrong by an order of magnitude. The old workflow read the day four
times and appended each read; each line was honest and the file as a whole was misleading. It now reads once a
day, after midnight UTC, and the last line is the answer.
