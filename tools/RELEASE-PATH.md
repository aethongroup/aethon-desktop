# Release paths: four failures that do not look like what they are

Each of these cost a lane an hour or more, and none of them looks like its cause from the log line it prints.
They belong beside the site-gate rules because they are the same family: a check that reports a red for
something other than the thing it names sends the next person to the wrong file.

## 403 "Resource not accessible by integration" on POST /releases

Never a build defect. The token's permission is a property of the moment, not of the workflow file, so the same
step can publish at 08:05 and fail at 08:20 with an identical file. The way to tell: diff the workflow file at
the failing run's commit against the last success.

    git diff <last-success-sha> <failing-sha> -- .github/workflows/<workflow>.yml

If they are identical, stop debugging the product. The cause is above the repository - an organization policy or
a GitHub-side change - and the org endpoint that would show it (`/orgs/<org>/actions/permissions/workflow`)
answers 404 to a CI token. EON, 12 December: three failures, workflow file byte-identical to the success four
hours earlier, repository default `default_workflow_permissions: write` throughout.

## "The build id is not this tree" after a stamp was added

A build id derived from the tree's bytes cannot be stamped by adding a file to that tree: the file changes the id
the page must carry, and the deploy refuses it, correctly. Write the stamp after the derivation, in the
publisher, immediately before the upload.

CORTEX, 12 December: run 48963761256, "the page says vaf4d888, the bytes derive v44c7840", from a build.json
written one workflow step too early. The fix is in `tools/release/deploy-cortex.sh`, after
`assert-cortex-stamp.sh` and before the wrangler upload.

## A deploy that refuses over a version, when the real problem is a draft release

A failed build leaves behind an unpublished draft release for the version it was building. A later deploy of that
version refuses, because the guard will not advertise a version with no published release behind it - and its
message reads like a site/tree version mismatch, not like "a draft is in the way". So the next person debugs the
version numbers, which are fine.

Look for the draft before touching the numbers. Deleting an unpublished draft is safe precisely because it never
published and every asset in it came from a payload that will be rebuilt. LUCID, 12 December: most of a morning.

## A row that judges focus, a dialog or a chooser from one read at a fixed instant

The app's own log wins and the instrument is wrong. Al-Mahdi's camera rows said "no camera app opened" for weeks
while the app logged `filechooser capture=true`, `camera=launch` and `camera=result ok` twenty-two seconds later;
the row had read `dumpsys window` once, about eight seconds after the tap.

Poll the app's own log for the event with a deadline, use the UI read to confirm it, and print a disagreement
between the two as a disagreement rather than as the verdict. When neither arrives by the deadline, the row says
it could not see. That is the same rule as the exit codes: the instrument must be able to say it could not see,
rather than reporting what it saw once.

## "HTTP 403: API rate limit exceeded" on the attach step

The same status as the permission 403 above and the opposite handling: a rate-limit 403 carries a reset time and
is transient by definition, so retrying it is right and treating it as a permission problem loses a good build.
LUCID's Android build on 12 December passed every package check - versionName 1.10.21, versionCode 20021, signed
v1 and v2 - and died at the attach step on this. The site lane found the same bucket being spent from the other
end, by the release feed generator.

`tools/release/publish-release-asset.sh` now distinguishes them on the response body: `rate limit`, `secondary
rate` and `abuse detection` are retried with exponential backoff and jitter (jitter because a shared token's
bucket is shared - several lanes retrying in lockstep is a herd); `Resource not accessible by integration` is
refused immediately, with a sentence saying a permission 403 is permanent and pointing at the workflow-file diff
above. Both paths are in its self-test, which counts attempts as well as exit codes.

The rule: distinguish a 403 by what it says, never by its status alone.

## "The tree derives X and the carriers say Y" after a stamp

The build id is derived from the tree's bytes, and version.json's version label is one of those bytes. The
label is therefore an input to the id and also a document the stamp writes, and the two orders are not
interchangeable. Deriving before the label is written gives an id the stamped tree does not reproduce:
LUCID's tree derived ve5c8729 while the label still said 1.10.122 and vfa9d58a once it said 1.10.123, on
2026-12-22, and stamping the first would have shipped an id in every carrier that the bytes contradict.

The order is: bump the package's version, write the label from it, derive the id, stamp the carriers, and
derive again. `tools/release/stamp-id.mjs` runs those five steps and refuses on any of them being out of
order - including the last one, which is the only check that can see the circularity from inside a cut:

    node tools/release/stamp-id.mjs --product lucid --dir lucid-web \
      --stamp 'node tools/release/lucid-stamp.mjs --dir lucid-web --build {build}'

Every tree with a version.json has this shape, so a product's cut should call this rather than its own
stamper directly. A stamp that leaves the carriers naming an id the tree cannot reproduce is the one
commit that makes the next gate red for a reason that looks like a gate problem.
