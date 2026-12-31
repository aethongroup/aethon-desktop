# Reading this account's Workers AI spend

The dataset exists and is readable. For a day the working belief was that the Workers AI analytics
could not be read at all, and a night went into guessing which caller was spending the account's 10,000
free neurons. That belief was wrong: `aiInferenceAdaptiveGroups` is a sibling of
`workersInvocationsAdaptive` on the same GraphQL endpoint, read with the same Workers token.

## The query

`POST https://api.cloudflare.com/client/v4/graphql`, `Authorization: Bearer <token>`,
body `{"query": "<the text below>"}`:

```graphql
query { viewer { accounts(filter:{accountTag:"958e5017e0e74e6858938ea978382ae9"}) {
  aiInferenceAdaptiveGroups(limit:200, filter:{datetime_geq:"2026-12-11T00:00:00Z"}, orderBy:[sum_totalNeurons_DESC]) {
    dimensions { datetimeHour modelId }
    sum { totalNeurons }
    count
  }
} } }
```

- `sum.totalNeurons` is the spend. `count` is the number of model calls.
- `dimensions.datetimeHour` buckets by hour; `dimensions.modelId` names the model.
- Ordering must be a value that exists: `sum_totalNeurons_DESC` works,
  `dimensions_datetimeHour_ASC` is rejected with "unknown enum value".

Run it with the script rather than by hand:

```
node tools/release/ai-account-spend.mjs --token-file /path/to/token [--since ISO] [--until ISO] [--script NAME] [--json]
```

There is a second, differently named tool in this directory, `ai-spend.mjs`, which books spend at the
call site from a local log using published per-token rates. The two answer different questions and
should not be confused:

- `ai-spend.mjs` answers "what did this process think it spent", from the caller's own view. It is an
  estimate, and its header records the belief that Cloudflare's dataset is not readable with this
  repo's credential.
- `ai-account-spend.mjs` answers "what did the account actually spend", from Cloudflare's own count. It
  is the authority when the two disagree, and the dataset behind it is readable - the Workers+D1 token
  reads it, and the header of `ai-spend.mjs` should be corrected on that point by whoever owns it.

The token must be able to read analytics. The Workers+D1 token works; the Workers AI inference token
returns 403 here. The script reads the token from a file only, never from the environment or a flag
value, so it cannot land in a process listing.

## Calls per request

`workersInvocationsAdaptive` gives requests per script per hour (`sum.requests`), with the same filter
shape. Dividing model calls by requests for the same hour gives strings-per-request, which is how a
worker's batching can be seen from outside:

```
2026-12-11T03:00Z  mistral-small-3.1-24b  calls=7544  requests=667  per-request=11.31
```

The division is only meaningful when the script is the only caller of that model in that hour. With
`--script`, the script prints every model in the hour, so the assumption is visible rather than implied.

## The per-product rows, and the copy of the worker that cannot write them

Attribution is done at the call site, and the contract is written down in `aethongroup/ai-spend` (its
README and `spend.js`): datum-tr takes `product` from the request body and writes one row per call to
the Analytics Engine dataset `ai_spend`. A caller that does not send it is booked with every other
unnamed caller. CORTEX names itself from 2026-12-14, in `cortex/site-src/modelpass.py`,
`untrans.py` and `untrans_missing.py`.

Measured 2026-12-14, live: `GET https://datum-tr.aethongroup.workers.dev/spend` answers 405
`{"error":"method_not_allowed","use":"POST /spend"}`, so the deployed worker serves that route. The
copy in this tree, `tools/translation-worker/worker.js`, has no `/spend` route and does not read
`product` - its own 404 lists three paths and `/spend` is not one of them - and
`translation-worker-deploy.yml` publishes that file to datum-tr on any push under
`tools/translation-worker/**`. A deploy from this tree therefore stops the rows: every product's
translation keeps working, the spend becomes unattributable again, and nothing goes red to say so. The
live script has to be in this tree byte for byte before that deploy happens.

## The limit, which is a design rule

This cannot name a caller. Model calls carry no user agent, no IP, no script. Per-caller identity comes
from one place only: a worker that writes its own Analytics Engine datapoint. `datum-tr` does (dataset
`tr_requests`, blobs for route, user agent, country, ASN, colo, IP), and that is how its callers were
named. `aethon-translate` did not, which is why the account's largest AI cost had to be found by
dividing request counts against source instead of by reading a log line.

