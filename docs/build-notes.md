# Build notes

Failures that looked like something else, and what the thing actually was.

**A proof run on one platform is half a proof.** When a workflow has a Windows job, the Windows job is
the one that tells you whether a path works, and it has to be green before the cut. Every script in the
fleet that hands a path from a shell line to `python3`, `node` or `pwsh` is one Windows runner away from
failing on a file that was written successfully; see the last entry here for the worked case (EON, 9 Dec).

## Agreement is not ordering: three checks agreeing on a version says nothing about whether it is the newest

Symptom, 2026-12-09: the install page and every download route served EON desktop 1.11.9 for windows,
linux and linux-deb from 14:26, while mac served 1.12.11. Nothing was mislabelled. The page had verified
1.11.9 against the file it actually served, the feed named 1.11.9, and the router answered 1.11.9: three
things agreeing three ways, all of them on a build that was behind.

What it was: the feed picks, for each product and platform, the release published last. `eon-desktop-v1.11.9`
was published at 12:21:16Z, three hours after `eon-desktop-v1.12.11` at 09:07:35Z, so publish time put the
older build on top. The 1.12.11 release's own verification had failed ten minutes earlier - "the linux
routes still do not offer 1.12.11" - because it waited ten minutes for a feed that regenerates on a
fifteen-minute clock. That check could not pass, so its red meant nothing and nobody read it.

The sentence to keep: **three things agreeing on a version says nothing about whether that version is the
newest.** Agreement is not ordering, exactly as a push is not a change and a single run is not a
measurement.

What now catches it, in three places:

- `tools/release/derive-downloads.mjs` compares every row it would publish against the deployed feed and
  never moves a row backwards: the previous numbers are kept and a `regression` field names the release
  that was skipped. A tag whose size or sha256 changed under the same name is fatal, because it
  invalidates every recorded hash pointing at it. Comparison is numeric, segment by segment, and a hash
  tag is recorded as `unparsed` rather than guessed - a hash has no order.
- `tools/release/wait-for-route.sh` waits for a feed *generation* at or after the release's publish time,
  read from the feed's own `generated` field, instead of waiting a fixed ten minutes for a fifteen-minute
  clock. Its failure names the generation it waited for and the newest one it saw.
- `workflow-hygiene` runs the generator's `--self-test`, which replays this exact shape: a lower version
  published later must not win.

## A queued macOS job that dies at 15 minutes is a label no runner carries

Symptom: the mac job sits in `queued` with `runner_name` empty and zero steps, then dies at exactly
15 minutes. It looks like capacity, a quota, or a transient. It is none of those.

What it was, on 2026-12-07: the job asked for `macos-latest`. Pinning the job to a concrete image
(`macos-15-intel`) got a runner on the first dispatch, eight steps in, while `macos-latest` had failed the
same way twice in a row. `macos-14` also came back with zero steps in the same minute.

How to tell the two apart:

- `runner_name` empty and zero steps, ending at the queue timeout: no runner matched the label.
- A runner assigned, steps started, then a failure: a real build problem, read the log.

How to prove a label works before spending a build on it: dispatch and check `runner_name` and the step
count within a minute. A job that is going to queue forever has zero steps a minute in.

Rule: pin platform jobs to a concrete image. Never `-latest`, for any OS.
## A grep cannot find a URL that is assembled somewhere else

Symptom: every load of the app requested a Google Fonts stylesheet that our own CSP blocked. No literal
match for `googleapis`, `css2`, `family=` or any of the three family names existed anywhere in the deployed
bytes. The request's initiator was `about:client`, which reads like an environment artefact.

What it was, on 2026-12-07: a third-party script we load (`datumhq.pages.dev/auth-modal.v1.js`) builds the
import as a CSS string inside its own code. Grepping our files could never find it, because the string is not
in our files.

How to tell an environment artefact from a product defect: load a site that is not ours in the same browser.
Zero such requests there and one on ours means it is ours, whatever the initiator says. Then log every
request in order and read what came just before it: the offending request followed our third-party script
one line later.

Rule: a console gate catches what a source scan cannot. Keep one, and treat "no literal match" as a fact about
the scan, not about the product.

## A service worker's precache can be filled from the HTTP cache

Symptom: after a deploy the cache name advanced (`prism-static-v163` to `prism-static-v164`) while the document
the browser served was still the previous deploy's bytes. Every check that reads the server passed.

What it was: `cache.addAll()` and a plain `fetch()` inside a service worker can both be answered from the
browser's HTTP cache. The new worker installed, opened its new cache, and filled it with the old page.

Fix: `cache:'no-store'` on the precache fetches (fetch and `put` per entry, and fail the install on any non-ok
response), on the navigation fetch, and on the code fetch.

How to prove it: prime a real browser profile against the old build, swap the server underneath it, reload,
and hash the document the browser actually serves, read from inside that profile. Not a separate HTTP client:
that never touches the cache it is meant to be testing. Both directions matter - the same harness must fail on
the old worker and pass on the fixed one, or it is measuring nothing.

## A payload pins one version for every shell built from it

Symptom: a mac build died in its first step with `manifest version 1.0.68 is not the version this run was
asked to build (1.0.66)`.

What it was: the payload was built with the desktop shell's version, and mac and desktop are the same shell
tree. The workflow refuses the mismatch rather than shipping an app whose reported version is not the number
on the release.

Rule: one shell, one number, across every platform built from it. Do not give two trains separate numbers for
code that is identical - that is a thing to explain to a user forever.
## A build stamp is written by the build, never typed into the page

`<meta name="build" content="...">` exists so anyone can ask a browser which build it is actually holding and
get an answer that came from the build. That only works if the value is produced when the build is made: a
number typed into index.html drifts the first time someone bumps the service worker cache name and forgets the
meta, and then the stamp lies in exactly the situation it exists for.

So the source tree carries `<meta name="build" content="unstamped">` and `tools/release/stamp-build.mjs` copies
the tree and rewrites that one attribute from the service worker's own cache name - the same field the payload
manifest treats as the build. Deploy and package from the stamped copy, not from the source tree.

`page-integrity` enforces both halves: run on the source it fails if the stamp is anything but the placeholder,
run on a directory about to ship with `--require-stamp` it fails unless the stamp equals the cache name.

Two notes that go with the stamp:

**A stale sw.js read right after a deploy is edge lag, not a stale deploy.** Cloudflare Pages serves the new
deployment at once but a PoP can keep answering the previous copy of a file for a few seconds. Tell them apart
by reading the page as well: if index.html already carries the new build stamp while one of three sw.js reads
still returns the old cache name, the deploy landed and the edge is catching up. A genuinely stale deploy shows
the old stamp on the page too.

**Payload v121 predates the stamp.** The desktop 1.0.68 and mac 1.0.68 builds were packaged from it, so their
installers carry no `<meta name="build">`. `make-payload.mjs` now stamps every staged tree it packages, so v122
onward carry it, and the mac/desktop readback proves the stamp inside the shipped app rather than only on the
web.

## Two export builders, and only one of them renders
`prism/desk-src/app/index.html` contains two functions that build the export sheet:

- `buildXOpts(end)`, near the top of the file, right under `$("btnExport").onclick`. Legacy.
- `G.buildXOpts = function (end)`, in the section headed `4. Export as a render desk`. This is the
  render desk, and it is the sheet users actually see; it is the one the export button reaches.

A control added to the legacy function never appears on screen and nothing errors, so the page looks
healthy while the feature is invisible. How to tell which one you are editing: the legacy builder uses
`mkSel(...)`, `T(...)` and appends rows straight into `d` = `$("xdone")`; the desk uses `D.createElement`,
`T2(...)`, a `st = {fmt, q, scale}` state object and builds a `#desk` element. Never trust either read:
open the live sheet at 390 px and query `#desk` for the control you added.

