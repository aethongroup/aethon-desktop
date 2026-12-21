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

That is the account's daily Workers AI allocation, not this worker's caps (its own answers are
`daily_cap_reached` and `rate_limited`). While it stands, nothing reaches a model through this door at
all - so a fill night cannot run, and an i18n drift gate that is red because cells are stale is red for
this reason rather than because the fill is broken. Read this before reading any such red as a defect.