So: a worker whose callers matter needs its AE binding before the question is asked, not after.

## What the numbers said (2026-12-10 UTC day)

| model | calls | neurons | neurons/call |
| --- | --- | --- | --- |
| llama-3.3-70b-instruct-fp8-fast | 14,677 | 69,935 | 4.8 |
| m2m100-1.2b | 19,036 | 6,238 | 0.33 |
| llama-3.2-11b-vision-instruct | 9 | 206 | 23 |
| llama-3.1-8b variants | 7 | 12 | - |

About 76,400 neurons against a 10,000 free allocation, 7.6x over, and the peak hour alone (15:00Z,
4,350 calls) was 24,784 neurons: a fill run can spend a day's allocation in one hour. The next day the
same read named a different top consumer, `mistral-small-3.1-24b` at 7,544 calls and 24,859 neurons in
the 03:00Z hour, from a second translation worker.

The 15x gap between the 70b route and m2m100 for the same short UI strings is the reason route choice
belongs at a call site that someone can see, not inside a default.

## Two translation services

`datum-tr` and `aethon-translate` are different workers, not one under two names: created 2026-12-06 and
2026-12-07, different bodies (32,553 vs 185,937 bytes), different compatibility dates, different
surfaces (datum-tr answers `GET /health`, `POST /translate`, `POST /translate-instruct`;
aethon-translate answers POST only), and different models (m2m100 plus llama instruct vs
mistral-small-24b alone). Only datum-tr is instrumented. `aethon-translate` is being retired after its
last caller moves; confirm its request count is zero in `workersInvocationsAdaptive` before deleting it,
because a worker that answers no requests is the only evidence that nothing still depends on it.

## The door attributes spend; it does not authenticate

Measured 2026-12-21 against the live worker, with synthetic callers on the cheapest possible request
(`POST /translate`, one string, en->de):

| caller | answer | reached a model? |
| --- | --- | --- |
| no `User-Agent` | 403 `unlabelled_caller` | no - and no row in `ai_spend` |
| a random `User-Agent` (`Mozilla/5.0 ...`) | 403 `unlabelled_caller` | no - and no row in `ai_spend` |
| `User-Agent: aethon-i18n-second-read/1.0`, copied from a shipped client | 200, then Cloudflare's own refusal | **yes** - the call left the worker |
| `x-aethon-product: prism` with a curl UA | 200, then Cloudflare's own refusal | yes, by design |

So the check in `callerIsIdentified` is a regular expression over headers the caller controls. It keeps
the obviously unlabelled out, and it is attribution rather than access control: anyone who copies a
`User-Agent` out of a shipped binary spends our neurons under a family name. Nothing distributed in an
app can carry a secret, so narrowing the regex cannot turn this into authentication - the only
non-copyable options are a per-install credential (revocable, still extractable) or server-side
attestation, and both are more work than a door whose job is to say who spent what is worth.

One thing that must change: **a refusal writes nothing.** The refusal path in `chargeOrRefuse` returns the
403 and calls no data point and no `console.log`, and `spendPoint` only fires for a real call with neurons
above zero. A refused request therefore exists only in the response to that caller - the same shape as a
`staleAfter` nobody reads. A refusal should record itself (time, reason, the UA or header as received,
the route, no body) so a spike in refusals is a number rather than a silence. The source lives in
`aethongroup/prism`; this repository keeps the deploy.

## Workers AI is refusing every call: 4006 account quota (2026-12-21)

Both callers above that passed the door were refused by Cloudflare itself:

    "rejected": "account_quota", "source": "cloudflare", "code": 4006,
    "message": "Cloudflare refused this call: Workers AI error 4006..."

That is the account's daily Workers AI allocation, not this worker's own caps.

The list of the door's own words lives in ONE place, `tools/release/door-refusal.mjs`, which both fillers
import and whose self-test proves each branch. This document does not restate that list. It did until
2026-12-31, when it named two codes and a run was refused with a third (`product_cap_reached`) that the
document did not carry - so a reader holding a refusal had to research a word the fleet's own classifier
already knew. A second list of the door's words is a list that will disagree with the first. While it stands, nothing reaches a model through this door at
all - so a fill night cannot run, and an i18n drift gate that is red because cells are stale is red for
this reason rather than because the fill is broken. Read this before reading any such red as a defect.