Same file, second trap: two `fmtT` definitions live in different scopes (one formats seconds, one
formats timestamps) and neither is reachable from the desk. A sheet control that calls `fmtT` throws
inside `buildXOpts` and takes the rest of the sheet with it - v173 shipped a sheet with no Export button
that way. Anything the sheet formats must format itself locally.

v172 and v173 briefly carried the split section in the wrong builder; v175 is the single correct copy.

## Reading a file out of an asar: a wrong offset gives a wrong hash, not an error
Checking what an installer actually carries means reading `app.asar` directly. The asar layout is four
uint32s, then the header JSON, then the file data. The data does not start at `16 + headerJsonLength`:
it starts at `8 + headerPickleSize` (the uint32 at offset 4), which is 4 bytes further on than the naive
read. Get that wrong and the slice still has the right length and still looks like HTML - it is simply
shifted, so the sha256 is wrong and plausible. Nothing throws.

v194's installers were first checked with the naive offset and produced a hash that matched nothing,
which reads like "the build is wrong". The tell is the first byte: a shifted slice starts one byte into
`<!DOCTYPE`, so it begins with `0x82` instead of `<`. Anchor on the sentinel (`<!DOCTYPE html>`) before
trusting any hash from an asar, and prefer extracting with `@electron/asar` when it is available.

## Signing identity: the APK says Sentrix, the product says PRISM

PRISM Android is signed with the shared Sentrix key (CN=Sentrix, O=Aethon Group, C=EG,
SHA-256 fa3ea50ea74847ac9a012dfff90d55360c59c11c54535726c7fe74ffa3944e76). That is deliberate
for now: it is the certificate 1.0.60 onward already carries, so in-place updates keep working, and
changing it would break every installed copy. The rename to a PRISM-specific identity is a decision for
a deliberate pass, not a side effect of a build.

## A state that means "not started" must never look like "failed"

The Drive consent chain self-test passed by luck until each case was isolated. drive-auth answers a
second start with "already-running" while the first consent is still waiting, and the panel renders
that reason with the same card a real failure gets, so a case that never ran looked like a case that
failed. Each case now has its own stub servers and ports, its own Chrome profile awaited to exit, and
a pass requires that case's own authorize hit. See tools/drive-chain-selftest.js.

## A green over a file that was never there (FORGE, 9 Dec)

Three times in one day a FORGE build reported success over something absent, and each one looked
like a finished build:

1. `forge-desktop2.yml` published v1.0.18 without ever fetching a pack set. Its only inputs were
   index.html and sw.js, and `forge-desk-src/app` has no i18n directory, so the desktop shipped with
   no translations at all; the page's English fallback made it look done.
2. The Android APK (v1.0.10) carried 96 packs and neither en.json nor ar.json, so the phone could
   not switch language from the pack set even though every key it needed was in the release.
3. The desktop's app packs were missing from the artifact, which is why Arabic chrome rendered and
   the template names (Team roster, Order form, Unit converter, Video player, Saved places) stayed
   English.

What to do about it: a check that passes says what it read and the number it read it from. If the
subject of a check is absent, the check is NOT RUN (exit 78) or a failure, never a pass. When you
add an assertion, remove the thing it asserts and watch it go red before you trust it.

## A path handed from the shell to python is not the same path on Windows (EON, 9 Dec)

Symptom: the Linux job of the same workflow went green, and the Windows job died with
`FileNotFoundError: [Errno 2] No such file or directory: '/tmp/eon-live-pins.json'` two steps after a
line that had just written that exact file with `mv live-pins.json /tmp/eon-live-pins.json` and exited 0.

What it was: on a Windows runner the shell step is git-bash, whose `/tmp` is somewhere under the user's
temp directory, but `python3` is a Windows binary that reads `/tmp` as `C:\tmp`. Both halves are correct
about their own idea of `/tmp`, so the write succeeds, the read fails, and nothing in either line looks
wrong. The same trap catches anything that passes a path between a shell line and a Windows interpreter:
`python3`, `node`, `pwsh`.

What to do: keep the file inside the workspace, in a relative path both sides resolve identically
(`work/live-pins.json`, `mv live-pins.json ../live-pins.json`), and never pass `/tmp` across that
boundary. If a file must be outside the workspace, let the interpreter create and read it, or hand the
path over through an environment variable both halves set the same way.

Rule: a proof run on one platform is half a proof. When a workflow has a Windows job, the Windows job is
the one that tells you whether a path works, and it has to be green before the cut.

## A static-only Pages deploy takes the Functions with it (EON site, 9 Dec)

Symptom: the site's static files all served correctly, every check on the page passed, and
`/api/health` answered 200 - with 25,391 bytes of the app's HTML instead of JSON. Nothing looked wrong
from the outside because the app page is a valid 200 response.

What it was: `wrangler pages deploy <dir>` uploads what is in `<dir>` and, unless `functions/` sits
beside it, the deployment has no Pages Functions at all. A deploy built from a recovered static tree
therefore removed the whole API - every `/api/*` route, the federation routes and `_middleware.js` -
and the host answered each of them with the single-page fallback.

What to do: deploy the tree that carries both halves (`web/public` with `web/functions` beside it), and
gate the deploy on its own API answering as data. A site gate that checks only files and pages cannot
tell a working deploy from one that took the backend down. If a deploy ever must be static-only, say so
in the run log, because the API going away is the consequence.

Rule: every deploy gate asks the service a question only the service can answer.
## A page that displays a secret hands it straight back to whoever reads it (9 Dec)

Setting `FORGE_ORG_READ_TOKEN` on aethon-desktop went fine and then went wrong. The name was typed, the
vault filled the value, and the next step read the page to confirm the name field had taken. The read
came back with the Secret field's value in it: GitHub renders that input in the accessibility tree
unmasked, so the token was in the tool output of a page read that was only meant to check a text box.

Two rules from it:

- Read the page before a secret field is filled, never after. Confirm the secret was set with the API,
  which returns the name and the timestamp and never the value.
- GitHub's secret form encrypts the value client-side from real input events. A value written into the
  field by JavaScript leaves their encrypted field empty, the submit posts nothing, and the page simply
  redraws with no error. Fill it from the vault or type it with a real input action; a JS-set field
  looks correct and cannot be submitted.

## Accepted state: the aethon CI PAT is exposed once, and stays in use (9 Dec)

A classic PAT belonging to the aethongroup account, scopes `repo` and `workflow`, appeared in an agent
tool-output record on 2026-12-09 because of the page read above. It did not reach a message, a file, a
commit, or the web.

Decision, taken by the user's agent the same day: keep it in use and rotate it at a natural moment
rather than immediately. The reason: rotation needs a new value to go from a browser into the vault
without an agent reading it, and neither available path does that. The vault fill page cannot be opened
by an agent at all, and the clipboard-to-form path needs a typed value. Reading the value to store it
would recreate the exposure it was meant to end.

The natural moment is the account's 2FA enrolment: GitHub requires 2FA on that account by 2027-01-15,
so the user will be on that screen once, and a fresh PAT pasted into a vault link takes a minute there.

One token was created during the attempt ("aethon-ci-agent rotate 2026-12-09") and revoked the same
minute, since nothing depended on it and its value was reachable only from a browser clipboard. The
existing token, the two repo secrets that use it, and every CI path are unchanged.
## A mask that does nothing and a mask that does the wrong thing look the same

Symptom: replacing LUCID's `filter:blur(60px)` glow with a baked mask produced three different masks
that rendered byte-identical pages. Two of them differed on 99.8% of their pixels, so the capture could
not be a measurement of anything.

