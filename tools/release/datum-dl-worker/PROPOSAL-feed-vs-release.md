# Proposal: /version when the feed is older than the release it would serve

> **Correction, 11 December 2026, before any code was written.** This proposal rests on the premise
> that `/version` answers from `versions.json`. It does not. `releases()` fetches
> `api.github.com/repos/<repo>/releases` and caches the list at the edge for 60 s, and `?refresh=1`
> bypasses that cache and re-reads the list; `versions.json` appears nowhere in the worker. So there
> is no "feed is older than the release" window on this route at all. What remains true and useful
> below is the fallback question: what the route answers when the releases API cannot be read. That
> part is not hypothetical - a 403 became a 502 on the route-family test on 11 December - and the
> worker already keeps a last-known-good cache that answers with `x-dl-stale: 1`. Read the rest of
> this document with the premise struck out; the timestamps-versus-version-order argument below is
> about a comparison this route never makes.

Status: proposal, not code. Written 2026-12-11 after the router's `url` field moved to the release
asset. Owner to be decided: this is a change to a live route, and it touches a file another lane
reads (tools/release/derive-downloads.mjs builds the feed's own rows).

## The window this closes

`/version/<product>/<os>` answers from `versions.json`, the feed the generator publishes. It does not
read GitHub releases. So a release can be public while nobody is offered it until a regeneration
lands, and `?refresh=1` re-reads `versions.json` rather than the release list. The window is the time
between "the release exists" and "the feed names it".

The EON lane is closing that window at the source by making the publish trigger the feed regeneration
as a required step. This proposal is the second line: what the route does when it is asked during a
window that should not exist but does.

## What "older than the release it would serve" means, precisely

Two comparisons are available and they are not the same question.

**Timestamps** (`versions.json` generated_at against the newest release's published_at) answer "which
is newer by the clock". **Version order** (the router's own family and prefix rules, the same ones
`resolve` uses) answers "which is newer by version". They disagree in exactly the cases worth
worrying about:

- a regeneration that runs *after* a release but was built from an older tree, so the feed is newer by
  clock and older by content;
- a release published with a lower version number than one already in the feed (a rollback), where
  the clock says newer and the version says backwards;
- a hotfix published after a higher-numbered release, where the version order and the intent differ.

So the comparison this route should make is **version order inside the row's own family**, not time:
the feed is stale for a row when the releases API lists a tag in that row's family that the router's
existing ordering would prefer over the feed's tag, **and** that release carries the file the row
names. The second half matters: a newer tag that does not carry the file cannot serve the row, and
answering it would trade a stale row for a broken one.

Timestamps stay out of the decision. They can be written into the response for a reader, but nothing
should be chosen by them.

## What the route answers while it cannot read the releases API

Today a 403 from the releases API becomes a 502 on the route-family test, which is how the quota
window showed up as a router fault. That is the wrong answer for a route whose whole job is to hand a
client a file that exists.

The rule I would write:

- releases read succeeded and agrees with the feed: answer the feed row, `x-dl-source: release`.
- releases read succeeded and names a newer tag with the file: answer that row, `x-dl-source: release`.
- releases read failed for any reason (403, timeout, malformed body): answer the **feed row**,
  `x-dl-source: feed`, `x-dl-checked: none`. A stale-but-real row is what a client can act on.
- the feed itself cannot be read: 502. That is the only case where there is nothing real to serve.

A person would rather get yesterday's row than an error, and the header says which they got so a
later reader can tell the two apart without a log.

## Cache and analytics

**Cache.** One entry per `(product, os)`, and the entry carries which source answered and when it was
checked. TTL 60 s for a release-sourced row, 300 s for a feed-only row: a release-triggered change
should be visible within a minute, and a row that could not be checked should not be re-asking GitHub
every request. The cache key must not change with the source, or the two answers would live in
separate entries and the edge would serve whichever it found first.

**Analytics.** `countRequest` already writes the route in blob1 and leaves blob8/blob9 for ASN and
colo. The source belongs in a blob of its own, so the question "how often does this route need GitHub
at all" becomes answerable from the dataset rather than argued about. The sampling rule stands: served
routes are written one in fifty, unmatched paths every time, so any number from this dataset is an
estimate and has to be quoted as one.

**Subrequest budget.** `/version/<product>` asks about seven platforms in one request; each releases
read is a subrequest, and the memo pattern in the worker exists because seven separate feed reads put
a request over Cloudflare's ceiling. The releases read must go through the same memo, one per
(repo, prefix) per request, and a failed read must not be retried inside the request.

## What this does not fix

It does not make the feed generate faster. It removes the window in which a public release is
invisible, and it stops a quota outage from reading as a router fault. The generator trigger is still
the real fix, and it belongs to the lane that owns the publish step.

## How it would be proved before it ships

1. A stub feed that names an older tag and a stub releases API that lists a newer one carrying the
   file: the route answers the newer row with `x-dl-source: release`.
2. The same feed with the releases API answering 403: the route answers the feed row with
   `x-dl-source: feed` and **does not** answer 502.
3. The same feed with a newer tag that does **not** carry the file: the route keeps the feed row and
   says so, rather than offering a tag it cannot serve.
4. A rollback shape (feed names 1.10.15, releases list 1.10.14 as newer by clock): the route keeps
   the feed row, because version order says the feed is not stale.
5. The existing route-family and subrequest-budget tests still pass unchanged.