## 2026-12-23 - the door's refusals are Cloudflare's rate limit, not the model's allowance

Measured, not inferred. Three probes through `tools/release/nur-probe.mjs` tonight:

| time (Z) | answer | served counter |
| --- | --- | --- |
| 17:03:58 | PROBE_OK, a cell served | - |
| 20:03:56 | 429, HTML body | 34,022.027 |
| 21:20:44 | 429, HTML body | 34,022.027 |
| 21:21:17 | 429, HTML body | 34,022.027 |

The body says it in its own words: "This website has been temporarily rate limited | datum-tr.aethongroup.workers.dev |
Cloudflare", with `cf-ray: ...-PDX` and `server: cloudflare`. So the wall is the Worker's own edge rate limit, not the
Workers AI allowance and not the account_quota/4006 answer the door gave earlier in the day. Two different mechanisms,
and only the second is about the pool.

### The counter test that could never fire

An earlier note here proposed settling burst-vs-pool by reading `neurons_served_today` at a refusal and again an hour
later: same value means a burst limit, a fall means a pool draining. That test cannot fire. The field is a CUMULATIVE
DAILY TOTAL - it rises or it resets at the UTC day boundary, and it never falls, so "if it fell" describes something
the definition forbids. The two identical readings above (34,022.027, 77 minutes apart) say one narrow thing: nothing
was served in between. They say nothing about burst versus pool.

The test that can fire is the day boundary: probe shortly after 00:00Z. If the door serves again with the counter
reset, the refusal was a daily allowance; if it still refuses with a fresh counter, it is the edge limit (or a blocked
key), and the ration question changes shape entirely. A probe is scheduled for 00:10Z on 2026-12-24 for exactly that.

`nur-probe.mjs` now records the refusal's headers (`cf-ray`, `cf-mitigated`, `retry-after`, `x-ratelimit*`, `server`,
`content-type`) and the body's own text, so the next refusal is read rather than guessed.

### Is the edge limit our own traffic? (23 Dec, after the 429 was read)

The question worth chasing: an edge rate limit on a single Worker is what a request storm leaves behind, and
datum-tr's worker (`datum-tr.aethongroup.workers.dev`, cf-ray `a6ea6a4308fcd0a0-PDX`) is the one refusing.