What it was, on 2026-12-09: the masks were greyscale PNGs. `mask-image` reads the ALPHA channel by
default, and a greyscale PNG has none, so every mask was fully opaque and multiplied nothing. The
control that found it is the one to keep: compare mask against NO mask at all in the same session. With
the PNG mask versus with no mask, 784 pixels changed, max 5, which is nothing. A CSS `linear-gradient`
mask moved 512,503 pixels in the same harness, because a gradient carries its own alpha.

**Conclusion for LUCID: route 1 cannot replace `blur(60px)` within tolerance without a free parameter,
so the shipped rule stays. The bake was the right alternative to test and it is faithful, but it saves nothing measurable, so it is not being shipped either.** The bar was max 58 and 15.2% of pixels past 8 against the shipped page at
412x915, measured glow-against-glow (page with the glow minus the same page with
`.main::before,.main::after{display:none}`, one session, same paused frame).

Two derivations, neither fitted:
- mask = measured profile / the gradient's linear alpha ramp: max 93, mean 4.73, 17.37% past 8
- mask = measured profile / `(1-f)^2`, on the theory that CSS interpolates `transparent` as transparent
  black so painted intensity falls quadratically: max 94, mean 4.93, 17.61% past 8

They agree with each other to within a level and both miss the bar by the same amount. The only thing
that reached it was multiplying the first mask by 0.6 (max 30, mean 2.73, 13.09%), and no derivation
produces 0.6. A constant that walks a result inside a tolerance is a fit, not a measurement, and a
six-phase run at that constant could only have measured how badly it memorises one frame.

Geometry that has to be right for any future attempt: the element box is 1.6x with offsets `-0.3*size`
so the disc centre stays put; the gradient must be pinned back to its original size inside that box
(`center/62.5% 62.5% no-repeat`); and `radial-gradient(circle,...)` defaults to farthest-corner, so its
zero sits at 0.96 of the half-width, not the 0.68 the `transparent 68%` stop suggests.

**Outcome, not just the attempt.** The cost that motivated the attempt was not there. My first
measurement of it was one cold run with the filter and one without: 1311 ms against 896 ms, which reads
as "the blur is a third of LUCID's first composite". Repeated, that does not hold. Four cold runs per
variant, a fresh browser each time, navigate to a completed full-viewport screenshot at 412x915: shipped
1127 ms (runs 1200/1043/1127/1054), glow hidden 1028 (1047/1028/967/983), baked image 1072
(924/1072/1317/1002). Warm, one browser, four loads: 512, 467, 444. The blur's share is 50 to 100 ms,
inside the spread of the runs themselves. The 1311/896 pair was two single unpaired runs, which is the
shape of measurement that cannot tell a filter from noise.

**The bake, measured.** The baked glow is the shipped layer's own pixels: render the pseudo-element's
computed style alone on a transparent background, capture it with the blur applied, keep the alpha. That
gives 566x648 for the violet disc and 545x607 for the indigo one, 180 px of spread each side so the tail
is inside the image (border alpha 0). Put it back as a background image anchored to the same box and the
page is identical: max channel delta 2, zero pixels past 8, out of 376,980. A baked glow is a faithful
replacement, and it is also free: the table above shows no difference from hiding the glow.

**Why it is free, which is the part worth keeping.** Both glows animate with `transform` only (`glassA`,
`glassB`), and a transform animation does not re-raster its layer. The blur is rastered once at first
paint and composited after that. Measured with the animation running for two seconds: shipped median
frame 16.7 ms, p95 19.7, worst 26.2; glow hidden 16.6 / 17.6 / 29.9; baked 16.7 / 17.5 / 36.7. Frame
pacing is the same three ways. There is no per-frame cost to remove, and the one-time cost is one raster
of a 566x648 texture.

What this harness cannot say: it rasterizes in software on a desktop CPU (`--disable-gpu`), so its
absolute is neither a phone number nor a GPU number, and the 50 to 100 ms above is only the difference
between two software rasters. If a phone-class number is ever needed it has to come from the emulator
harness, not from this page.

Rule: a mask that does nothing and a mask that does the wrong thing look identical when you only look at
the output. Every mask experiment gets a no-mask baseline in the same session, so "no change" is
measurable rather than assumed.

## Known and kept: a vault password with no account attached (9 Dec)

The vault entry "GitHub account (aethongroup)" holds a password and no username. GitHub rejects that
password at the sudo prompt for @aethongroup ("Incorrect password."), and the working credential for
that account is the separate entry "GitHub Aethon". Filling the username to find out whose it is
answers `subfield_not_populated`: there is no username stored, so nothing identifies the account.

It is kept on purpose, not forgotten. A password with no account attached may still be the only copy of
a credential for an account nobody has named, and deleting it blind destroys something that cannot be
recovered to save one agent one wasted turn. Read this before trying it on a GitHub sign-in: it will
fail, and the failure says nothing about the account. It is retired, with the token rotation, on the
January 2FA visit to that account.

## A commit that carries someone else's file (9 Dec)

Twice in one day a change of mine landed inside another agent's commit message: the fleet commits
concurrently, and `git add -A` or `git commit -a` picks up whatever is staged in the shared tree at that
second. Nothing breaks - the code is on main - but the reasoning ends up under a message about something
else, which is how a change becomes unexplainable six hours later.

Commit only the paths you touched: `git commit -- <path>` (or `git commit <path>`), never a bare
`git add -A`. Do not rewrite main to fix a commit message; write the reasoning down where it belongs.

## A push that exits 0 says nothing about which commit it pushed

Symptom: the push printed success and the work was not on the remote. The loop was
`git pull --rebase || true; git push`. The rebase hit a conflict, printed `Could not apply`, and the
script carried on to push `HEAD` - which after a failed rebase is still upstream's own tip. The push
succeeded, fast-forwarded nothing, and reported "pushed on try 2".

What to do: after a push, verify the commit landed, not that the command exited 0. `git ls-remote <url>
main` must equal `git rev-parse HEAD`, or the remote must contain a string the commit added. And a rebase
that fails has to stop the loop, not fall through to the next command.

Rule: a push proves a transfer, not a change. Check the remote holds the commit you meant to send.

Same rule wearing different clothes: a single run proves a run, not a measurement. My 1311 ms against
896 ms for LUCID's glow was one cold run each; four runs per variant put the real difference at 50 to
100 ms, inside the spread of the runs. If a number is going to decide whether work happens, it needs
repeats and the spread printed next to it.

## The studio shell is not the product page

Symptom: FORGE's `.blob` rule with `filter:blur(70px)` looked like dead CSS. Loading aethonforge.pages.dev
and counting `.blob` returned 0, and hiding the rule moved the first composite by about 1%, which reads
as vestigial styling nobody sees.

What it was, on 2026-12-09: aethonforge.pages.dev is the studio, not a generated site. At load it shows
the studio's own hero and its preview iframes are empty, so there is no generated page on the page for a
blob to be in. The rule is live. `SYS={dark:"aurora",light:"editorial",bold:"brutal",warm:"soft",ocean:"luxe"}`,
the form default is `style:"dark"`, and the hero template emits `<i class='blob b1'></i><i class='blob b2'></i>`
whenever the system is aurora or soft, which is the default and warm. A generated default-style site has
both blobs at 423 px and 389 px, `blur(70px)`, opacity .5, animated `fl`; hiding those two elements
changes 37.9% of a 412x915 hero, max channel delta 131. It is the most visible thing on the page.

How to check a template: build the thing the user gets and measure that. `build(form)` returns the site
model and `pageHtml(site,0,true)` the page; the studio around it contains none of the sections under
test.

