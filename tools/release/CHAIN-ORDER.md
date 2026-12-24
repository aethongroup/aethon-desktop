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