What is measured here: the refusal is Cloudflare's, on that host, from 20:03Z onward, while the same door served
cells all afternoon until 17:03Z. Nothing else about the cause is in this ledger, and two things that would settle it
are not readable from here:
- no per-worker request counts for 23 Dec (the Worker's own analytics are not in this repo);
- this repository's own run list shows no storm today - the busiest workflow on 2026-12-23 has 8 runs, and the
  download-feed workflow has 3. So if a 106-run / 39,795-request spike exists, it is not visible in this repo's runs.

PROVENANCE OF THE STORM NUMBERS. The 106 runs and 39,795 requests come from the aethon-dl lane's own report earlier
on 23 Dec, not from anything this repository's runs can show - which is why the run list above is empty of a storm and
why this note does not adopt the numbers as a measurement. Recorded as: correlation reported by the aethon-dl lane,
not reproducible from this repository's runs, consistent with an edge rate limit first seen at 20:03Z. To make it
firm, that lane has to hand over its own evidence (its request counts with their window) and the numbers go in with
that provenance attached.

What that means, stated plainly rather than inferred: the correlation with a download-traffic spike is plausible and
unproven. If it is ours, the wall is our own spend, the fix is in aethon-dl's request volume and not in the AI ration,
and a UTC-day reset will NOT lift it - an edge rate limit decays with quiet, not with a clock. If it is not ours, the
same conclusion holds for a different reason: the door is being throttled by something outside the model, and the
ration is not the instrument to fix it.

Either way: stop probing between refusals. A rate-limited endpoint that keeps being asked is a rate limit that keeps
being renewed. One probe after the day boundary, and if it is still 429 the next is an hour later, never sooner. The
180-minute probe schedule was deleted for that reason on 23 Dec; the one-shot probe at 00:10Z on 24 Dec is the only
one left.

## 2026-12-27 - the refusal and the counter have never agreed, three times

The 4006 answer says the account has used its daily free allocation of 10,000 neurons. Our own count has
contradicted that every time it has been read at a refusal:

| date | the refusal | what the counter said |
| --- | --- | --- |
| 2026-12-21 | 4006 account_quota through the door | 5,691 neurons for the day |
| 2026-12-23 | 429 at the edge, 34,022.027 served | 34,022.027, 77 minutes apart, unchanged |
| 2026-12-27 | 4006 live since at least 10:10:33Z | 3,395.13 neurons, 917 calls, at 11:45:07Z (tools/ci/ai-day-total.jsonl) |

Three refusals, and the number has been wrong in the same direction every time - low when Cloudflare says the
allowance is spent, high on the day the door's own counter read 34,022 against a 10,000 allowance. Two
explanations fit, and they are not the same defect:

1. The analytics read lags the refusal by hours. Then the counter is honest and late, and a reading taken at a
   refusal describes a state that has already moved.
2. The analytics read counts a subset of what Cloudflare charges - per-model, excluding queued or cached
   calls, or only the models this account calls directly. Then the counter is not a measurement of the
   allowance at all, and no reading of it can settle a quota question.

WHAT WOULD TELL THEM APART, without spending neurons on guesses: read what the analytics endpoint actually
returns - which fields, whether it is per-model or per-account, and whether its own documentation says the
number is a subset. A field that is per-model cannot answer an account-level question, and that is a fact
about the field, not about the day.

WHAT NOT TO DO, because it was tried today and it cannot work: calling one model and then another a few
seconds later through the door. The door's breaker arms on a Cloudflare refusal for fifteen minutes and
answers locally while it is armed, so the second call reports the door's state and says nothing about the
second model. Three calls seven seconds apart are one measurement and two echoes.

## 2026-12-28 00:00Z - the reset, measured in the minute it happened

Two readings, taken together, because apart they have been read as one thing all week.

| minute (Z) | what | value |
| --- | --- | --- |
| 00:00:56 | door probe, `POST /translate`, one string, en->de, `x-aethon-product: orion-lang` | **200, translated 1** - `"Save"` -> `"Rettung"` |
| 00:0- | account read, `tools/release/ai-day-total.mjs` for the new UTC day | **COULD-NOT-RUN here**: the tool requires `--token-file` and this lane does not hold the Cloudflare token. The site lane holds it; the read belongs in their run, and until it is taken in the same minute as a probe the two numbers cannot be compared. |

So the door served again at the first minute of the UTC day, which is what a daily allocation resetting looks
like, and it is the one reading tonight that needed no interpretation. What the analytics says about the new
day is still unmeasured, and the question it was meant to settle - does it lag, or does it count a subset of
what Cloudflare charges - is therefore still open. It is not answered by the probe, and this record does not
pretend otherwise.

**10,000 neurons was never the constraint on finishing the languages, it was the constraint on finishing them
today.**

## What the cheap route can actually fill, measured on the first batch of the new day

Sixteen label-shaped cells from orion-web's absent list, through m2m100 with a round-trip prover (forward
en->xx, then xx->en, and the value is written only when the round trip reads the English it came from):

- 3 written, 13 held: 4 came back identical to the English, 2 were rejected by the door as
  `untranslated_fragment`, and 7 failed the round trip ("Close the tab" for "Close tab", "Simulated" for
  "Simulator", "No networking interface" for "No network").
- **19% of label cells survive an exact round trip.** At that rate the fleet's 23,497 English cells are not a
  night's work, and the survivors are the ones that already read the same in both directions - the least
  useful subset.
- The sentence-shaped cells are refused by the door itself, not by the prover: lucid-web's "I can't answer
  right now. I'll be back at {time}." is rejected by the instruct route with `back_translation_drift`, and
  orion-web's `ab_sub` ("The ORBIT desktop · A Product of DATUM Technology Group") with
  `untranslated_fragment` in every language tried.

## Capacity, computed from the ledger rather than bought with a day

At m2m100's recorded 0.15-1.07 neurons a call and 25 strings a call, the account can afford roughly 250,000
cells a day. At llama's 8.6 a call it can afford roughly 29,000. The route choice, not the quota, decides
whether the fleet's remaining cells are a day's work or a month's - and at a 19% exact-round-trip yield, the
real limit is the prover, not the neurons.

So the shape of the work is settled by measurement: **labels go through the cheap route, sentences go to a
person, and the expensive route is reserved for cells where a person's meaning exists to judge against.**