Rule: measure the artifact the user receives, not the tool that makes it. A studio shell answering for
its own output makes dead code and live code look identical.

## A glow can pass at a glance and fail the ratio behind one line of text

Symptom: FORGE's hero glow looks fine, and the headline over it looks fine. The subheadline under it does
not, and nothing about the page says so.

How it was measured, on 2026-12-09, so it can be repeated: build a default-style site (`build(form)` then
`pageHtml(site,0,true)`), render at 412x915, pause the `fl` animation at 3000 ms, capture the page, then
capture it again with `.hero h1,.hero .sub,.hero .acts{visibility:hidden}`. The difference between the two
captures is the glyphs. For every pixel whose difference is at least 0.75 of the largest difference in the
box (solid glyph interior, not antialiasing), take the WCAG ratio between the composited pixel and the
background pixel behind it, and report the median, the 1st percentile and the minimum. Bar: 3:1 for text at
24 px or 18.66 px bold, 4.5:1 for everything smaller.

aurora (the default, `style:"dark"`), glow at the shipped `opacity:.5`:
- hero h1, 38 px / 800: median 7.99, p1 4.90, minimum 4.90. At the brightest background pixel that has a
  glyph over it, 5.75:1. The gradient word specifically (`.gt`, green over orange) is 6.98:1 there. Clears.
- hero sub, 17 px / 400, `rgba(243,245,250,.68)`: median 3.44, p1 2.76, minimum 2.66. Fails 4.5:1.
  With the glow removed: 10.79 / 7.90 / 7.67. In the default system the glow is what breaks this line.
- hero buttons: the label sits on the button's own solid fill, so the glow cannot touch it.

soft (`style:"warm"`): h1 median 10.98 and clears everywhere. The sub is 3.78 / 2.73 / 2.70 with the glow
and 5.02 / 3.66 / 3.56 without it, so there the muted grey is marginal on its own and the glow makes it
worse. Two contributors, not one.

The lever that looks obvious does not work: dimming the glow alone never clears the bar. At the sub's
shipped alpha, glow `opacity` .35 gives 4.56 median but p1 3.63, and .25 gives 5.58 / 4.29 / 4.07, by
which point the glow is nearly gone. What does clear it, with the glow still doing visible work, is both
knobs: glow .35 and the sub at alpha .9 gives 6.70 / 5.07 / 4.73. Fixing the text alone gets most of the
way (sub at alpha 1.0 with the shipped glow: 5.43 / 4.10 / 3.91) but leaves the worst pixels under 4.5.

Fixed on 2026-12-09 in `forge-site/index.html`, all five style mappings, measured the same way (solid
glyph pixels only, 90% of the largest glyph difference in the box - the looser 75% let the antialiased
edges of 17 px text count as text and reported ratios about half a level too low):
- the hero sub gets its own colour token instead of the muted body colour: aurora `rgba(243,245,250,.9)`,
  editorial `#5c564c`, soft `#55495e`. brutal and luxe already passed.
- the glow drops to `.35` in the dark systems, which is where aurora's sub was losing its ratio.
- the button label is chosen against the gradient stops by contrast instead of assumed white. White on
  the orange accent was 2.05:1; it is 6.79:1 now.

Worst solid glyph pixel per style, h1 / sub / button label: aurora 8.46 / 5.99 / 6.79, editorial 12.80 /
5.17 / 14.98, brutal 12.11 / 6.99 / 6.44, soft 8.16 / 4.96 / 6.79, luxe 13.61 / 5.68 / 6.40. All clear the
bar for their size and weight.

Not deployed, and it cannot be deployed from this repository alone: aethonforge.pages.dev serves real
Pages Functions at `/api/*` (`/api/health` answers build v147 with three backends) and there is no
functions tree in the repo - `forge-functions/` is a reconstruction that answers 501 to a real request.
A `pages deploy` of `forge-site` would take those routes away. The static page in the repo is
byte-identical to the live one (md5 6987655adaec990d5c46802def065723), so the fix is in the source and
waiting on a deploy that carries the original Functions.

A generated site is a snapshot, so this fix reaches only sites generated from now on. Everything FORGE
already generated is static HTML carrying the old colours, and regenerating it is a user action, not a
deploy. Do not read a comparison of two generated sites as a regression or as a failed deploy: they were
made on different days.

Rule: measure contrast on the composited pixels, per glyph, and quote the worst percentile rather than the
average. An average ratio passes exactly where the page is unreadable.

## A file that is byte-identical to live was copied from live; it is not where live comes from

Symptom: FORGE's page was fixed in `aethon-desktop/forge-site/index.html`, because that is where the page
lives in this repo and the file matched the live page exactly (497,023 bytes, md5
`6987655adaec990d5c46802def065723`). The fix was measured against that file, committed, and could never
have shipped. aethonforge.pages.dev is deployed from `aethongroup/forge`, whose `public/index.html` is a
different file: 502,515 bytes, md5 `c78335b882ada6a2584ed6438aa2fd94`.

What the two copies say about the ship, on 2026-12-09: the mirror matches live byte for byte, and the
shipping tree carries 34 rule blocks and six functions the mirror does not (gtag, the fbq pixel, recAsk,
closedUI, setEm, check) while lacking four the mirror has (acTell, acLang and the AethonAuth code around
them). So the tree that ships holds analytics, consent and account UI that has never reached the live
page. A host that matches a copy is not evidence that the copy is the source; it is evidence that nothing
has shipped since the copy was taken.

How to tell before editing: find the deploy path. `aethonforge` is deployed by a ship script in
`aethongroup/forge` from one staged directory holding `public/`, `functions/` and `wrangler.toml`. If a
repo holds the page but has no `functions/` beside it, and the host answers `/api/*` with a real service,
the page in that repo is not the deployed one. The same test applies to any static host: fetch a route
only the deployment can serve, and see which tree has the code behind it.

What was done about it: the fix was re-measured on a local serve of the shipping tree (same defects, same
numbers style for style), ported there as branch `hero-contrast` (34a116c) without merging, and reverted
in the mirror so the mirror matches live again. A mirror that is the only place a fix exists is worse than
no mirror: the next person finds it there and believes it shipped.

Rule: find the deploy path before you find the bug. Matching live proves provenance, not authority.

## The fault we called an Arabic-letter bug was a space in the path (IDENT, 9 Dec)

The first reading of runs 48302372106 and 48303065186 was wrong and this corrects it. Those runs install
IDENT 2.2.24 into three shapes: a folder with a space, a folder with an Arabic letter, and a folder with
both. The failures were put down to the Arabic letters. They were not.

What the per-shape lines say, identically in both runs:

- `space`, `<temp>\odd path\inst`: payload exit `-1073741819` (0xc0000005), no exe, no uninstall entry.
- `arabic-no-space`, `<temp>\مجلد\inst`: payload exit 0, installed, and the uninstall entry named the folder.
- `arabic-and-space`, `<temp>\مجلد الاختبار\inst`: payload exit `-1073741819`.

The two failures are the two paths that contain a space. Arabic on its own installed cleanly, twice, in
both runs. A note that calls this an Arabic-letter fault will send the next person to the encoding, where
there is nothing to find.

What was not the cause either: the temp path. With `TMP` and `TEMP` set to `C:\Temp` the faulting module
moved with them - `C:\Temp\nso2E23.tmp\System.dll`, against
`C:\Users\RUNNER~1\AppData\Local\Temp\nsr728A.tmp\System.dll` in the plain run - and the same two of three
installs still failed. The fault follows the temp directory; it is not caused by which directory that is.

Still open at the time of writing, and not to be closed by assumption: in the same run a plain path with
no space and no Arabic, `<temp>\proof`, faulted on the first attempt and installed on the second.

