# The ship order: pack -> deploy the site -> build the legs -> publish the release

Written 2026-12-24, after two deadlocks in one day that each looked like a broken gate and were
both an ordering mistake. Read this before dispatching anything for a product that ships a page
and an installer from the same number.

## The order

1. **Pack the payload** from the tree you are releasing (`release-payload.yml`). The pack no longer
   needs the site to be serving that version: a product that declares
   `payload_from_run_tree` in `tools/release/products.json` is packed from the dispatched sha's own
   tree, and the site's version is printed as information. The pack prints the sha it was
   dispatched for, the version read out of the tree it packed, and that tree's build id; the tag's
   build segment is that same build id, so a payload's name describes its own bytes.
2. **Deploy the site** (`lucid-web-deploy.yml` and siblings). Its gate refuses to serve a version
   with no published build behind it, and the payload from step 1 satisfies it.
3. **Build the legs** (windows, linux, android) on that payload. Each leg refuses when the payload's
   web build is not what the site serves - so the site must be live on that build first. This is
   the step that fails if you build before deploying, and its refusal names both numbers.
4. **Publish the release** (`annotate-platforms.sh`, then `promote-release.sh`, declaring any
   platform that could not be built and why). The feed follows the published release.

## Why this order and not the old one

Until 2026-12-24 the chain ran deploy, then payload, then APK. That worked only while the site
deploy gate was informational. Once the site refused to advertise a version nobody could download,
the old order deadlocked: the site would not deploy without a published payload, and the pack would
not pack without the site having deployed first.

## The seam to watch for

**Two gates that each want the other to go first.** This has now happened twice in one day, at two
different layers:

- site deploy wanted a published payload, and the pack wanted the site to be serving the new
  version first (fixed by packing the run's tree: `payload_from_run_tree`);
- the build legs wanted the site to be serving the payload's web build, while the deploy gate wanted
  a published build first (fixed by this order: the payload publishes first and satisfies the deploy
  gate, the site then serves the payload's build, and the legs follow).

The shape to recognise: two checks, each individually correct, whose preconditions cannot both hold.
When you meet it, do not weaken a check to break the tie. Ask which of the two dependencies is
actually wrong - usually one of them is asking about something it does not need - and remove that
one, then write the resulting order here.

## One entry point, and what it cannot do yet

`tools/release/chain-run.sh` is this order written once instead of pressed four times. It takes a product and a
version, dispatches the legs in the order above, waits for each conclusion, and then asks whether the leg did
the thing - because a run that concluded success is the client's word:

- a leg that refuses is named with its job, its step and the sentence it refused with;
- a dispatch that returns success and starts no run is COULD-NOT-RUN, not a start;
- a leg that goes green and leaves no asset on the release, or a gate that reports success while the release
  is still a draft, is a refusal: a draft is invisible to the feed, so "published" and "served" are not the
  same sentence.

`tools/release/chain-run.test.sh` plays a fake gh through five worlds - all green, no run started, a leg that
refuses, a green leg with no asset, a gate that leaves a draft - and then plants two faults in the script to
watch the fixture say no.

**What it cannot do from CI today.** The chain dispatches with `gh workflow run`, and a run can only be created
by a token that is allowed to dispatch. The repository's built-in `GITHUB_TOKEN` cannot create a new workflow
run from a dispatch event, and the fine-grained `RELEASE_TOKEN` was measured on 2027-01-01 as unable to
dispatch at all. So the entry point runs today from a shell holding a token that can dispatch; making it run
inside CI with no hand press means the legs become reusable workflows (`workflow_call`, as
`release-payload.yml` already is) and the entry point calls them instead of dispatching them. That is the next
cut, and it is the one that makes "no hand dispatch at all" true rather than nearly true.

## The chain was born broken, and how it was caught

5f99d320 made the four legs callable and put a bare `workflow_call:` immediately above the real block in every
one of them. GitHub refuses a file that carries a key twice before it schedules anything, so each leg's runs
after that point had zero jobs and said only "no jobs were run" - a leg that cannot start, reported as a leg
that did not start.

`chain-callable.test.sh`, the check written to prove the legs were still callable, reported all four OK on that
tree. It read them with `yaml.safe_load`, which keeps the last duplicate and returns a mapping that looks
perfect, so the check asked "does this parse?" when the question is "will GitHub run this?". Its loader now
refuses a repeated key and names its line, and `.github/workflows/chain-callable.yml` runs it whenever one of
the files it reads changes, planting the same duplicate into a copy first so the refusal is seen before the tree
is judged.

The duplicate was also caught at 17:46 by the repo-wide lint in hygiene-checks - step "No workflow file carries
the same key twice" failed on that push and named all four files - and the tree stayed broken anyway, because
that workflow is red on every push for other reasons and a red lane gets no reader. Two lessons worth more than
the four deleted lines: a check nobody wires up is a comment, and a correct check inside a permanently red
workflow is a comment with a log.