**Then it was tested and the space reading was withdrawn too (run 48306266796, 9 Dec).** The criterion
was fixed and printed into the log before the first attempt, so the result could not be reinterpreted
afterwards: the space is the trigger only if the spaced path fails 3 of 3 and an unspaced ASCII path at
the same depth and length fails 0 of 3. Measured through the shipped setup host: **spaced 1 of 3 failed,
plain 1 of 3 failed.** The criterion was not met, so a space in the path is not the trigger and the
surviving explanation is a race with no path dependence. Two readings of this fault - the Arabic one and
the space one - are both wrong, and both are recorded here rather than quietly dropped.

The same run measured something that matters for anyone reading these gates: driving the payload
directly, with `/D=` unquoted as NSIS documents it, failed **3 of 3**, and the two mode runs
(`/currentuser`, `/allusers`), also unquoted, failed 3 of 3 - while the shipped host's quoted form failed
1 of 3. Bypassing the styled host therefore fails deterministically, which is a different fault from the
intermittent one that shipped. The direct-payload probe is not measuring the same thing as the install
step, and a direct-probe result must not be read as an install result.

The lesson is the one about ordering: a shape that differs in two ways proves neither. The three shapes
were designed to tell a space from a letter and they could not, because the third mixed them. Two paths
one character apart, one with a space and one without, would have answered it in the first run.

## A list endpoint's asset field is not the release's assets (9 Dec)

`gh api repos/aethongroup/aethon-desktop/releases` reported `eon-desktop-v1.12.11` with no assets.
`gh release view eon-desktop-v1.12.11 --json assets` on the same tag showed eight, including the
82,824,585-byte Windows installer the feed was serving at the time.

Anything that counts, filters or decides on `assets` from the list response is deciding on a different
field from the one it names. When the question is what a release holds, read the release, one tag at a
time. The scan that answered "no release on this repo has zero assets" cost 764 reads for that reason.
## Present, non-empty, plausible, wrong

Every gate in the fleet asks whether a value is there. Almost none ask whether it is right. So a value can
sit in the correct file, in the correct shape, read plausibly at a glance, and be wrong, and every check
passes. Three on 2026-12-09, all counted as complete:

- an Arabic zero form that also carried the plural, so an empty Desktop read "٠ عنصر".
- the Shona pack carrying "Vadivelu Comedy Studio" where it should say Studio.
- 93 of 97 language packs holding a baked English path inside a templated string, so German read
  "Fotos in ~/Pictures" while the pack's own word for that folder was never substituted.

None of them is a missing value. Each one is a value that passed every presence check we own.

What catches it: compare against the real thing rather than counting. A package compared byte for byte to
the tree it should match, a rendered string compared to the same string rendered from another pack's own
inputs, a number recomputed from its source. The parity gate is the shape to copy - it compares against
something real.

What does not catch it: presence, non-emptiness, length, a parse, or "it looks like a path". All four of
those pass the three cases above.

A narrower, honest case: byte-identical to the artifact you measured is stronger than present. If the
bytes match the file whose pixels were measured, the measured values are the shipped values. That covers
"the thing I tested is the thing that ships" and says nothing about whether the value itself is right -
which is why the gate has to compare to the source of truth, not to a copy of itself.

Rule: say "present and identical to X", never "correct", unless something independent of the value says
it is right.

## A permission is not the cause until the warning's own words say so

Symptom, 2026-12-07: a hand install of REDLINE's Android build on the user's phone showed a Play Protect
dialog about sensitive data, and the todo recorded the fix as "the permission itself is being found and
removed". REDLINE declares `PACKAGE_USAGE_STATS` and `SYSTEM_ALERT_WINDOW`, so the story held together.

What it was: Google's own page for these warnings ties the "can request access to sensitive data" string
to exactly four permissions - `RECEIVE_SMS`, `READ_SMS`, `NOTIFICATION_LISTENER`, `ACCESSIBILITY` - and to
the Android Enterprise DPC block. REDLINE declares none of them. Neither does any other APK we ship; the
full inventory is in [android-permissions.md](android-permissions.md). Removing a permission from that
build was never going to be shown to stop that dialog, and the same warning text also appears on the
unknown-app scan prompts, which no manifest change touches.

What catches it: read the warning's documented cause before reading the manifest. The string on the glass
decides which warning it is, and the buttons decide whether it was a block or a scan prompt - "Got it"
means blocked, "Scan app / Don't install app" means the scan path. Record the buttons, not only the
sentence.

Two more from the same inventory, both worth a look rather than a rule: `redline-downloads` `v0.8.41`
serves an APK whose `versionName` is `0.8.40` while every desktop asset in it is 0.8.41, and Al-Hayat is
the only Android build still on `targetSdkVersion 33`, which is the one number that does produce a Play
Protect warning on an Android 16 handset.

Rule: an inventory read from the shipped artifact answers "what does this build declare"; it does not
answer "why did the phone show that". The second question needs the dialog's own words.

## A snapshot taken before the thing happens reports the thing absent, forever

Symptom, 2026-12-10: three Nur device runs printed "NOT MEASURED: the page printed no home-painted
line" while that exact line sat in the startup log the same run had already saved. The row read a
logcat snapshot taken at launch; the line arrives about a second after the page paints, so the
snapshot could never contain it.

What it was: the instrument, not the app. The row now takes a fresh capture, reads the saved pid log
as well, and prints which file the line came from. First run after the change read it and passed.

Rule: a check whose instrument cannot see the thing it is checking reports NOT MEASURED forever, and
NOT MEASURED is one keystroke from being read as a pass. When a row says it could not measure
something, first ask whether the instrument was looking at the right moment.

## The theme a page is told is the theme its activity carries, not the theme the phone is in

Symptom, 2026-12-10: on a light-mode phone the Nur page painted dark and left a pale strip under the
gesture bar, which is the screen the user had complained about. The wrapper's own resources were
right (the cover was cream, `values-night` was honoured), so the fault looked like the page's.

What it was: `NurTheme` had a dark platform parent in every configuration, and a WebView answers
`prefers-color-scheme` from the theme its activity carries. So the page was told dark on a light
phone, obeyed, and painted dark. The fix is a light parent plus a `values-night` variant (and
`values-night-v31` alongside `values-v31`, because night outranks the version qualifier), so the
answer the page gets is the phone's own. The surface behind the WebView then follows the colour the
page reports it is painting, so a stored choice that differs from the phone has no strip under it.

Rule: when a page disagrees with the phone, ask what the shell told it before asking what it
decided. And a row comparing the page's theme to the page's own `system=` field proves nothing: it
is the page agreeing with the page.

## A row named after the thing it did not measure sends the next person to the wrong place

2026-12-10, run 48503790849, 1.0.5 on payload v179. The row failed as "back from a story did not
work", and its own evidence was this:

    round 1: opening the card at 542,1170
      read 1: in_front=0 branch=not-front focus='mCurrentFocus=Window{fa17701 u0 com.aethon.nur/com.aethon.nur.MainActivity}'
      read 2..4: the same
      reads: 4 taken, all not in front, the app is alive (pid 2765) but another window was in front
    round 1: FAIL - opening a story left the app, before any back press

while the page, in the same pid, logged 40 seconds later: history=...#/q canBack=true, loaded=...#/q.

No back press was ever sent, so nothing in that run measured back. Two readings fit the evidence and
they have different owners: the app was backgrounded when the story opened (a navigation handed to
the system browser, which is the page's), or the in-front branch read a different field from the one
it printed while the dumpsys raced a WebView re-create (the instrument, which is ours). The row now
says what it saw - "opening a story took the app out of the foreground" - instead of naming a back
press it never sent, and the two questions are separate rows: one for opening a story in the app, one
for back returning to the list.

Rule: name a row after the measurement it took, not the feature it sits near. The excerpt above is
kept with the run's evidence, because pid alive plus focus naming our window is what let the two
readings be told apart at all.

## The package's own credit is checked in front of the publish (11 Dec)

The Al-Hayat 2.6.12 package passed every check the desktop release workflow had - its body agreed with
its assets and with the site - and still carried "Published by DATUM" inside its privacy screen,
because that page is the site's and nothing opened the package. It was found by hand, and the publish
had to be stopped by a person. That is the check on the wrong side of the irreversible step, and it is
the third lane to hit that shape in one night (FORGE's mac leg published its dmgs then failed a
build-number check eight minutes later; the Al-Hayat deploy reported red about a probe that finished
after the deploy had succeeded).

So the workflow now runs `tools/release/read-package-credit.mjs` inside the finalize step, immediately
before the publish line, with `set -e` in front of it:

- it downloads the release's own .deb, unpacks it, reads the asar, and reads the facts a user or a
  package manager sees: the .deb Maintainer and Description fields, and the package.json description
  and author;
- and it opens the two screens a user actually opens from the menu - the privacy page and the terms
  page - and reads them line by line;
- with `--credit none` (or an empty credit) it refuses DATUM and the retired address
  `aethontechgroup@gmail.com`; with a name it requires that name;
- exit 0 PASS, exit 1 FAIL naming the file and the line, exit 3 NOT MEASURED - and 3 fails the step,
  because a check that never ran must not publish anything.

Proved able to go red: run against the 2.6.12 .deb it exits 1 and names eight lines across the privacy
and terms screens.

**Record of a mistake:** the code for this landed inside commit 5686b1920, whose message describes only
the Nur theme row, because a `git add -A` swept it in. Main's history is not rewritten for a commit
message, so this section is the record instead. Read 5686b1920 as two changes, not one.

## A running GitHub job has no log to read (11 Dec)

While a job is in progress its log is not served: the logs endpoint answers BlobNotFound with an XML
body, not a 404 and not an empty log. So during a long step - the Nur emulator step takes 8-9 minutes -
the step-level view from the jobs endpoint is the whole instrument there is, and the sub-step cannot be
named until the job finishes. Written down so the next person does not spend a turn looking for a log
that does not exist yet, and does not mistake BlobNotFound for a failed download.

## Two DATUM traces in the Al-Hayat desktop package that are not credit (11 Dec, 2.6.12)

Both were found while checking the built package for the credit rule. Neither is a breach, and the
distinction is the point: credit on a page a user reads is the product's own identity; a hostname in
config is plumbing.

| trace | where | why it is not credit |
|---|---|---|
| `updateFeed: https://datum-dl.pages.dev/alhayat/latest.json` | `app-config.json` inside the package | the download feed every product uses; a user seeing a feed URL is not a user being told who made their app |
| `Maintainer: Al-Hayat <hello@aethongroup.pages.dev>` | the .deb control, derived from `tools/desktop/shell/package.json.tmpl` | names aethongroup, the old company name, not DATUM; it is package metadata a user can read in a package manager |

The Maintainer is a **shared** line: the email is hardcoded in the shell template that serves all four
desktop products, so changing it changes EON's, Nur's and ORION's package metadata too. Not a
free fix and not done here.

## The desktop finalize's NOTE path is unexercised on a live run as of 2.6.12

The finalize step used to refuse a release whose note named a different shell than the site serves.
Since 06c65f58a it prints a NOTE that names the mismatch and the reason it is acceptable: every
desktop package runs the shell embedded in it (tools/desktop/shell/main.js loads the packaged
renderer, never the live site), so a site that has moved on cannot change what an installed build
shows. Al-Hayat 2.6.12 (run 48707369445) published its finalize clean, but the page and the package
agreed, so the NOTE branch never ran. It is code no live run has exercised; the first person to see
it fire should read it as new.

## Which keys exist, and where they can actually be used (10 Dec, for the next person)

A keystore without its password is a file, not a held key. Recorded that way so nobody later reads this
as "Nur is recoverable" and stops looking.

| product | signs with | keystore bytes outside Actions | store password held |
|---|---|---|---|
| Nur | MISHKAT's key (`MISHKAT_KEYSTORE_BASE64`) | yes - `/downloads/mishkat-signing/mishkat-release.jks`, 4,362 bytes, sha256 `883b85e4e2bec1b5b2db5559c1472985d36f6df8a6c3e442b00afdfb1676ad76` | **no** |
| MISHKAT | the same MISHKAT key | the same file | **no** |
| FORGE, EON, CORTEX, PRISM | FORGE's key (`FORGE_KEYSTORE_B64`) | no | no |
| PRISM (second key), LUCID | `LUCID_KEYSTORE_BASE64` | no | no |
| ORION | `ORION_KEYSTORE_BASE64` | no | no |
| SENTRIX, IDENT | `SENTRIX_KEYSTORE_BASE64` | no | no |
| STASH | `STASH_KEYSTORE_BASE64` | no | no |
| ALMAHDY | `ALMAHDY_KEYSTORE_BASE64` | no | no |
| Al-Hayat | the project key, `AH_KEYSTORE_B64` / `AH_KEYSTORE_PASSWORD` - held in **bench-alhayat's** secrets, not in this repository | no | no |

Two facts that belong beside the table, not in someone's head:

- **Nur and MISHKAT share one signing identity.** A rotation, a leak or a Play App Signing move on either
  is a fact about both. It also means Nur cannot be rotated on its own.
- **The local MISHKAT file has never been proved to be the key in the secret.** Its digest is recorded
  above so whoever holds the password can compare; until then it is bytes of unknown identity. Record it
  as **unknown-or-Mishkat**, never as a product key: `MISHKAT_KEYSTORE_BASE64` in this repository fits the
  name and that is all anyone knows. It is not Al-Hayat's key, and the Al-Hayat APK on the site is signed
  by a certificate whose CN is `DATUM Al-Hayat`.
- **aethon-desktop holds no `AH_*` secrets at all**, so `alhayat-android-publish.yml` here stops at
  NOT MEASURED, exit 3, on every dispatch - measured 11 Dec on run 48707481591, which failed in sixteen
  seconds. That is the workflow working, not failing. The key is in bench-alhayat's secrets and
  `alhayat-apk.yml` there is the only path that can sign; a second copy of a signing key in a second
  repository is the same class of mistake as a second publisher.

Build paths, which is what decides what can ship while private repositories cannot run Actions:

| product | build workflow | repository | visibility | builds today |
|---|---|---|---|---|
| Nur | `nur-android.yml` | aethon-desktop | public | yes |
| FORGE | `forge-android.yml` | aethon-desktop | public | yes |
| LUCID | `lucid-build-android.yml` | aethon-desktop | public | yes |
| CORTEX | `cortex-android-build.yml` | aethon-desktop | public | yes |
| EON | `eon-android-build.yml` | aethon-desktop | public | yes (the private `eon` repo holds only the desktop release) |
| ORION | `orion-android.yml` | aethon-desktop | public | runs; last run red 10 Dec (orion-os builds only the ISO) |
| PRISM | `prism-build-android.yml` | aethon-desktop | public | yes (the private `prism` repo holds per-version gates) |
| SENTRIX | `sentrix-android-src-gate.yml` | aethon-desktop | public | runs; last run red 8 Dec |
| IDENT | `ident-android.yml` | aethon-desktop | public | yes |
| STASH | `stash-build.yml` | aethon-desktop | public | yes |
| ALMAHDY | `almahdy-android.yml` | aethon-desktop | public | yes (private `almahdy` also has `apk.yml`, which cannot run) |
| Al-Hayat | `alhayat-apk.yml` | bench-alhayat | **private** | **no** - blocked || MISHKAT | none found | - | - | no build path at all |
| REDLINE | `redline-android-capture.yml` | aethon-desktop | public | capture only; no APK build path found |

## Nur desktop 0.1.5: the two dmgs removed from the draft, 10 December 2026

The first attempt at 0.1.5 uploaded macOS packages cut from a stale site read, and its mac job was
cancelled before the scoped rerun could replace them. They stayed on the draft while Windows and Linux
published v191, so the draft carried two payloads and the note could not describe both.

Removed from `nur-desktop-v0.1.5` before the labelled partial publish, and nothing else:

| asset | bytes | sha256 |
| --- | --- | --- |
| `Nur-0.1.5-arm64.dmg` | 107,412,310 | `dbd32dd0ec0cacc4dafce205291639cf62145b56fdef4e6c88ea1a36fac38b6c` |
| `Nur-0.1.5-x64.dmg` | 112,001,726 | `5bd47d29cb5e86774ee77fcc4e342222f1ba9649d2e7b053f87400af0c5a96b5` |
| `Nur-0.1.5-mac.sha256` | 170 | `1d92ec03554c3737cecc0f4bc6bd89d45f509f265b131fa6d649a19d2f846a7c` |

They carried the previous shell while the rest of the tag carries `nur-web-v191`. Removing them is what
keeps the macOS-missing sentence honest: the note says macOS is missing, and a dmg on the tag would make
that a lie. The macOS leg still lands on this same tag when a runner frees.

## A platform a release left out looks exactly like a product that has not shipped

Symptom, 2026-12-11: EON desktop 1.12.16 published with `allow_missing=mac`. The release body said "The
macOS build for 1.12.16 did not publish, so macOS stays on 1.12.14", the run said so in its own output,
and the feed row for macOS said `1.12.14` with the 1.12.14 note. Nothing was wrong with any of those
sentences. The fault was that a download page and an in-app updater read the feed and never read a release
body, so the one place that explained the gap was a place neither of them consults.

What now carries it: the publisher writes a machine-readable line into the release body it already edits,
beside the sentence a person reads,

```
<!-- aethon-held {"mac":{"version":"1.12.16","reason":"The macOS build for 1.12.16 did not publish, so macOS stays on 1.12.14."}} -->
```

and `tools/release/derive-downloads.mjs` reads it back from the release list it already fetches, for the
platform's own family only, and puts `held: {version, reason}` on the feed row, on `version/<product>.json`,
on `versions.json`, on the `/latest` rule (which keeps serving the older file) and on the page row. The
field is generic on purpose: `ROWS_FOR_GROUP` names the rows a waived platform group covers, so a Linux
waiver would say so for `linux` and `linux-deb` without a second vocabulary.

Both directions are planted in `derive-downloads.mjs --self-test`, and the second one is the point: a
release published with the waiver must mark the platform, and one published without it must not. A marker
written unconditionally is a field that lies six weeks later, when the platform is shipping again and the
row still says it is not.

**A draft that looks pending is a trap.** `eon-desktop-v1.12.15` was left as a draft holding the only
1.12.15 dmgs - a complete set for a version macOS users never got, because 1.12.16 and 1.12.17 came after
it. Nobody would ever publish it, and the next person to read the releases page would have to work that
out. Deleted on 2026-12-11, with its six assets: `EON-1.12.15-arm64.dmg`, `EON-1.12.15-x64.dmg`,
`EON-1.12.15-amd64.deb`, `EON-1.12.15-x86_64.AppImage`, `EON-1.12.15-mac.sha256`,
`EON-1.12.15-linux.sha256`. The version is reproducible from its commit if it is ever wanted; the
ambiguity is not. The 1.12.16 release body already carries the 1.12.15 history in its own words.

## A count written into a string is English-shaped: CORTEX has six of them, and none is wrong yet (11 Dec)

Measured 2026-12-11, from a fleet i18n sweep that reported them as `literal set "#-hour" (2 cells)` and
`literal set "# days" (2 cells)`.

What they are. The desk app's auditor access-duration select offers `1 hour`, `24 hours`, `3 days` and
`7 days` as four fixed option labels, and the clock toggle shows `12-hour` or `24-hour`. Six strings, the
number baked into each one.

Why nothing is wrong today, which is the trap. Because the numbers are fixed, the packs are correct for
exactly those numbers: ru `24 часа`, pl `24 godziny`, cs `24 hodin`, uk `24 години`, ar `3 أيام` and
`7 أيام` all read correctly. A sweep that reports the shape is reporting a latent risk, not a bug, and the
next person to see those lines should know which one it is.

The exact conditions that make it real. Either (1) a number that varies - a duration computed from a
setting, a lock-screen countdown, a retention window the user picks - or (2) a fifth option added to that
select. Then the label is wrong in every language whose plural rules have more than two forms, and Arabic
needs six.

Why it cannot be fixed inside CORTEX. The pack format has no plural mechanism: packs are flat maps from the
exact English string to one translation, the runtime's only substitution is `{name}` token replacement, and
no pack in the 98 carries a variant form. An ICU template is therefore a format change for every product,
not a string change for one, and it is the shared i18n lane's to design. Do not hand-roll a plural helper
inside the minified desktop bundle, and do not machine-fill 98 packs with six forms.

One thing that looks like the same defect and is not: `12-hour` and `24-hour` are clock-format names, not
counts. They were swept up with the duration labels because they share the shape.

## Which question each deploy record answers (11 Dec, ORION)

ORION publishes two record files per deploy and they answer different questions. Measured on two
consecutive deploys of the same tree, the second one carrying the Serbian singular fix in a language pack
(`44f378d` orion-web-v476, then `c3f7e63` orion-web-v477):

```
build.json before  {"stamp":"orion-web-v476","build":"74fe3de2ac5a","files":964,"digest":"da24fc97…","bytes":1455620}
build.json after   {"stamp":"orion-web-v477","build":"74fe3de2ac5a","files":964,"digest":"67c5d8fc…","bytes":1455620}
```

The build id did not move. The page digest did. That is the mechanism, not a miss: the build id is the
first twelve characters of the sha256 of `index.html` with its own stamp normalised out, and `digest` and
`bytes` are that same file's sha256 and size. The stamp text changed, so the page hash moved; v476 and
v477 are the same length, so `bytes` held; and `index.html` modulo the stamp was identical, so the build
id held.

So `build.json` answers **is the page the page**, and it cannot tell you a language pack changed - a pack
is not in it. `manifest-files.json` answers **are the files the files**: it carries a sha256 per served
file. The proof that the Serbian fix was live was the file itself - `/lang/sr.json` served
`sha256 3adf4211…`, 45,870 bytes, equal to both the live `manifest-files.json` entry for that path and the
committed blob.

A pack change is only ever the second question. Checking it against `build.json`, or against the build id,
comes back clean on a deploy that changed nothing in the packs and clean on one that did.

**A test that reports success without testing.** Two rules, written down after both were broken on
2026-12-11 in `tools/release/i18n_route_fill.mjs` and fixed in `caf420ce7`.

Rule: a module that a command line imports must not run its own command line on import. `i18n_plural_forms.mjs`
was imported by the fill and executed its self-test on the way in, then exited 0 - so the fill's `--selftest`
printed the plural module's message and passed without running a single case of its own. The fix is a
main-module guard (`import.meta.url` against the real path of `process.argv[1]`), and the symptom to recognise
is a self-test whose closing message belongs to a different file.

Rule: a self-test must prove it ran the case it names, not that it exited 0. Two of the fill's cases had been
passing `"x"` as the answer since before the prover started refusing a changed placeholder set (`140ae8eee`).
Once that rule landed, both cases hit the drift branch and failed - correctly, because the answer really did
drop the placeholder - and nobody saw it, because the file was never re-run after the prover changed. A case
that names a branch and lands on another one passes while proving nothing; the repair is to give each case the
answer that reaches the branch it names, and to add the case for the rule that broke it.

Both are the same defect as a gate that cannot start: it is not the check being wrong, it is the check
reporting a verdict it never reached.
**A count is a label and a number, or a plural, and nothing in between.** Agreed with the products on
2026-12-11, after the fleet's count strings were measured: 31 reported shapes, of which 13 are phrases a user
sees with a varying number, 4 are form sets ORION already keys `_one`/`_other`/`_zero`, and 14 are dead keys,
static defaults, names, ordinals or fixed options that no plural mechanism touches.

The rule for new copy needs nothing built: a count is a label and a number (`Files: 3`, or a number beside
`tokens`), or it is a string in the plural format in `tools/release/i18n-plural-format.md`. A sentence with a
number inside it and no forms is a review comment, because it is wrong for some number in every language with
three or more plural categories - and right in German, which is why the check refuses at three categories and
not at two.

The format itself is additive: the base key stays the `other` form, so an unfilled language degrades to
today's behaviour rather than to a blank, and nothing already translated is orphaned. That is the reason it
beat an ICU template in the source, which changes the key and throws away 388 PRISM cells, 300 LUCID cells and
582 ORION cells to buy the same thing.

## The macOS bundle identifier stays `group.aethon.sentrix` (decided 2026-12-11)

The app people see is IDENT: the bundle is `IDENT.app`, `CFBundleName` is IDENT, the release tag is
`ident-mac-v<version>`. The bundle identifier underneath stays `group.aethon.sentrix`, and that is deliberate.

A bundle identifier is what macOS uses to decide whether two builds are the same app. Changing it turns every
existing install into a different app: no update path, a second copy in Applications, and the old one left
behind with the user's data in it. That is a worse outcome than a string nobody sees.

So: the id is an identifier, not a brand. If someone later wants it to read `group.aethon.ident`, that is a
migration with its own plan - a transition build, a data move and a documented removal of the old bundle - and
not a rename in `build.appId`. The mac lane asserts the name fields, not the identifier, for this reason.

## A process death and a launch defect are the same sentence until something records the difference

Symptom, 2026-12-14, FORGE 1.0.42: the Android gate refused with "FAIL: the FORGE activity is not in front -
the window in front was nexuslauncher". Three runs of identical bytes then disagreed: one stayed in front for
the whole window, one lost the surface with GL colour-buffer errors, and one had the launcher in front with no
GL errors at all. Every one of those read as "the app does not launch", and none of them was that.

What it actually was, once the gate recorded the evidence instead of a verdict:

- the lost surface was the emulator: "Failed to find ColorBuffer" and "invalid color buffer" while the app's
  own log carried its viewport line. The gate now calls that NOT RUN, not FAIL, and only when three readings
  agree - the app painted, nothing crashed, and the GL stack reported the error.
- the third run was our process dying: `am_proc_died: [0,5285,dev.aethongroup.forge,0,2]`, thirty seconds after
  a COLD launch, with an empty crash buffer. Five further launches in one session were all alive at thirty
  seconds, with no am_proc_died, no am_kill, no lmkd line, no Fatal signal, no tombstone and no Java exception.

The rule this leaves: a death that leaves nothing in any buffer is not the profile of an app killing itself,
and a gate that grades the screen after a death without saying which of the four causes it was is reporting a
symptom as a defect. The gate now keeps, per launch: the focus immediately after the paint and ten seconds
later, the events buffer filtered to am_finish_activity / am_proc_died / am_anr / am_crash / wm_on_destroy_call
for the package, this package's task in dumpsys activity activities, and the whole logcat of each of five
launches in ev/launch-N.log. One death in seven launches, characterised and recorded rather than closed, is
what shipped in 1.0.42.

## A macOS artifact can be cross-packaged on Linux. What that produces is a file, not a build. (2026-12-30)

Measured today, because five mac legs had been dead for three days and nobody had tried the free route that
the 27 December note named. It works, and it is smaller than "a mac build" sounds.

The recipe, on any Linux box with node 22 (about two minutes end to end):

    python3 alhayat-desktop/fetch-alhayat-web.py https://alhayat-789.pages.dev work/renderer
    node tools/desktop/assemble.mjs --template tools/desktop/shell --out work/app --renderer work/renderer \
      --product "Al-Hayat" --slug alhayat --appid com.aethon.alhayat --version 2.6.17 \
      --site https://alhayat-789.pages.dev --icon alhayat-mark/alhayat-mark-1024-clear.png \
      --background '#0a0d12' --serve-scheme app --credit '' --page-cache 1 --lang ar
    cd work/app && npm install --no-audit --no-fund
    npx electron-builder@26.18.0 --mac zip --publish never

What came out: `Al-Hayat-2.6.17-x64.zip`, 102,562,826 bytes, sha256
9710948ac4d194d8b99a65ec36a12247f8b2179f48b557e719995bdb117cc107, 254 entries, 261,323,302 bytes unpacked,
holding a real `Al-Hayat.app` whose `Contents/Info.plist` reads `com.aethon.alhayat` and
`CFBundleShortVersionString 2.6.17`.

THE TWO LIMITS, and they are the whole of it:
- it is a ZIP, not a dmg. electron-builder cannot build a dmg on Linux (that needs hdiutil), and the real mac
  job's target is dmg, so this is a different artifact shape from what a mac runner would produce.
- it is UNSIGNED. electron-builder says so in its own words: "skipped macOS application code signing,
  reason=supported only on macOS". Every mac build in this fleet would be unsigned anyway - there is no
  Developer ID - but a cross-packaged one cannot be signed later without a Mac.

AND THE SENTENCE THAT DECIDES WHETHER IT MAY BE SHIPPED: it has never been launched on a Mac, by anyone, and
nothing about it has been run - not the window, not the update check, not the page it wraps. He has no Mac, so
he cannot be the one who finds out whether it opens, and a download that fails on the first double-click is
the "app not installed" complaint that started the install rule. So it is not wired into the release path. The
decision - a paid runner, or somebody with a Mac who will try the file - is his.

TWO THINGS FOR WHOEVER PICKS THIS UP:
1. The fetcher refused today's page and that was correct: `fetch-alhayat-web.py` pins `alhayat-web-2.7.14`,
   903,277 bytes, sha256 a5586fde..., and the live site served `alhayat-web-2.7.15`, 923,572 bytes, sha256
   5eb27dac.... To build the experiment the fetcher was copied, its pin moved in the copy only, the copy was
   run once and deleted, and the pinned file in the tree was never touched. Do the same. Moving the pin is a
   separate act that waits for the page's link contracts to pass - it is not a step in building an artifact.
2. Only x64 was packaged. arm64 is a second invocation and a second ~100MB, not a different recipe.

## The speech engine does not breathe

Measured 2027-01-01 on the LUCID call path. A two-second break tag in the text changed a 2.82 s clip to
3.10 s - and the tag itself was silently removed rather than spoken, so the extra 0.28 s is not a pause
anyone asked for. Plain text, a newline, and an ellipsis all came back with zero gaps between them.

So the engine has no pause to give: a break tag is stripped, and no punctuation shape produces silence.
A caller who needs a beat gets it from the sentence, not from markup. Written down with the numbers so
the next person does not spend an afternoon trying the three shapes that were already tried.
