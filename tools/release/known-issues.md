# Known issues

Product defects that are not release blockers. Each one names what was observed, how, and what is
still unknown, so a later cut can pick it up without re-deriving it.

## A sweep that derives its own pair cannot know which pairs are safe (ruled 2026-12-22)

windows-updater-sweep.yml used to decide what to prove by taking the newest two published Windows builds of
each family. That rule reads only the release list, so on 2026-12-22 it would have paired FORGE 1.0.55 ->
1.0.56 and an IDENT pair starting at 2.2.81. Both of those from-builds spawn the installer while the app still
holds its exe, which is the defect that removed FORGE's install twice and left nothing in its place. The run
would have looked exactly like a normal sweep, so nobody was watching for it.

The property that matters, "this from-build hands the install over the shared way", is not readable from the
feed and not readable from the tag either. IDENT 2.2.81 carries tools/desktop/shared/apply-update.cjs in its
tree and still has the half-copied handoff (see "A fix with two halves, half-copied, is worse than no fix"), so
a file-presence gate would wave it through. FERRY's published tags carry no such file at all, so the same gate
would refuse a product that may be fine. A mechanical gate here is wrong in both directions.

So the pair is an input (f0c95f9). Each row names family, label, from_version, to_version, from_url,
from_sha256 and from_commit, and the sweep checks what can be checked: both releases are published, the from
tag still points at the commit the lane read, the installer is that release's own asset, and its digest is the
release's own where a .sha256 asset exists. Everything else is refused with its reason and the row is red. An
empty or missing list fails the plan job rather than sweeping nothing and concluding success, and the weekly
cron is removed because a clock cannot supply a pair list.

Still the lane's to assert, not the workflow's: that the from-build carries the handoff, and that it carries it
in the shared shape rather than a drifted copy. Pinning from_commit only pins which build was read.

## PRISM's updater is proven, and its from-build could not say which feed it asked (measured 2026-12-22)

PRISM 1.0.153 -> 1.0.154, proof run 50994744793, green. Installed PRISM-Setup-1.0.153.exe (124,175,249 bytes,
sha256 f22ab667...), version before 1.0.153. The app's own log shows the whole path: "feed
https://datum-dl.pages.dev/version/prism/windows lists 1.0.154; this build is 1.0.153", "offering 1.0.154 (Update
now / Later, in the app)", a download of PRISM-Setup-1.0.154.exe (124,174,676 bytes) whose sha256 matched
5231e0a7..., then "verified; handing the install to a detached command and quitting". The install ran, the app
came back as 1.0.154 (installed exe FileVersion and the packaged app both), relaunched pid 4560 from
C:\Users\runneradmin\AppData\Local\Programs\prism-desktop\PRISM.exe, and the new build's first log line reads
1.0.154.

This closes the fault recorded on 2026-12-21 (run 50751696420): pressing Update now on an installed 1.0.144 did
nothing while 1.0.146 was published. The fix is in the 1.0.147 to 1.0.149 range, which was proved green at
12:16Z the same day, and 1.0.153 is five cuts later and still updates itself.

What the row cannot say: 1.0.153 writes update.log but records nothing before it asks the feed and nothing when
that ask fails, so the run cannot name the host it asked or tell a timeout from a feed that listed nothing. Its
verdict rests on the version on disk and on the line the updated build wrote when it started, which is what the
proof is for, but a future row that has to explain a silent build will need the pre-fetch line that EON and
CORTEX already write.

## Pressing Later means never being told again, for that version (measured 2026-12-22)

Run 51124118134's sibling, the Later row: proof run 51124118101, green on its own terms, and its finding is the
one that matters. Room 1.5.73 installed, feed offering 1.5.75, a person presses Later, quits, relaunches.

Before the relaunch the app's log reads: "feed ... lists 1.5.75; this build is 1.5.73" then "offering 1.5.75
(Update now / Later)". After the quit and relaunch at 17:36:46 it reads: "start Al-Hayat Room 1.5.73", two
"check https://datum-dl.pages.dev/version/alhayat-room/windows" lines, and then "feed ... lists 1.5.75; this
build is 1.5.73" with NO offering line. The app asked, saw a newer build, and stayed silent. The row's verdict
line is "LATER-PATH: NO-OFFER - after 120s the app did not offer 1.5.75 again on a fresh launch", with the app
still running on 1.5.73.

The cause is in the shared shell, not in Room: tools/desktop/shell/main.js keeps userData/update-dismissed.json,
rememberDismissed(version) writes it when the person presses Later (response 1), and checkForUpdateOnce does
"if (quiet && dismissedVersion() === String(entry.version)) return;" before it offers. So the dismissal is
permanent for that version, with no expiry and no retry interval, and the quiet check is the one every launch
does. Every product on the shared shell inherits it: EON, CORTEX, FORGE, IDENT, PRISM, LUCID and Room.

What this does NOT say, and must not be read into it: the in-page control is a different path. The page asks
through its own bridge (update:ask), which does not consult the dismissal, so the page may still draw its
"تحديث" button after a dismissal. Nobody has measured that, and this row did not look at the page after the
relaunch. That is the next measurement, not a conclusion.

Owner and next action: the shared shell's update code. Either a dismissal should expire (offer again after a
bounded interval, or when a newer version than the dismissed one appears), or the product should say what the
person is meant to do instead - an explicit "check for updates" the person can reach. The current behaviour
leaves a person who declined once on an old build with no notice, which is the state the rule about apps
updating themselves from inside exists to prevent.

The four cases about Later, measured on a build from before the fix (run 51126455699, Room 1.5.73, planted
dismissals, 2026-12-22 17:50Z). This is the baseline the fix will be read against, not a verdict on it: the
installed 1.5.73 predates the shell change. CASE A, a dismissal dated eight days ago, still silenced 1.5.75 -
"the 7-day rule is not in this build". CASE B, dismissing 1.5.73 and then offering 1.5.75, PASSED: a strictly
newer version already ignores the dismissal, so that rule needed no fix. CASE C, a fresh dismissal of 1.5.75 on
a quiet launch, PASSED: the offer stayed away, which is the behaviour the expiry must not break. CASE D, an
explicit check while dismissed, could not be driven here at all: the row sent the menu item's accelerator
Ctrl+Shift+U to the focused window and nothing came back, because 1.5.73's menu carries no accelerator - it
ships with the fix.

So the honest baseline is two rules held, one absent, one unmeasurable on this build. The script now says so
instead of blaming the build: a build writes "dismissal rules: expires after 7 days; a different version
ignores it; an explicit check forces" to update.log at startup, and dismissal-cases.ps1 reads that line - when
it is missing, CASE A and CASE D report SKIPPED (BASELINE) and the run does not fail on them (commit b94ee17).
On a build that carries the line, a silent A or D is a real failure and fails the run. Until a desktop cut
vendors the fix, every Later row measures the old shell, and this is the row to compare against.

The page path on a build with a dismissal planted (run 51126452543, Room 1.5.73, dismissal of 1.5.75 in
%APPDATA%\alhayat-room\update-dismissed.json, 2026-12-22 17:44Z). The page drew its control anyway - the press
script's readout is "pressed":{"by":"#doUpdate","product":"alhayat-room","text":"تحديث"} - and the app answered
the press with an offer: 17:44:12.160Z "feed ... lists 1.5.75; this build is 1.5.73", 17:44:12.161Z "offering
1.5.75 (Update now / Later)", seven seconds after launch. The same dismissal silenced the quiet launch path
(CASE C, 17:51:18 launch: two check lines, no offering line). So the in-page control does NOT consult the
dismissal: it is a way back for a person who pressed Later, and it is not silent.

The install half of that row is COULD-NOT-RUN, and the fault is the harness: the offer dialog reports both
buttons as one control ("dialog (win32): buttons: Update nowLater"), the page branch's named press never fired,
and after 90 s it declared "no confirmation dialog appeared within 90s" - which reads like a product finding and
is not one. The dialog was up the whole time. The press script the workflow runs - press-update.ps1, not the
press.ps1 this entry first named - now answers an aggregated dialog by geometry, accepting
a click only when a download starts, and re-raising the dialog through the page if the first half gave Later
(commit follows this entry). Re-run the row before drawing any conclusion about the install after a dismissal.

A RED ROW NAMES A FILE, NOT A CAUSE: five rows in this lane read "buttons: Update nowLater" and nothing else
because every fix was landing in tools/desktop/proof/press.ps1 while the workflow runs
tools/desktop/proof/press-update.ps1. Before editing a script this lane names, quote the command line the
workflow runs it with.

FORGE 1.0.56 -> 1.0.57, proof run 51183985244, 2026-12-22 22:18Z. The lane's owed pair, and it moved: version
before '1.0.56', after '1.0.57'. FORGE-Setup-1.0.57.exe published 21:05:37Z (102,548,110 bytes, sha256
5dc4d12f...0ccaa); the feed named it in the generation stamped 21:51:24.646Z, a 46 minute lag measured through a
failing generator (see feed-lag.log - the release-triggered run at 21:05:39 was cancelled after 4 s and the next
four failed, so that number is the queue, not the feed). The app's own log: "22:16:27.163Z feed ... lists 1.0.57;
this build is 1.0.56", "22:16:27.164Z offering 1.0.57 (Update now / Later, in the app)", then after the press
"22:18:57.764Z downloading .../FORGE-Setup-1.0.57.exe", "22:19:00.974Z sha256 matches 5dc4d12f...0ccaa
(FORGE-Setup-1.0.57.exe, 102548110 bytes)", "22:19:00.975Z installing ...: handing it to the shared apply-update
command", "22:19:00.981Z the command started as pid 3796; it waits for this process to exit, runs the installer with
/wait and /S, then starts the app again", "22:19:15.599Z start FORGE 1.0.57", "22:19:20.262Z feed ... lists 1.0.57;
this build is 1.0.57". Relaunched pid 2932. The row's verdict line: "PASS: a person pressed Update now on a
one-click install and the app came back on 1.0.57".

Two facts from it worth keeping. FORGE offers IN THE PAGE, not in a native dialog: the press readout is
"pressed":{"by":"#aethonOtaCard [data-now]","product":"FORGE","text":"Update now"}, and no dialog exists to read -
which is why the a11y probe said COULD-NOT-RUN and why the job was red while its verdict read PASS. The workflow
now treats that as a printed COULD-NOT-RUN unless a11y is required (21e8b06). And the app writes
"installing ...: handing it to the shared apply-update command" rather than the older "verified; handing the
install" - both are in the press script's handoff pattern, so neither is missed.

PROVED, the same night: the in-page control does take a person who pressed Later all the way to the new
version. Run 51165497231 (head 7969b91, Room 1.5.73 installed, a dismissal of 1.5.75 planted in both profile
names, press page), green. The lines, in order: "planted a dismissal of 1.5.75 in
C:\Users\runneradmin\AppData\Roaming\alhayat-room"; "20:46:19.820Z start Al-Hayat Room 1.5.73"; "20:46:26.536Z
feed https://datum-dl.pages.dev/version/alhayat-room/windows lists 1.5.75; this build is 1.5.73"; "20:46:26.536Z
offering 1.5.75 (Update now / Later)"; "page control pressed: #doUpdate - waiting for the confirmation the shell
raises"; "dialog (uia): pressed 'Update now' by its rectangle"; "20:46:27.654Z downloading .../Al-Hayat.Room-1.5.75-x64.exe";
"20:46:28.703Z sha256 matches 77a4aa6abb866a3f2c3a8380bb72d82a0950e687c7d5e43584d78ac634c445dd (Al-Hayat.Room-1.5.75-x64.exe,
88728882 bytes)"; "20:46:28.705Z verified; handing the install to a detached command and quitting";
"relaunched: pid 1908"; "PASS: a person pressed Update now on a one-click install and the app came back on 1.5.75".
Version before 1.5.73, after 1.5.75.

How that press was given, because it matters for the next dialog: the page control raised the shell's dialog,
UI Automation named "Update now", InvokePattern was not offered on that element and LegacyIAccessiblePattern is
not available in PowerShell 7 ("Unable to find type [System.Windows.Automation.LegacyIAccessiblePattern]"), so
the press went in through the element's own rectangle - and was accepted only because a download started
immediately after it. A geometry click without that check would be a guess with a click in front of it.

And the reason five earlier rows failed while claiming to be fixed: every press fix that night went into
tools/desktop/proof/press.ps1, and the workflow runs tools/desktop/proof/press-update.ps1. The file nothing runs
is deleted; a decoy beside the real script makes every fix look applied and every run look broken.

Also worth recording from this row: the dialog reported its two buttons as one control ("Update nowLater"), so
the row answered it with the default button and verified the answer - the app stayed open with no download,
which means the default is Later, consistent with the shell change of 2026-12-18.

## The in-page path on a build that is behind the feed, and a lag row with the generator in it (measured 2026-12-22)

Room 1.5.73 -> 1.5.75, proof run 51119313650, green, press mode page. This is the pair that matters for the
in-page control, because the installed build is deliberately older than the feed: the control only exists when
there is something newer to offer, so a build the feed calls current cannot show it. The refused run before this
one proved that from the other side - on an installed 1.5.73 with the feed still answering 1.5.73 the page read
"pressed": null with only "ادخل" on it.

Evidence, in order: "the feed this run waits on: https://datum-dl.pages.dev/version/alhayat-room/windows (the
installed build's own app-config.json)"; "the feed answers 1.5.75"; "page said: pressed: {by: #doUpdate, text:
تحديث}"; "page control pressed: #doUpdate - waiting for the confirmation the shell raises"; "dialog (win32):
pressed 'Update now' in 'alhayat-room'"; "PRESSED: page control #doUpdate, then the confirmation dialog that press
raised". Then the app's log: "feed ... lists 1.5.75; this build is 1.5.73", "offering 1.5.75 (Update now /
Later)", a download of Al-Hayat.Room-1.5.75-x64.exe (88,728,882 bytes) whose sha256 matched 77a4aa6a..., "verified;
handing the install to a detached command and quitting". Version before 1.5.73, after 1.5.75 with the package
agreeing, relaunched pid 4060.

The lag row for this pair, with the generator in it rather than only the number: 1.5.75 was published
14:26:28Z, my readings still saw 1.5.73 at 16:40Z, and the feed answered 1.5.75 by 17:10Z. The generator
(.github/workflows/downloads-page.yml) failed every attempt from 14:40Z to 16:52Z - fourteen runs - and the first
successes were 51116158997 (16:56:56 to 16:57:43), 51116259848 (16:57:23 to 17:01:38) and 51117074377 (17:01:03 to
17:06:57). So the deploy that named it landed at 17:06:57Z at the latest, 160 minutes after publish, and those 160
minutes are the shape of a failing generator plus the queue at the end of it, not the feed's normal window. A lag
taken while the generation is failing is not a baseline; a day whose generation was superseded measures the queue.
Readings are kept in /workspace/lane/feed-lag.log in the lane's own sandbox.

## Room's in-page update control is a two-step path on Windows, and both halves are proved (measured 2026-12-22)

Two rows, two starting surfaces, both green:

  dialog  run 51016406336  auto   the shell raised its own dialog on start; pressed Update now; 1.5.58 -> 1.5.67
  page    run 51023605547  page   pressed #doUpdate in the page, then the confirmation that press raised;
                                 1.5.58 -> 1.5.67, sha256 7b1f11ef..., relaunched pid 2008

The page path is two steps on Windows because the shell refuses an install its own dialog did not authorize:
Room's page applyUpdate calls AlHayatNative.installUpdate, the shell's update:apply handler calls
checkForUpdate({quiet:false}), and that raises the shell's message box. armUpdate is a no-op kept for page
compatibility, and the smoke test asserts "declining the native dialog prevents installation". So a person
pressing تحديث gets the confirmation dialog and then presses Update now; the in-page control is the start of
that path, not an alternative to it.

The first page attempt (51018968628) was red and the red was the instrument, not the product. Page mode pressed
#doUpdate and then refused to press anything else, so nothing completed the path the press had started: the log
shows "PRESSED: page control #doUpdate", no download, no sha, no handoff, and 1.5.58 read back after 606 s. Fixed
in bb8a36b, which teaches page mode to press the confirmation the page's own press raises and to say both halves
in its PRESSED line. Recorded here because a row that reads like a product failing when the harness declined to
finish the path it started is exactly the class this lane exists to remove - and because the first reading of that
red would otherwise stand as "the page button does nothing", which is false.

For anyone adding a page row for another product: check what the product's page press actually does before
declaring a mode. A page control that hands off to a shell dialog needs both presses; a page control that
installs in-process needs only the first, and page mode presses the second only if one appears.

## Al-Hayat Room's Windows updater is proven, and it has two update surfaces (measured 2026-12-22)

Al-Hayat Room 1.5.58 -> 1.5.67, proof run 51016406336, green. First installed-Windows measurement this product
has ever had; the earlier green was Android only. Installed Al-Hayat.Room-1.5.58-x64.exe (88,208,243 bytes,
sha256 700e2c9c..., which is the digest its own windows.sha256 asset carries) into
C:\Users\runneradmin\AppData\Local\Programs\alhayat-room, packaged version 1.5.58 agreeing with the exe.
Version before 1.5.58. The app's log then reads: "check https://datum-dl.pages.dev/version/alhayat-room/windows"
twice, "feed ... lists 1.5.67; this build is 1.5.58", "offering 1.5.67 (Update now / Later)", a download of
Al-Hayat.Room-1.5.67-x64.exe (88,212,609 bytes) whose sha256 matched 7b1f11ef..., then "verified; handing the
install to a detached command and quitting". Version after 1.5.67, relaunched pid 2712 from the same directory.

Two things this row found that nobody had written down:

1. The feed URL came out of the INSTALL, not the label: "the feed this run waits on:
   https://datum-dl.pages.dev/version/alhayat-room/windows (the installed build's own app-config.json)". So Room
   carries the shared shell's app-config, and the label fallback was not used.
2. Room has TWO update surfaces. The page carries its own control, "#doUpdate.go" with the buttons "تحديث" and
   "ادخل", and the shell raises its own native dialog. The proof pressed the native dialog ("pressed 'Update now'
   in 'alhayat-room'"), so the in-page #doUpdate.go path is still unmeasured. A row that presses the page button
   would be a second, separate measurement, not a re-run of this one.

For anyone pairing Room again: the release tag is alhayat-room-desktop-v<version> and the label that resolves the
install is alhayat-room (the directory name). The artifact's build.txt names commit 4f340e6 as what it was built
from, 18 commits ahead of the tag commit 0e95d32, and both carry the shared shell; the sweep pins the tag commit,
so a row's from_commit is what the tag says, not what build.txt says.

## EON's web zip is published under two tags, and the bytes differ (measured 2026-12-21)

`eon-vd94bfc1b-web.zip` exists under two tags from today:

  eon-web-v1.12.34-d94bfc1b-s2acb5bf   2251885 bytes   sha256 cec8c63d...   published 16:45:26Z
  eon-web-vd94bfc1b-s2acb5bf           2251883 bytes   sha256 c518a634...   published 09:02:06Z

Two rules read this pair and both were right about what they read. duplicate-names.mjs, carrying the
store lane's spec verbatim, calls it a duplicate: one asset NAME published more than once with
different contents. The site lane read the same releases and said it is one payload under two names -
same build, same server, a different number - which is also true. The disagreement was in the name,
not in either reading: the asset name could not tell a version-only move from a bytes-only one.

That is fixed at the asset rather than argued in the record: tools/release/publish-web-release.mjs now
names the zip `<product>-v[<version>-]<build>-web.zip`, so a version-only move produces a new tag AND
a new asset name and no rule can read the two as one payload published twice. The two-byte difference
here is the version inside the zip's own version.json moving from 1.12.33 to 1.12.34 while the build
(d94bfc1b) and the server (s2acb5bf) stayed the same, which is exactly what a version-only release is.

This entry records a pair published BEFORE that change, so the rule it was judged by is the one that
existed when it was published. Nothing was deleted and nothing was renamed: the next web cut carries
the new shape, and these two keep the names and digests they were published with.

NOT DELETED, and the reason is the identity rule rather than caution: the versioned tag is the one the feed
resolves and the one the identity rule will read. Withdrawing it reopens the version-only split that
was closed an hour before this was noticed - one version naming one artifact is what the versioned
tag now proves. The unversioned tag is the release 1.12.33 was served from, and it stays until a
deliberate clean-up has a reason that is not "there are two of them".

Clean-up, in daylight, when it is done: delete the unversioned tag's release only after the feed has
resolved the versioned one for a full day, and record the deletion here with the sha it carried, so a
later reader can tell a withdrawn duplicate from a release that never existed. The next full
generation's duplicate-names.json will name both tags with their digests; that is the record, and it
is generated from the releases rather than typed here.

## A desktop leg takes its payload by name, so a bare dispatch builds main instead (measured 2026-12-21)

The CORTEX legs (mac, linux) do not look up the newest payload: `cortex-desk-mac.yml` and
`cortex-desk-linux.yml` take a `payload` input naming a `cortex-payload-v<build id>` release, because a lookup by
recency once handed a build a payload cut at an older version with different bytes. The input is declared
`required: false` in both, so a dispatch with no inputs is accepted with 204 and the run then builds whatever `main`
holds at that sha, which is not the payload the version was packed from. The Windows leg (`cortex-desk-584.yml`) has
no payload input at all: it builds from the repo tree and takes `publish`.

The chain for a CORTEX desktop version, in order, with nothing inferred:

1. the site serves the version (`cortex-web-deploy`), and `https://cortex-datum.pages.dev/version.json` reads it;
2. `release-payload.yml` with `product=cortex` and the version - its tag is the build id the payload holds, so it
   cannot be typed at dispatch, only read back off the release it created;
3. the three legs, each with that payload named where it takes one, and `publish: true`;
4. `cortex-desk-publish.yml` with the version - the only thing that undrafts.

`node build.mjs` is part of step 1, not an afterthought: `cortex/site-src/public/` is committed, and the deploy
refuses a tree that is not the build of its own source.

## A bare spawn is the whole defect, and it is in more than one shell (measured 2026-12-21)

FORGE's proof pressed Update now on an installed 1.0.52 and the version did not move. The installer was ruled out
first: on clean windows-2022 machines the exact bytes the updater downloaded (sha 580c3f63...) exit 0 and install
under /S alone, /S /D to Program Files, and /S /D to the profile (run 50821433498). The installer's manifest is
asInvoker, no UAC prompt appears, and nothing holds the exe. What the post-mortem step in
`windows-updater-lock-probe.yml` printed is the cause in one line: the installer's command line was
`C:\Users\RUNNER~1\AppData\Local\Temp\FORGE-Setup-1.0.53.exe` with no arguments, and its window title was
`FORGE Setup ` - it opened its own window and waited for a person. A bare `spawn(dest)` is an installer asking a
human to click through what was supposed to be silent.

Where each shell stands, read off main on 2026-12-21, with the commit times that decide whether a live build has it:

| product | file:line | spawn | in the live build? | prove |
| --- | --- | --- | --- | --- |
| CORTEX | cortex/desk-src/updater.cjs:227 | `['/S','--updated']` | yes - fix 9f2e934 14:06:11Z precedes the 5.162.18 bump a93840b 14:09:22Z | 5.162.18 -> 5.162.19 |
| FORGE | forge-desk-src/main.js:336 | `['/S','--updated']` | no - fix 099c20c 13:31:17Z comes AFTER the 1.0.53 bump d75f438 13:28:06Z | 1.0.54 -> 1.0.55 |
| IDENT | sentrix-desk-src/updater.js:212 | `['/S','--updated']` | no - fix 93b8513 14:41:32Z, tree at 2.2.77, live 2.2.75 | 2.2.77 -> 2.2.78 |
| LUCID | lucid-desk-src/main.js:424 | `['/S','--updated']` | yes - the fix precedes the 1.10.107 bump (12:42:46Z); tree at 1.10.109 | 1.10.108 -> 1.10.109 |
| PRISM | prism/desk-src/main.js:508 | `spawn(bin, [])` bare | yes, and it works - PRISM 1.0.147 -> 1.0.149 is proven with it | none needed |

PRISM is the row that keeps this honest: a bare spawn is not universally fatal. It depends on what the installer
does with no arguments, which is why the same defect bit FORGE, IDENT and CORTEX and left PRISM alone. So the
sweep question is not "does this product spawn bare" but "does its installer need the switch".

One more copy is still bare and is not the shipped CORTEX shell: `cortex/site-src/desk-src/updater.cjs:149`
spawns `dest` with no arguments and labels itself `UPDATE_PRODUCT = 'omniverse'`. Nothing that ships CORTEX uses
it today, but a build that packs that tree inherits the defect. Fix it or delete it; leaving it is how this comes
back a fourth time.

No installer spawn exists in almahdy-desk-src (it only opens external links), alhayat-desktop or nur-desktop (no
JS shell in this repo, only fetch scripts and contracts), or lucid-desk-agent-src (it spawns powershell for its
agent, not an installer). There is nothing to fix in those four.

COROLLARY to the two-number rule: the version you cut WITH the fix is not the version you prove FROM - it is the
one after. FORGE proves 1.0.54 -> 1.0.55, not 1.0.53 -> 1.0.54, because 1.0.53 was cut before its fix.

## The sweep proves versions; it never cuts them (ruled 2026-12-21)

A prover that also cuts is how two lanes end up building one version number against two commits. On 2026-12-21 the
proof lane dispatched CORTEX 5.162.21's legs while the build lane was cutting the same number: the build lane's
Windows leg built 3e03db4 (run 50860046537) and created the tag, and the proof lane's leg an hour later built 6fde6f8
and was refused with "tag cortex-desktop-v5.162.21 already points at 3e03db4... and this run is building 6fde6f8".
A tag is not a release, so nothing refused the second tree earlier - the refusal arrived only at the last leg, after
a mac and a linux build had already gone green against the wrong commit.

The rule: a lane that proves asks the lane that cuts for the pair, and proves what it publishes. When a pair is
missing, the ask is "cut N and N+1", not "cut N myself". The build lane owns the cut for every product; the proof
lane owns the row.

## A proof that presses before the feed answers is measuring the feed (measured 2026-12-21)

Three runs in one day pressed Update now before the release feed had caught up, and each came back reading as a
verdict about the product. FORGE 1.0.52 -> 1.0.53, the Al-Hayat tag, and CORTEX 5.162.20 -> 5.162.21, whose first
proof (50863432010) pressed at 17:57 for a release published at 17:53:32Z. The feed was still answering 5.162.20, so
the app correctly offered nothing, and the row said COULD-NOT-PRESS about an app that was right.

The same pair, re-dispatched at 18:14 once the feed served 5.162.21, is green (50866822500): version before
5.162.20, the card offered and pressed through `.ota-card.on .ota-go`, version after 5.162.21, relaunched. Nothing
about the product changed between the two runs. Only the feed did. That is the measurement: a proof that waits out a
feed and then reports "nothing was offered" is worse than no proof, because it reports a verdict.

So the wait is a PRECONDITION, not a retry (633f98a). Before the app is even launched - because the app asks the feed
when it starts, and an app that starts against a stale feed has already made its offer or its silence - the run asks
the feed the installed build will ask and does not press until that feed answers with the to-version. It refuses with
COULD-NOT-RUN and the feed's own last answer when the window passes, and it refuses when the feed has moved PAST the
pair, because the version afterwards would then not be the one the row names.

The URL is read out of the install, not written into the workflow: app-config.json's updateBase and slug, via
tools/release/read-installed-feed.mjs, which reads the packed and the unpacked layout. A host and a slug in the
workflow would be a second answer to a question the package already answers, and the two would drift.

Still unknown: how long the catch-up is. It was under 20 minutes on 2026-12-21 (17:53:32Z publish, feed serving it by
18:13) and the window here is 600 s by default. A deploy that is slower than that is a COULD-NOT-RUN that says so,
not a press.

## A trigger that fires is not a delivery that lands (measured 2026-12-22)

IDENT 2.2.81 was published at 02:57:40Z with all its assets complete at 02:57:17Z, and the ident feed did not name it
until the generation stamped 04:11:09.429Z - 73 minutes later. Nothing was missing and nobody had to remember
anything: feed-on-release fired and feed-freshness ran at 03:40, 03:51 and 04:04, and each time it found a new release
and dispatched the generation.

What failed was the generation reaching the deploy. In that window downloads-page runs at 03:37, 03:38 and 03:45 were
CANCELLED, the 03:47 one FAILED, and the first one that finished and deployed was 04:08. So the ask worked and the
delivery did not, which is a different fault with a different owner - and it is invisible from the trigger's side,
where everything is green.

It self-heals inside the hour, so this is not urgent. What it means for anyone reading a proof: "the feed has not
moved" is not evidence that the publish path forgot to ask. Check whether a generation ran and finished before
concluding anything about the trigger. And if several releases landing in a burst reliably cancels generations, the
burst is a condition the job should handle rather than a race it keeps losing.

## Withdrawing a build does not withdraw it from the feed (measured 2026-12-21)

FORGE 1.0.55 was held at 22:05 by turning forge-desktop-v1.0.55 into a prerelease with the reason in its body.
At 22:33 the feed still answered 1.0.55. The release side was done and the feed side had not noticed.

feed-freshness.yml ran at 22:13 and concluded SUCCESS without regenerating anything:

  live feed generated 2026-12-21T20:01:33.707Z; releases published since: 0
  nothing downloadable was published after the live feed was generated - no generation, no comparison, no dispatch

The cron regenerates when a NEW downloadable release appears, and un-publishing an existing one is not a new release.
derive-downloads.mjs does drop drafts and prereleases, but only when it runs, so the flag has no effect until
something asks for a generation. A green feed-freshness run reads like the withdrawal landed and it did not.

And a forced regeneration does NOT fix it either, which is the second half and the reason this is worth writing
down together with the first. derive-downloads.mjs rule A (line 262) never moves a row backwards: when the release
list stops offering 1.0.55 the newest becomes 1.0.54, 1.0.54 is lower than what the feed already serves, and the
generator keeps 1.0.55 and records a `regression` naming what it skipped. The file's own note at line 269 already
described this exact case - "row kept 1.0.55 and recorded a regression. Three generations and a deploy later the row
was still 1.0.55". I proposed `gh workflow run downloads-page.yml --ref main` as the remedy before reading rule A;
it would have landed the same page with the same row, and that correction is the build lane's, not mine.

So a withdrawal is one of two moves, never a flag alone:
  - a forward move: publish the next build. It is a new release, so feed-freshness regenerates by itself and the
    held build leaves the row; or
  - a declaration: mark the rows unavailable with the reason (tools/release/availability-reasons.json), then force
    the regeneration. That is a deliberate act with a dispatch behind it, not a consequence of the flag.

Not fixed here, because it is the release lane's surface: the durable fix is a feed-freshness path that regenerates
when a published release becomes a prerelease, so a withdrawal cannot sit behind a skipped cron. Until then, whoever
withdraws a build has to know which of the two moves they are making.

## FORGE's Update now removed the app and installed nothing (measured 2026-12-21)

Two pairs, two from-builds, one outcome. 50868080860 (1.0.53 -> 1.0.54) and 50885265809 (1.0.54 -> 1.0.55): the
app offered the update, downloaded it, matched the sha256, logged the spawn and quit 1.2 s later. A minute after the
press the install was gone from every root the resolver looks in, and it stayed gone for the next ten minutes:

  C:\Users\runneradmin\AppData\Local\Programs:            (empty - no FORGE directory at all)
  processes that look like an installer or the app:        (nothing alive)
  temp installer still present: FORGE-Setup-1.0.55.exe (102540465 bytes)

So the installer ran and exited, having removed the old build and written nothing. It is not a slow install, not a
read taken too early, and not the uninstall outrunning the install - there was nothing left running to finish it.

The cause is the spawn, not the argument list: 1.0.54 spawned the installer while its own exe was still running and
quit on a 1.2 s timer, so the installer began replacing an install whose files were still held. `/S --updated` was
already correct and did not save it, which is why the earlier fix looked complete and was not.

The fix is the shared handoff every other shell uses, tools/desktop/shared/apply-update.cjs: a command that pings
127.0.0.1 five times so the app exits and releases its exe, runs the installer with /wait and /S, records the
installer's exit code in apply-update.log beside the installer, then starts the app again itself. CORTEX has shipped
that shape since 5.162.18 and its 5.162.20 -> 5.162.21 proof passed; FORGE never got the copy. The first FORGE build
with it is 1.0.56, so the first pair that can pass is 1.0.56 -> 1.0.57 - 1.0.56 cannot prove itself.

Unknown, and worth measuring before anyone calls it closed: whether a real desktop behaves the same way. The runner
has no interactive session and the app there is launched with a debugging port; the installer's handling of a
running app is what differs. What is not unknown is that 1.0.55, published with the old handoff, is the build every
older FORGE install is being offered.

## EON's updater is proven, and the feed URL it asked was the one the install named (measured 2026-12-22)

EON 1.12.34 -> 1.12.35, proof run 50970392333, green. Installed EON-1.12.34-x64.exe, the app checked
https://datum-dl.pages.dev/version/eon/windows, the feed listed 1.12.35, the notice offered "Update now / Later" and the
press went through the native dialog, the download matched sha256 4950d72e..., the app handed the install over and quit,
and the version after was 1.12.35 with the app relaunched from its own directory. First read after the press was
already 1.12.35 - no polling needed.

It is also the first row where the proof's feed precondition read the URL out of the INSTALL rather than deriving it
from the label: "the feed this run waits on: https://datum-dl.pages.dev/version/eon/windows (the installed build's own
app-config.json)". EON ships the shared shell, so app-config.json carries updateBase and slug and the harness can ask the
same feed the app will ask instead of guessing it. FORGE, which carries its own main process, falls back to the label and
the one router address, and its run says so.

## A fix with two halves, half-copied, is worse than no fix (measured 2026-12-22)

IDENT's Windows handoff spawned the installer with `/S --updated` and quit 1.2 s later, and its own comment said the
`--updated` half had been copied from the FORGE fix. The half that was not copied is the one that prevents the damage:
the app has to be gone before the installer touches the install. That is why FORGE 1.0.54 removed its app and installed
nothing twice, and IDENT carried the same shape with the confidence of a fix behind it.

The lesson for the record: when a fix has two halves, copying one is worse than copying neither, because the copied half
makes the code read as fixed to everyone who sees the flag. The rule that follows is the shared module and the check -
a product does not get to hand the installer over its own way, and check-installer-spawns.mjs fails a shell whose copy
drifts from tools/desktop/shared/apply-update.cjs. IDENT was moved onto it on 2026-12-22; CORTEX and FORGE were already
there.

## CORTEX's updater is proven end to end (measured 2026-12-21)

CORTEX 5.162.20 -> 5.162.21, proof run 50866822500, sweep 50866701817 green. Installed CORTEX-Setup-5.162.20-69.exe
(108443648 bytes, sha256 d7646b44...), pressed the Update now control the card/button fix created, the app came back
on 5.162.21 and relaunched from its own install directory. It is the first CORTEX build that has moved itself to the
next published version, and it is the shared tools/desktop/shared/apply-update.cjs shape doing it.

What is NOT proven by it: 5.162.19 -> 5.162.20 stays unprovable forever, because 5.162.19 predates the card/button
fix and has no pressable control - a from-build without the control is a harness limit, not a product defect. The
first attempt at this pair (50863432010) is superseded by 50866822500, not a second verdict on it.

## A fix to a self-updater cannot be proved by the build that carries it (measured 2026-12-21)

The code that performs an update is in the build that is RUNNING, not the one being installed. A 1.0.52 install
checks the feed, downloads 1.0.53, and spawns that installer from its own updater - so a fix to the updater is only
exercised one version later, by the next build that carries it as its from-build. Proving a press on the build that
carries the fix proves the old code, and is a negative control at best.

Measured twice in one afternoon. FORGE 1.0.52 carried the instrumentation for the handoff and the proof
1.0.51 -> 1.0.52 could not read a single new line, because 1.0.51 was the build doing the spawning; 1.0.53 exists
only so that 1.0.52 could become a from-build. CORTEX 5.162.18 exists for the same reason after its bare
`spawn(dest, [])` was fixed: 5.162.18 has to be installed before 5.162.19 can be reached.

So the rule for any change to an update path: it needs TWO numbers before anyone can say the update works. Cut the
build with the fix, cut one more, install the first, press, and show it reach the second. Write that reason into
the cut's message, because a version spent on instrumentation rather than on a fix looks arbitrary otherwise.

The same applies to the fleet-wide installer arguments - `/S` makes an NSIS installer silent, `--updated` makes it
relaunch the app afterwards, and neither is optional. Four products had four different argument lists on
2026-12-21: FORGE and CORTEX spawned with none at all, LUCID and IDENT with `/S` alone, and PRISM with none but on a
binary that is not an NSIS installer.

## A job with no checkout fails at 127 with a message that reads like a missing file (measured 2026-12-21)

The FORGE publish job called `bash tools/release/publish-platforms.sh` from a job that never checked the repository
out. The runner answered `bash: tools/release/publish-platforms.sh: No such file or directory`, exit 127, and
publish-platforms refused - so `forge-desktop-v1.0.50` stayed a draft while its build had passed every check. The
file exists in the repository, mode 755; the workspace it was looked for in was empty.

The same shape had already been seen in that job and been worked around rather than fixed: its token guard carried the
whole rule of `tools/ci/require-secret.sh` written out inline, with a comment saying the job has no checkout so the
script is not there. That workaround is why the missing workspace survived to the step that publishes - the symptom was
patched one step at a time instead of the cause. Ten prism publish jobs (prism8-11 and 13-18) carried the identical
shape, calling `tools/release/refuse-existing-release.sh` from a job with no checkout.

Rule, and it is the one gate-lessons.md already states: in a job that stages artifacts the checkout goes FIRST and the
downloads go after it, because `actions/checkout` cleans the workspace by default and a checkout placed after a
download deletes what was downloaded. `check-workflows.py` now refuses a job whose run calls a repo script and which
never checks the repository out, and `workflows-can-run.yml` plants both directions.

Reading the message correctly matters: "No such file or directory" from a repo script in CI is a statement about the
workspace, not about the file. Check for a checkout before checking whether the path exists.

## Where two files carry the version, one of them is not the source (measured 2026-12-21)

FORGE's page version lives in two places in aethongroup/forge: `VERSION`, a plain file, and `public/version.json`,
the document the site serves. forge-site-deploy.yml reads `VERSION`, writes it into the staged tree's version
document, and then refuses when the two disagree. On 2026-12-21 a bump that moved version.json to 1.0.51 and left
VERSION at 1.0.50 was refused with "version: version.json 1.0.51 vs build.json 1.0.50" - a correct refusal about a
defect the bump itself created.

The shape, and it is the third time it has appeared in one day: when two files carry one fact, one of them is not
the source and the other is a copy that will drift. The deploy should DERIVE the served document from the source
rather than compare two hand-written copies and refuse when they differ. A comparison catches the drift at deploy
time, which is better than serving it, but it still makes a person update the same number twice.

Two other instances from the same day, for the pattern rather than the specifics:
- products.json declared forge `content_addressed: false, stamped_in_tree: true` while every other product with a
  derived id declared the opposite, so the payload pack refused a tree whose id its own bytes already derived.
- CORTEX's desktop version had two owners - `cortex/desk-src/package.json` and the payload the desktop wraps - and
  the payload workflow resolved it by pushing an automated bump to 5.162.16. The lesson is the same: name the one
  source, and let everything else read it.

## push.sh pushes the local branch, so a commit made on a detached HEAD has nowhere to go (measured 2026-12-21)

Four pushes in a row were refused as non-fast-forward, and the first explanation was wrong. The story that fitted the
symptom was "another lane is writing main every few seconds" - surface-record and lucid commits really were landing
minutes apart. It was not that. The clone was on a detached HEAD (a `git reset --hard refs/remotes/<remote>/main` keeps
it detached when it starts detached), so each commit landed on a detached commit while `tools/ci/push.sh` pushed the
local branch `main`, which still pointed at the commit from before the reset. Every push was a non-fast-forward against
the branch, and the remote tip had been stable the whole time - two `git ls-remote` reads six seconds apart returned the
same sha.

What made the wrong story convincing: the refusals were real, they were reproducible, and another lane genuinely was
writing main - just not between the fetch and the push.

Rule: after any `git reset --hard refs/remotes/<remote>/main`, run `git checkout -B main HEAD` before pushing, or check
that `git branch --show-current` prints `main` (empty output means detached). The bypass receipt push.sh writes says
`branch: HEAD` in exactly this case, which is the tell that the receipt and the push ref are two different things. A
non-fast-forward refusal is not evidence of a race: compare `git log --oneline -1 main` with `git log --oneline -1 HEAD`
before believing one.

## FERRY's update dialog belongs to the running instance, not the process you launch (measured 2026-12-21)

FERRY is the one product whose update offer is a native dialog rather than a card in its own page, and the
Windows self-update proof cannot find that dialog inside the process it launches.

Observed, run 50760074365, FERRY 0.1.14 -> 0.1.18 on windows-2022:

- FERRY's own `update.log` said `offering 0.1.18 (Update now / Later)` - the offer was made;
- a UI Automation search over **every** button owned by the process the proof launched found none
  (no `dialog:` line, which is what that search prints when it finds any);
- the Win32 enumeration of that process's windows, and of the child `Button` windows under them, found
  none either;
- the page behind the dialog is FERRY's own renderer and exposes no update control: its buttons are the
  hotspot screen's ("Choose files", "Choose folder", "Show my code").

So the offer is drawn by something other than the process the proof launched - the app handing off to a
second instance, or a helper owning the box. The same app updated successfully on run 50751687879
(0.1.14 -> 0.1.18, PASS) when the press was `AppActivate("FERRY by DATUM")` followed by ENTER, which is
also evidence that the dialog exists and is reachable by window, just not by process.

Anyone automating or assisting FERRY has to find the window **by its title**, not by the process it
launched. And ENTER is not a general answer: the shared shell changed the dialog's default button to
Later on 2026-12-18 (2022d1ac2), so a press that relies on ENTER now means "not now" on any build cut
after that date. The proof's Win32 pass acts only on a window whose title names the product, and prints
the windows that do name it when it finds nothing.

**Settled on run 50763122060, which updated 0.1.14 -> 0.1.18.** The dialog belongs to the FERRY instance
that is already running, not to the process the proof launched - FERRY is single-instance, so a second
launch hands off and exits while the first shows the box. The proof's own line says it: searching by the
launched process found no buttons and printed the window that names FERRY (`'FERRY by DATUM'
[Chrome_WidgetWin_1]`), and then, searching the whole desktop by title, the dialog's own window `FERRY`
gave up `Update now | Later` and the Win32 pass clicked `Update now`. UI Automation still found nothing,
because that pass only searches the process it launched.

So the rule for anyone automating or assisting FERRY: find the window by its title across the desktop, not
by the process you launched, and press the button by its text - `Update now`, not ENTER.


## datum-dl.pages.dev carries no sentrix row, so the console's Android link cannot leave the Worker (measured 2026-12-19)

`ident-console/src/068-GET_PAGE.mjs` links "Download for Android" at
`https://aethon-dl.aethongroup.workers.dev/latest/sentrix/android`. Every other user-facing link of that
kind now points at `datum-dl.pages.dev`, which is the host every shipped desktop updater asks and the one
that is not carrying 95% of the account's Worker request budget.

It cannot move yet, and the measurement is the reason rather than a preference:

- `https://datum-dl.pages.dev/latest/sentrix/android` answers 302 onto `/dl/sentrix/android`, which answers
  **404**;
- `.products.sentrix` is **null** in that host's `versions.json` - there is no sentrix row at all;
- `https://aethon-dl.aethongroup.workers.dev/latest/sentrix/android` answers 302 onto
  `ident-android-v2.2.71`'s APK, so the Worker is the only host serving it.

What is still unknown: whether SENTRIX is meant to be a row in the generated feed at all. It is absent from
`tools/release/products.json`, which is what the Pages feed derives its rows from, and the Worker answers the
name anyway - so this is either a product missing from the feed's product list or a route the Worker keeps
for an old name. Until that is settled, the link stays where it works, and the note beside it in the console
says why so the next person does not try again without reading this.

## 1,034 translated values sit where their app cannot read them (measured 2026-12-15)

`tools/release/i18n_misplaced_sweep.mjs` counts a value that is in a pack file and unreachable by the reader, in
four shapes: shadowed (a duplicate key, so the last one wins and the earlier translation is gone), non-string (an
object or array where the reader expects a string), orphan (a key the English reference does not carry, so no code
path ever asks for it), and stray (a non-English literal outside the dictionary object). The tool had never
finished a run - it threw `refKeysSet is not defined` on the first product - so this is the first measurement of
the class, and the numbers are the tool's first real output.

Measured on the tree at `55ee3321`:

| product | packs | rows | shadowed | non-string | orphan | stray | reference |
| --- | --- | --- | --- | --- | --- | --- | --- |
| CORTEX desk | 104 | 488 | 56 | 0 | 432 | 0 | 1,156 keys, 114 of them in packs and not in the reference |
| CORTEX site | 104 | 488 | 56 | 0 | 432 | 0 | the same 1,156 |
| PRISM | 97 | 57 | 0 | 0 | 57 | 0 | 633 keys, 1 in the packs and not in it |
| LUCID | 105 | 1 | 0 | 0 | 0 | 1 | its English pack carries 0 keys while the packs carry 332 |
| EON | 97 | 0 | 0 | 0 | 0 | 0 | no English pack, so no reference |

The two CORTEX rows are one key space counted twice: `cortex/desk-src/app/i18n` (.js) and
`cortex/site-src/public/i18n` (.json) carry the same locales and the same keys. Its 488 rows are 432 orphan rows
over 95 distinct keys in 80 locales, plus 56 shadowed rows from a single key - "The new version is not available
yet..." - written twice in each of 56 packs.

Checked against the files, not only against the tool: the sample orphan key is absent from `en.json` (`has(key)`
is false), and the sample shadowed key appears twice in `af.json`.

Reproduce:

    node tools/release/i18n_misplaced_sweep.mjs --json /tmp/misplaced.json

Deliberately not a gate. A run that reds with 1,034 rows on its first day teaches everyone to skip it, so no
workflow calls it yet. Wire it into `i18n-source-gate.yml` when the count is small enough that one new finding is
visible; until then this table is the count, and this file is where it moves.

Not known yet: which of the 95 orphan keys a person would keep (an orphan can as easily be a key the code should
be asking for as one to delete), and whether LUCID's empty English pack is a defect in the pack or in how the
sweep finds it.

## 134 release jobs write their release with the repository's default token (measured 2026-12-15)

`tools/ci/org-gate-scripts.py` rule `release-write-on-default-token` fires on a job that runs `gh release
create` with `GH_TOKEN` set to `secrets.GITHUB_TOKEN` or `github.token`. Measured on the org tree at
`478b716f3`: **134 jobs in 131 workflow files across five repositories** - aethon-desktop 102 jobs in 99
files, prism 28 in 28, overdrive 2 in 2, almahdy 1 in 1, lucid-island 1 in 1. All 134 are frozen in
`tools/ci/org-gate-scripts-baseline.json`, so the scan reports them as known rather than as new; the baseline
only shrinks, and this class is deliberately not being paid down tonight.

Reproduce:

    python3 tools/ci/org-gate-scripts.py --baseline tools/ci/org-gate-scripts-baseline.json

Why this is a supply-chain question and not a lint style. The default token is minted per job from the
workflow's `permissions:` block, so the authority to publish is exactly "any workflow in this repository that
declares `contents: write`". It is the same identity for every workflow, so an asset it publishes cannot be
attributed to one workflow, one app or one approval, and a workflow that only builds can hold the same
authority as the one that publishes. `RELEASE_TOKEN` is a separate credential held as a secret: publishing
requires that secret, it can be rotated or revoked without touching every workflow, and a build job that never
needs it never holds it. LUCID, IDENT and REDLINE already publish this way.

Two ways out for a job on the list, and only two:

- publish with `RELEASE_TOKEN` (the shape `lucid-build-android.yml` and the redline publish steps use), or
- if the job writes no release at all, say so where the local lint reads it - `# release-guard-ok: <reason>` on
  the `GH_TOKEN` line or within the three above it, which `tools/ci/lint-release-guard.py` honours.

Not known yet: how many of the 134 are dispatch-only jobs rather than publishers, how many publish to a public
downloads repository rather than a private build-proof release, and whether prism, overdrive, almahdy and
lucid-island hold a `RELEASE_TOKEN` secret at all (only aethon-desktop's use of it is measured). Order worth
taking first: aethon-desktop's 99 files, then prism's 28, because those two are 97% of the class.

## Code search returns zero for strings that are in main (measured 2026-12-13)

`sx-app-lang` appears three times in `android/sentrix/assets/app.js` on main - read through the contents API,
not through search. The same string through `search/code?q=sx-app-lang+repo:aethongroup/aethon-desktop` returns
`total_count: 0`, twice, and a second string returned 0 as well.

So a zero from code search is not evidence that a file or a string is absent, for this account, in these
repositories. Any conclusion drawn tonight from "code search found nothing" is unproven until the tree has been
re-read through the contents API. This is the same class of defect as a gate that reads a missing value as a
pass: the instrument answered, and its answer was not a measurement.

## 313 of 769 jobs declare no timeout, and 36 declare one too long to catch a hang (measured 2026-12-13)

Two runs hung for two hours on the morning of 13 December - `feed-on-release` on "Ask the feed workflow to run
now", and the downloads-page `page` job on "Ask datumhq to move the pins this generation changed" - and nothing
alerted. A hung run is `in_progress`, not `failed`, so every alarm that watches conclusions stayed quiet while
the feed sat a release behind and looked scheduled.

Measured on the tree at `01160912d`:

- **769 jobs in 434 workflows. 313 declare no `timeout-minutes`, across 190 workflows.** All 313 are recorded
  in `tools/ci/job-timeouts-baseline.json`; the rule (`tools/ci/lint-job-timeouts.py`, wired into
  `hygiene-checks.yml` with its own fixture) reds on a new job without one and on a recorded job that has since
  gained one, so the baseline can only shrink.
- **59 of the 313 poll, dispatch or wait** - `gh run view`, `gh run list`, `gh workflow run`, `sleep`, a retry
  loop, a bounded `curl`. Those are the ones that can hang, and they are the order to pay the 313 down in. A job
  that runs a script and exits needs a timeout to catch a runaway, which is a different defect.
- **34 jobs declare more than 60 minutes** (36 at the time of writing; the two measured below are now 45 and
  40), which is longer than a hang check can catch anything. Two measured:
  `windows-installer-first-install-sweep.yml::sweep` declared 180 minutes against 14 completed runs whose
  maximum was 35 and whose median was 4 - lowered to **45**; `ident-desktop-release.yml::build` declared 150
  against 20 runs, maximum 26, median 6 - lowered to **40**. Both are the polling shape, so they were the two
  most likely to hang, and both numbers now sit a little above the worst run ever observed rather than far
  above it. A timeout is satisfied by writing 360, and at that point every job has one and none of
  them catches a hang.

**A third state, and its first real firing.** A run that ends `cancelled` is not a run that passed, and
nothing in the repo treated it as a finding: a job cancelled by its own timeout, or by a concurrency group,
left no trace beyond the word. The feed/CI watch now checks three states - failed, still in progress past 90
minutes, and cancelled - and asks of a cancellation whether a later run of the same workflow concluded success
for the same commit. Its first real firing was on 13 December at 06:50:43Z, on the workflow built to say which
run covered a cancelled commit: `A cancelled run says which run covered its commit` concluded **cancelled**
itself. The instrument's first catch was itself.

**What was fixed, and what is only recorded.** `feed-on-release` now has a 15-minute job timeout and `timeout 30`
on each `gh` call in its dispatch step; downloads-page's `page` job has 25 minutes and the same bound on its
pins step. The other 311 gaps and the 36 long timeouts are recorded, not fixed.

## Two products' signing keys are repo-scoped on a public repository (recorded 2026-12-13)

Not a defect that broke anything. A known limitation with a named fix, recorded here so the next person does not
have to rediscover the shape of it.

**What it is.** Five repository secrets have no twin in the `signing` environment: `FERRY_KEYSTORE_B64`,
`FERRY_KS_PASS`, `REDLINE_KEYSTORE_B64`, `REDLINE_KEYSTORE_PASSWORD`, `REDLINE_KEY_ALIAS`. On 12 December the
keystore surface was cut from "any workflow on any branch, no approval" to "main only" by deleting 21 repo-scope
duplicates whose same-name twin was already in the environment; these five were left because they had no twin.
Measured 2026-12-13: the environment holds 24 secrets covering AH, ALMAHDY, FORGE, LUCID, MISHKAT, ORION, SENTRIX
and STASH, and no FERRY or REDLINE entry of any name. The five are still repo-scoped, last written 2026-12-11 and
2026-12-12.

**What it costs.** The repository is public, so any job running on `main` - a push, a pull request from a branch
that has landed, a workflow a contributor adds and a maintainer merges - can read FERRY's and REDLINE's signing
key and the password that unlocks it. Nothing has gone wrong; the exposure is the shape of the repository, and it
is the same exposure every other product had until 12 December.

**What closes it.** Moving those five into the `signing` environment, which is what was done for the other eight
products. That needs the keystore files themselves, and they are not in our storage - so the work is "find or
regenerate the FERRY and REDLINE keystores", not "move five secrets". Regenerating one means re-signing that
product's released APKs, which is a release decision rather than a five-minute migration. Anyone who reads this as
a copy-paste job will find out at the wrong moment.

**What is not done.** The two proof runs that would confirm the environment can sign for a product without a
repo-scope copy - a keystore check reading FORGE from the environment, and the IDENT lane signing from it - have
never started. Neither has a verdict, so the environment path is proven for the eight products only by the fact
that their duplicates were deleted.

## A version document can be answered a generation old, and the `.json` form for a day (measured 2026-12-13)

Measured on `datum-dl.pages.dev` at 02:08Z on 13 December, with the feed at generation
2026-12-13T01:52:01.539Z:

- `/version/<product>/<os>` answered `cache-control: public, max-age=60`.
- `/versions.json` answered `public, max-age=60`.
- The `_headers` rule for `/version/*/*.json` sets `max-age=300, stale-while-revalidate=86400`, so the
  `.json` form of the same document may be answered from a copy up to a day old while the client
  revalidates behind the user's back. That rule sits directly under a comment saying stale-while-revalidate
  is deliberately not used on a version row, because a stale row reads as "no update available". The
  comment and the rule disagree, and the rule is what ships.

**FIXED IN THE GENERATOR, 13 December 2026 - not yet observable.** The owner is the site lane
(agent-01M8C8YCMMQVS87D72D79BXS6G, "AETHON site continue"): it owns `tools/release/derive-downloads.mjs`, it
made the alias rule a note rather than a failure, it added the shrink guard, and it regenerates the page.
Main routed this to it on 13 December 2026 at 04:12Z with the measurements below.

Fixed in aethon-desktop `8b5081bdc`: the `/version/*/*.json` block now reads
`Cache-Control: public, max-age=60` with no `stale-while-revalidate`, the extensionless `/version/*` stays at
60, and the comment above the rules now names this rule instead of describing a policy it did not follow.
The guard is `tests/dl-version-headers.mjs`, and it is written against the generator's own rule text rather
than a committed `_headers`, because a test of the generated file would pass while the generator wrote
something else. It asserts the block carries no `stale-while-revalidate` and a max-age of 120 or less, keeps
`/version/*` at 60, and reads the row twice at 0s and 180s with a new generation published at 120s, requiring
the second read to carry the new generation; run against the old rule it fails at "a version row must not
carry stale-while-revalidate (found 86400s)".

It is fixed in the generator and NOT yet on the wire: `_headers` is written at publish time, so the rule
reaches the site on the next generation of the feed. Until then a client asking for the `.json` form can
still be told it is up to date for a day after a release lands - the same shape as Al-Hayat's pointer saying
16 while 2.7.4 was published, with a longer fuse, and worse than a plain stale cache because
stale-while-revalidate answers the client while the refresh happens out of sight. Verify against the
generation stamp on the deployment address, not against the clock.

**Do not verify this a minute after the merge.** The `_headers` are generated, so the rule only reaches the
site on the next generation of the feed. Until that generation lands the `.json` form keeps answering from
a copy up to a day old, and a measurement taken in between finds the old header and looks like a fix that
did not work. Verify against the generation stamp on the deployment address, not against the clock.

What the fix has to satisfy, so it cannot be closed with a shorter number and no fixture:

- no `stale-while-revalidate` on the `/version/*/*.json` rule, and a max-age short enough that an update
  is offered within a minute or two rather than five;
- a fixture that reads the `.json` form twice across the old window and requires the second read to be the
  new generation - a fixture that only ever reads once proves nothing about a cache;
- a check that the rule text for that path no longer carries `stale-while-revalidate`;
- the extensionless `/version/<product>/<os>` max-age=60 stays as it is: the link gate settles 65 seconds
  against it, and that number is measured and proved. Changing it breaks the gate silently.

What that means for anything that reads `/version` and acts on it: the answer may be one generation
behind, and on the `.json` form it may be a day behind. Ask the deployment address when the question is
"did this deploy land" - it is uncached by construction and answers this run's own generation stamp. Ask
the alias when the question is "what does a client see", and say which of the two you asked.

The lag is real and was measured the same night: run 49053256118 deployed at 01:54:08Z and its own
address `a6eb7997.datum-dl.pages.dev` answered this run's stamp at 01:54:08Z, while the alias still
served the previous generation at 01:54:58Z. The link gate read the alias in that window and redded a
deploy that had landed. It now reads the version document from the deployment address, the link from the
alias, and holds until the alias reports this run's generation - and a wait that times out is
could-not-run, not a failure.

## A lane pinning an older setup kit than the one already shipped (recorded 2026-12-12)

The Windows lane in `ident-desktop-release.yml` embedded **kit-v6** while the lane that published `ident-v2.2.24`
(`sentrix-desk-2216.yml`) embedded **kit-v9**. The difference is not cosmetic: v6's `host/SetupForm.cs` builds the
payload argument as `"/S /D=\"<dir>\""` for every payload, and v9 reads the payload's own `aethon-dform=` version
key and passes the form that payload parses (`/S /D=<dir>` unquoted and last for `raw`). A 26.18.0 payload parses
`/D` itself and keeps the quote marks, so under v6 the folder it was given was one that cannot be created and every
install was refused with 3 - all four odd-path folders, plain ASCII with a space included.

What that cost, and what it did not:

- 2.2.24, the build a person can install today, was made with v9 and installs correctly. Nothing shipped was broken.
- the next Windows release would have shipped a host that cannot install anything. It was caught by the odd-path
  gate on run 48960445413 and cleared on 48960542209 after the pin moved to v9: all four installs exit 0 with the
  app in the folder they were given.
- the drive colon in the payload's own marker line (`[D\a\_temp\...]`) was the console encoding mangling the
  record, not the path. The instrument was wrong; the source (`SetupForm.cs` in both kits) and the run under v9 are
  what settled it. The command-line poll added to catch the host's argument named the host's own process line, not
  the payload's, so it proved nothing either - a capture that misses its subject is not evidence of absence.

The lesson: a build detail that decides what a person downloads is part of the release, so a lane has to pin it the
same way it pins a builder, and the release note now names the kit and its sha256 so the next reader can see which
host built the file without opening the workflow.

## A gate that dies before it reaches its subject reads as the subject failing (recorded 2026-12-12)

Three instances of one class, and the class is the finding: a check whose failure happens before it
measures anything still shows up in a run list as the thing it was checking failing.

1. **The odd-path installs in ident-desktop-release.yml, 2026-12-09 to 2026-12-12.** The step "A folder
   with a space and a folder with an Arabic letter" failed in runs 48352947274, 48425426738 and
   48426090511, and every one of them failed as a PowerShell parser error before a single install ran:
   `ParserError ... Missing closing '}' in statement block`, from a `foreach` over the Add/Remove entries
   that was opened and never closed (line 52 of the step). For four days "the Windows lane is red" meant
   nothing about Windows. Closed in 8af393621, which makes the next run the first one whose answer to
   that question is evidence.
2. **A SIGPIPE in the ORION gate.** The producer exited on a closed pipe and the gate reported the check
   as failed rather than as unread.
3. **A frames glob that read a name the gate never wrote.** The glob matched nothing because the earlier
   step wrote a different name, and an empty match was scored as a bad frame.

What separates this class from a real failure is a measurement line. A gate that can fail before it
measures must print what it measured and with what input, so the log says "4 installs attempted, 4
landed in the folder they were given" and not only a verdict. A red whose log carries no measurement of
its own subject is NOT MEASURED, whatever the step is called.

Two cheap rules that would have caught instance 1 on the first push:

- a workflow step in a scripting language is parsed before it is trusted: one run of that step's body, or
  a syntax check of the extracted block, is cheaper than four days of a red that means nothing;
- braces and quotes in a long PowerShell step are a balance, not a style: the count of `{` and `}` in the
  extracted `run:` block is a one-line check and it was 26 against 25 for four days.

## The public app catalogue we measured on 9 December cannot be located (recorded 2026-12-11)

On 9 December a public catalogue was read at `/apps` on the console host: 524 apps and 61,823 operations
(62,094 the next day), 107 apps naming a licence and 417 naming none, exclusions answered at
`/api/apps/why?q=`, and a "Show more apps (40 / 524)" button that took 13 clicks to reach the end. On
11 December `/apps` answers 404 on that host.

What was checked, and what each check rules out:

- the live console script (1,284,109 bytes, byte-identical to production) contains no `/apps`, no
  `api/apps`, no `Show more apps`, no `operations`
- the artefact of the 9 December deploy itself - run 48295782788, 2026-12-09T11:52:21Z, `ident-console-build`,
  still unexpired, a 1,266,514-byte `worker.mjs` - contains none of them either, so the console worker did not
  serve the catalogue on the day it was measured
- Cloudflare holds one version and one deployment of the `sentrix` worker, so there is no dated route history
  to reconstruct the page from
- the Android app's offline `catalog.js` is the template library and node reference (33,540 bytes), not 524 apps
- `datumhq.pages.dev` and `aethonforge.pages.dev` answer 404 for `/apps`, `/apps.html`, `/app`, `/catalog` and
  `/integrations`
- no workflow in this repository asserts "Show more apps" or `/api/apps/why`, and memory holds no record of
  the reading

So the surface was either outside this repository or was not the host that got recorded, and **nothing we
ship today regressed because of it: there is nothing to restore.** The 9 December numbers are not evidence
about what we ship and should not be cited as such until the surface is identified.

`console-versions.yml` (read-only) lists every version of the worker with its script bytes and sha, and says
`NOT DISTINGUISHED` when a preview probe cannot tell a route from a missing path - it is kept as the way to
ask that question about any worker, not as evidence about this one.

## A correct classifier existed, with a test, and nothing ran either (2026-12-12)

`tools/release/sentrix-site/console_checks.py` decides which inline scripts a page ships and which the page's
own CSP blocks, and it already knew that `<script type="application/json">` is a data block rather than a
script - the rule the live check got wrong and stayed red on for two days. Its test,
`tools/release/sentrix-site/test_console_checks.py`, proves exactly that case.

Nothing imported the module and nothing ran the test. So `tools/sentrix-console-verify.py` grew a second copy
of the rule, that copy hashed data blocks, and the console's CSP check reported a defect that did not exist
while the test that would have caught it sat unexecuted in the tree.

**The lesson is not "write tests". It is "wire them to something that runs".** A test nobody executes is a
comment with a file extension, and it is the same disease as the alarms that were failing unread for two days -
one level down, because the thing that would have caught the failure was itself never run.

Fixed on 2026-12-12: the live check imports the shared classifier, and the console-verify workflow runs that
module's test as well as the check's own self-test.

## The SENTRIX src gate could not test its own update path (2026-12-10 to 2026-12-11)

`tools/device/sentrix_src_gate_run.sh` proves the in-app update by building a fixture build, installing it,
and then installing the artifact over it. From `d8f3af65` (2026-12-10, when the device run became a script)
the fixture was pinned at `VC=20 VN=2.2.12`, while the artifact is whatever the dispatch asked for (default
vc=17; vc=18 in the run that found this). Installing the artifact over that fixture is a **downgrade**, and
Android refused it:

    adb: failed to install apk/sentrix.apk: Failure [INSTALL_FAILED_VERSION_DOWNGRADE: Downgrade detected: Update version code 18 is older than current 20]

Run 48798041942 (2026-12-11T14:02Z) is the only run that executed this gate in that window. It went red at
step 9, so steps 10-16 - the paint check, the inset check, the keyboard and landscape shots, the opening
sequence, the signing check and the update path itself - never ran.

**Anything citing this gate's update-path results between `d8f3af65` and `b8a7cfb5` is citing a gate that
could not test, not a product that could not update.** The red row means the fixture was the wrong way
round.

Fixed in `b8a7cfb5`: the fixture is built at `versionCode VC-1`, so fixture to artifact is a real upgrade
for any vc the lane is dispatched with, and a vc with no lower number is NOT MEASURED with both numbers
named rather than a downgrade attempt. The downgrade refusal stays as the backstop for the case where two
builds of the lane genuinely disagree.

## Release numbers that are checked against nothing (opened 2026-12-11)

`tools/release/tree-version.sh` compares a release's dispatched version with the version in the product's
tree. These products declare no tree in `products.json`, so their number is compared against nothing and the
script says so with a SKIP that names the product. A SKIP nobody counts becomes scenery, so the debt is here
with an owner for the real comparison. This list may not grow a fourth member without someone deciding it
should.

| product | why there is no tree | the comparison that does exist, and whose it is |
|---|---|---|
| Al-Hayat | `alhayat-desktop/` holds only the site fetcher | the dispatched version against what `alhayat-789.pages.dev` actually serves - the Al-Hayat lane's |
| Nur | `nur-desktop/` holds only the site fetcher | the dispatched version against what `nur-bpc.pages.dev` actually serves - the Nur lane's |
| ORION | no desktop directory at all | the dispatched version against its payload's `version.json` - the ORION lane's |

Not to be fixed by making `tree-version.sh` reach a live site: a check that depends on a deploy fails when
the site is down and passes when the site is wrong in the same direction as the dispatch. Each lane asserts
its own number where it can be asserted.

## The 0xC0000005 first-install crash was fleet-wide, not IDENT's (measured 2026-12-11)

Run 48724537319, at commit 83089e65, against the Windows installers the download feed was serving at
05:57 that morning, each hash-checked against the feed and then installed twenty times on a clean runner
with the install, its registry keys and its uninstall entry removed before every attempt.

**Which image those numbers came from, because it decides what they mean:** every one of the twenty per
product ran on `windows-latest`, which that day resolved to **windows-2025-vs2026/20261129.326** (the
runner's own `Image: windows-2025-vs2026` line). So this is a number about one image family, not a mix -
and it is the family the installer crashes on: the release lanes' own pin comment records 2 of 24 legs
crashing on win25-vs2026/20261129.326 against 0 of 8 on win22, which is why the release legs are pinned to
windows-2022. The release probes that will produce the after-numbers run on **windows-2022**
(CORTEX 48729798511: `Image: windows-2022`, win22/20261129.381). Before and after are therefore two
populations, and a product whose probe is green on win22 has not been shown green on win25 until it is
measured there. Re-measuring these eight on windows-2022 is the only way to compare like with like.

> **Withdrawal, 11 December 2026, 09:20 EET: the install-detection half of this table is withdrawn.**
> It was measured with `tools/release/first-install-probe.ps1` as it stood at 83089e65. That version's
> version read searched all of `%LOCALAPPDATA%\Programs` and `%ProgramFiles` for the first
> `resources/app/package.json`, and when the read threw it set `installed = false` without saying so - so
> a found install could be printed as an install that never happened, in a sentence that contradicted the
> install path printed above it. EON's lane then measured 20 of 20 installing on the same code path on the
> same day, with the path printed: `C:\Users\runneradmin\AppData\Local\Programs\eon\EON.exe`, plus a
> second root this probe never searched at all, `%LOCALAPPDATA%\eon-updater`. A probe that cannot see an
> install reports it as absent, and this one did.
>
> What still stands: crashes were observed - exit -1073741819 at 0.7 to 1.7 s, on
> windows-2025-vs2026/20261129.326, twenty attempts per product. Those are real events on that image.
> What does not stand is the count of them as a rate, and the words "left nothing installed", because the
> instrument that counted both halves could not tell an install from a blind search. Read every number
> below as provisional and the install column as withdrawn until it is re-measured with the probe that
> says where it looked.

### Second measurement, 11 December 2026, 09:34 EET: the install column, measured again

With the version read scoped to the install the attempt actually found, an unreadable version reported as
COULD NOT MEASURE instead of as a missing install (`4ebd7534`), and an archive reader that could open a
real asar (`8cb45cf6`), the products the table below calls broken were re-measured on freshly built
installers, `publish: false`.

| run | product | attempts | crashed | did not install | version read from the installed app | install path |
|---|---|---|---|---|---|---|
| 48736865094 (job 149819344917) | Al-Hayat 2.6.14 | 20 | 0 | **0** | **`2.6.14`, wanted `2.6.14`** | `C:\Users\runneradmin\AppData\Local\Programs\alhayat\Al-Hayat.exe` |
| 48736861803 (job 149819329857) | ORION 0.5.4 | 20 | 0 | **0** | **`0.5.4`, wanted `0.5.4`** | `C:\Users\runneradmin\AppData\Local\Programs\orion\ORION.exe` |

**Instrument for the Al-Hayat row, quoted from the log's own first line:**
`first-install-probe.ps1 sha256 de0f692f4e951585a31ff1f24356f04711f752b9410565e245a0f2953a1f3e5e ;
read-asar-version.mjs sha256 8ea7450b5867155dbbc9053b567bada644ebae49a91b905e98fa5984e8198c87 ;
run at 2026-12-11T07:31:43Z`

The ORION row is its own re-run on the working reader, `probe target: ORION-0.5.4-x64.exe 99947548 bytes
sha256 b1e33316ab91087dc1ee162ff116b22be355d7b8bf179c1c5dd705e451ec16ed`, log line
`attempt 1: read version '0.5.4' out of ...\orion\resources\app.asar`. An earlier ORION run (48735258277)
established the install without the version, and that line is gone from the table rather than rewritten in
place - the run ids above are the runs whose numbers are quoted.

Both install, twenty times out of twenty, on a machine with nothing installed, with the app's own version
read out of the archive it put on disk. The table below says they leave nothing behind; that was the
probe, not the installer - and the probe needed three fixes before it could see, each one found by the run
before it.

### Third measurement, 11 December 2026, 10:07 EET: the whole fleet, on the image the releases use

Sweep run **48730937049** (job 149799830660), `windows-installer-first-install-sweep`, twenty true first
installs per product against the **published** installers, image **windows-2022**. Result line:
`every published Windows installer survived every first install`.

```
product version    attempts crashed installed
forge   1.0.28        20       0        20
eon     1.12.16       20       0        20
lucid   1.10.13       20       0        20
ident   2.2.24        20       0        20
prism   1.0.122       20       0        20
cortex  5.87.1-r29    20       0        20
redline 0.8.41        20       0        20
nur     0.1.5         20       0        20
alhayat 2.6.13        20       0        20
orion   0.5.3         20       0        20
```

Two hundred first installs, zero crashes, zero failures to install. This does not say the table below was
wrong about the crashes: it says the crashes it recorded came from **windows-2025-vs2026/20261129.326**,
and on windows-2022, which is what the release legs are pinned to, they do not reproduce on any of the ten.
The image is part of the finding, and a number without its image is not a fleet number.

**Instrument:** `windows-installer-first-install-sweep` as it stood at this run's commit, whose install
detection is its own inline loop rather than `tools/release/first-install-probe.ps1` - which is why it read
`installed True` for orion and alhayat while the shared probe was reporting nothing installed. Two
instruments, two answers, one night; the sweep's is the one that was right.

| product | crashed / 20 | bytes | sha256 |
|---|---|---|---|
| cortex  | 8 | 99150848  | 5d251e13da36d7afc968ee247b7d25659b03c59cf3a4aa65ca1bac9ee2ae61ee |
| lucid   | 6 | 82037173  | 64e95800862fe54dd0c48826218f86b58fa44c2091c430c809d2cd18ab6e397f |
| nur     | 4 | 90125915  | 75c46dab1679af3b2cf5298846ebed63aa37f4ceb3ba2af47e84377711c09fed |
| orion   | 4 | 94133245  | 6af44c98a0fd1c7a96948e2aa601c6f16b52383c937ee6788e8ab90d6c151818 |
| forge   | 3 | 95860582  | 9a168de2cad8ddf9bc96e253a00de1a8956a29bbf9d442529b7359efb8142a1f |
| eon     | 3 | 82038605  | 592f889167db3950f621026bdbc5e23717093c7ce6a2ec546b4598bc28227244 |
| alhayat | 3 | 81968935  | 85fe65f5b2a214b9ddaaa8b6168bfcb50c948e9a2c09c30aee00e706a4a4259e |
| prism   | 0 | 124046608 | 984d123cdd604e4ccd96ca13937a36e18d05b4dc974ea552f8f87fdc9c281c3b |

**Instrument for the table above:** `tools/release/first-install-probe.ps1` at commit `83089e65`, which
printed no identity of its own - the first version of this probe that signs its work is later the same day.
Every number in that table is therefore a number from a script at a commit, not from "the probe", and two
of its sentences were later shown wrong.

Measured 8, crashed on a first install 7, clean 1. Every crash was exit -1073741819 (0xC0000005) between
0.7 and 1.7 seconds in, and left nothing installed; every attempt that survived finished in 4.6 to 11.2
seconds. One install of these bytes therefore passes roughly 80 to 85 times in a hundred, which is why a
single-install check read green on every one of them and why the defect surfaced only where users hit it
repeatedly. IDENT was not the patient; it was the product whose users complained first.

The signature matches the one already recorded below for Sentrix 2.2.1, and the fix that took IDENT to
twenty clean first installs is the electron-builder bump past 26.12.0 (the payload's NSIS template reads
the per-user Programs path into a fixed-size buffer, and that block only runs when HKCU has no
InstallLocation, so only a first install can reach it). Each product's own re-cut is the proof for its
own bytes; until a product's probe log says "attempts 20, crashed 0, did not install 0", its row above
is still what its published installer does.

What a gate now requires: the Windows leg puts that probe log on the release as
`<PRODUCT>-<VERSION>-windows-probe.log`, and the job that makes a release public downloads it and refuses
in three named ways without it (8f532fa3). A missing probe is exit 3, not a pass.

## Where proof lives: a release asset is durable, an artifact is not

The probe log above is a release asset for a reason that is easy to get backwards: it is the only place it
outlives the run. Measured on 2026-12-13 - `GET /repos/aethongroup/aethon-desktop/actions/permissions/artifact-and-log-retention`
answers `{"days":3,"maximum_allowed_days":90}`, and the Windows leg's own artifact (`lucid-198-win`) expired
three days after the run that made it. A release asset does not expire.

The rule, so it is not decided again per product: evidence that a person or a later audit may need - the
probe log, a readback, a proof picture - lives somewhere durable, which in practice is the release asset. An
artifact is for the gate's own use inside the run, where the publish job reads it minutes later. Three days,
or ninety at most, is not the life of a release people download for months, so moving proof into an artifact
is moving it to where it will expire.

And a `.log` beside a release is not clutter when the body says what it is. The Windows leg writes
`First-install probe for these bytes: attempts 20, crashed 0, did not install 0` into the body, read from the
log it just wrote, so the file reads as evidence instead of as something that leaked. A log with no attempts
line gets no claim: the body stays silent rather than asserting a result nobody measured.

FORGE is the open case in the other direction - its probe log is an artifact the publish job reads minutes
later and it is never put on the release, so its proof stops existing three days after each run.

## Where the SENTRIX update-check source actually is: one file, and three copies of deployed artifacts

The update check reads `/releases/latest`, which is whatever landed last in the repository, and it stripped
only a leading `v` from the tag. SENTRIX's tags are `sentrix-v2.2.13`, so the check answered "the update
feed has no version" about the product's own newest release. Fixed on 11 December in four places, and the
four are not the same kind of thing:

| file | what it is | what a future rebuild does to a fix made there |
|---|---|---|
| `sentrix-desk-src/src/release.js` | real source | keeps it |
| `ident-console/src/012-enc2.mjs` | the deployed console script, split at top-level boundaries | `ident-console/build.mjs` refuses: `FAIL: the rebuild is 1270534 bytes, the deployed script is 1269320` (sha 86d090a4 vs 7cea5549). It unblocks when the console is deployed and `provenance.json` is re-recorded - not before. |
| `sentrix-engine/port/worker.ported.mjs` | generated by `sentrix-engine/port/build-port.py` | overwritten. **Measured 2026-12-27**: the script now takes `--base`, `--src` and `--rev` as arguments (no `/tmp` or sandbox-home default), and the CSP it carries is read from the base rather than asserted against a literal - the literal was a snapshot of one afternoon and failed for the right reason every time the page changed. Run against the recorded as-found worker (`sentrix-engine/production-as-found/2026-12-12-as-found-worker.mjs`), this checkout and rev `6082d79`, it produces 1,467,088 bytes, sha256 02de5730…, against the committed 1,095,601 bytes, sha256 888ac759… - 2,824 differing lines, and the difference is bundler helper renames (`__defProp22`, `__name222`, …), i.e. two different builds of the same source. So the transform is reproducible and **the base is not**: the live worker the committed copy was ported from was never recorded in this repository. To make this tree reproducible, the live worker must be captured beside the as-found copy and named in the port's invocation. |
| `sentrix-engine/deployed/worker.mjs` | the deployed Worker script (see `sentrix-engine/deployed/PROVENANCE.md`) | nothing in this repo writes it; no workflow deploys it either |

So the fix is committed in four places and **live for nobody** until the Worker and the console are
deployed. The console's build refusing is the intended state: a green build would claim the deployed script
carries a fix it does not. Whether the Worker's source comes into this repo is an open decision elsewhere;
this entry only records what the repo is today.

## A reusable workflow does not inherit secrets, and an empty one answers 401

`desktop-release.yml` is called with `uses:` from four workflows (Al-Hayat, EON, Nur, ORION). It reads
`secrets.RELEASE_TOKEN` to write the release tag. A reusable workflow receives **no secrets unless the
caller passes them**, so inside it that value is empty, and an empty `Authorization: Bearer` is a 401.

Symptom, 11 December, EON run 48746212096, linux leg, step "Publish the Linux assets":
`COULD-NOT-RUN: reading tag eon-desktop-v1.12.17 was refused with 401, so whether it exists was not
measured and nothing is created`.

Why it matters more than the fix: before the tag step named its status, the same condition read as "the tag
does not exist", and the step would have gone on to create one - or died in the create with its stderr
discarded, which is exactly the exit-4-with-no-message that EON's earlier run 783fff27 produced and that
nobody could explain. The same trap is in every reusable workflow in this fleet that reads a secret, and
none of them would have said 401 out loud.

Fix (`4cf8adb0`): `secrets: inherit` on the `uses:` call in each caller. The callee needs no declaration
when the caller inherits.

## The installation token may only write a ref at the current tip of a branch

Measured on 11 December 2026 with one workflow, one commit and one set of permissions, so that only the
token differed:

| write | `${{ github.token }}` (installation, `contents=write`) | user token (`RELEASE_TOKEN`, `contents: write`) |
|---|---|---|
| draft release, no target (lands on the tip) | 201 | - |
| draft release with `target_commitish` = an ancestor commit | **403 `Resource not accessible by integration`** | - |
| tag ref at an ancestor commit | **403 `Resource not accessible by integration`** | **201** |
| tag ref at main's tip | 201 | - |

The refusals carry `x-accepted-github-permissions: contents=write; contents=write,workflows=write`, so they
are not a permission block, not a ruleset (the only one here is on the default branch), not an environment,
and not the rate limit - the rate limit says "API rate limit exceeded for installation" and this does not.

That single rule explains every 403 of the night: a publish creates its release with
`--target "$GITHUB_SHA"`, the SHA the run was dispatched at, and this fleet rebases `main` constantly, so by
the time a ten-minute build finishes that commit is an ancestor and the create is refused. IDENT and FORGE
published because they are fast enough that their commit was still the tip; CORTEX builds for ten minutes
and lost the race every time. Two different error messages, `API rate limit exceeded for installation` when
the budget really was spent and `Resource not accessible by integration` when it was this, were reported for
hours as if they were the same thing.

What a publish path does about it (cortex-desk-584.yml, `bc8ded89`): create the tag at the end of the build
job with the user token while the built commit is named, create the release against that existing tag with
no `--target`, and delete the tag on failure as well as on success when no release exists behind it. The
download feed is built from the releases API, so a tag with no release behind it is invisible to the world
until the release exists - that is what makes an early tag safe rather than a leak.

**Cost to keep in view:** `RELEASE_TOKEN` is the secret that should be narrowed, not widened. It is used in
those three write steps only - never for reads and never for run-status polling, which is what exhausted its
rate limit on the night of 10 December.

## LUCID on Android: main thread blocks at launch under load

Observed on the google_apis emulator during the 1.9.10 build (run 47615341041 and earlier): the app's
own main thread (the app process, not the WebView renderer) skipped 164 frames - about 2.7 seconds -
right after the WebView process came up, and the input dispatcher timed out waiting 5001ms for a focus
event. The system put "LUCID isn't responding" on screen with Close app and Wait.

Not new in 1.9.10. The control run (47614101019) rebuilt 1.9.8 from its own v67 payload on the same
image and showed the same dialog with 384 skipped frames, so the shipped build blocks worse than the
new one. The dialog appears on some runs and not others for both versions, which is consistent with a
runner under load making an existing startup cost cross the watchdog threshold.

Named (run 47618505504, trace `anr-2-1.txt`): the main thread is parked in
`android.graphics.HardwareRenderer.nSyncAndDrawFrame` - native
`android::android_view_ThreadedRenderer_syncAndDrawFrame` in libhwui, waiting on a condition variable
for the render thread to finish a frame. The Java frames above it are the ordinary draw path
(`ThreadedRenderer.draw` -> `ViewRootImpl.performTraversals` -> `Choreographer`). The thread is
`state=S` with low CPU, so it is waiting, not spinning. The same launch logged `Skipped 514 frames`
(about 8.5s at 60Hz), so the wait is seconds long on an emulator with software GL.

Layer: the Android native shell's rendering pipeline. Not main-process JS and not the renderer's pack
load, which is why the desktop builds do not show it (median time to first body text over CDP:
1.9.8 1697ms, 1.9.10 1747ms, three warm runs each).

Still unknown: whether this is only software-GL emulation or whether the first screen draws something
heavy enough to stall a real phone. Answering it needs a hardware-accelerated device.

Gate: the workflow fails only when two consecutive launches both show the dialog, so a busy runner
cannot block a release and a build that reliably blocks its main thread still cannot ship.

## A deploy from a stale local copy silently reverts production

The datum-dl worker was edited locally from a copy older than what was deployed. Deploying it put an
old `omniverse-v` prefix back as CORTEX's desktop tag family, and `/latest/cortex/windows` went from
serving CORTEX-Setup-5.81.0.exe to resolving an APK-only 4.6.1 tag and answering not_available.

Check: before deploying a worker or a config, read the live version and diff it against the local file.
A hash of the local file proves nothing on its own - the file has to be compared with what is running.

## A route derived from the release feed can name an artifact that is not there

Returning `lucid-android-v1.9.10` to draft left `/version/lucid/android` and `/latest/lucid/android`
still advertising that tag, because the feed cache (600s) outlived the release state. The tag still
exists, but its assets are not publicly downloadable from a draft, so every client that followed the
route got a 404 on the file itself.

Check: after any draft flip, fetch every route for that product and HEAD the URL each one hands out.
Unpublishing is not complete until the feed cache is invalidated in the same operation (bump the cache
key). The reverse case - a published release whose upload has not landed yet - is the same bug, and
publish-last is its upload-shaped twin.

## `?refresh=1` does nothing (fixed 2026-12-06)

The datum-dl worker had no refresh handler, so `?refresh=1` was a no-op and `verify-published.mjs`'s
"warm" step warmed nothing - it read the cache and reported the site. Reading `?refresh=1` as "the
cache was repopulated" was wrong for a whole night of checks.

The worker now honours `?refresh=1` on `/version/...` and `/latest/...`: it skips the 600s feed cache,
repopulates it from GitHub, and answers `cache-control: no-store` so the refresh answer is not itself
stored. Deployed 2026-12-06 as worker version `0e871e18-bbea-44ef-9e58-14a437c5357b`.

A publish or a draft flip no longer needs a deploy to be verifiable: fetch the route with
`?refresh=1`, then fetch the plain route and HEAD what it hands out. The cache key bump is still there
for an emergency. The worker's source now lives in the repo at `tools/release/datum-dl-worker/`,
because a local copy outside it is how production was reverted once already.

## The site's `/dl/<os>` redirect drops the query string, so `?refresh=1` never reaches datum-dl (found 2026-12-07)

`lucid-web/_worker.js`'s `handleDl` answers with a fixed location and no query string, so a
`?refresh=1` appended to a download link is discarded at the redirect. The worker's own refresh
handler is then only reachable by calling datum-dl directly, and every link we hand out carries
the 600 s feed-cache window with no way to bypass it from the link.

Confirm a publish by warming the worker directly and then reading the plain route:

    curl -s 'https://datum-dl.aethongroup.workers.dev/latest/lucid/android?refresh=1' -o /dev/null -w '%{redirect_url}\n'
    curl -s 'https://lucid-aethon.pages.dev/dl/android' -o /dev/null -w '%{redirect_url}\n'

Fixed in the site worker on 2026-12-07 (`33d773b`: `handleDl` forwards `url.search`, with
`tests/lucid-dl-route.mjs` refusing the shape). It rides the next web build; measured live the same
minute, the deployed redirect still dropped the query, so until that build lands warm datum-dl
directly. A stale link is not evidence that a release did not land.

## A workflow that points at a gate in another workflow has no gate

`cortex-desk-581.yml`'s Windows smoke test ends with "UI flows are gated in the linux-ui job on the
same shared code". That job exists in `cortex-desk-511.yml` and `cortex-desk-512.yml` and does not run
as part of the 5.81.0 release, so CORTEX 5.81.0 for Windows shipped with no UI-flow gate at all: only
the window title, the clean close and the payload read-back were checked.

Check: a gate that names a job, a workflow or a script must run in the same workflow run, or its
evidence must be attached to the release. `cortex-desk-582-linux.yml` runs the UI flow itself
(`tools/release/cortex-linux-uitest.js`) so that sentence is true for that release.

## CORTEX on Linux logs one `net::ERR_FILE_NOT_FOUND` while the UI works

Seen in run 47619687207 (first CORTEX Linux build, 5.82.0): the app's own output carries
`Error: net::ERR_FILE_NOT_FOUND` from `SimpleURLLoaderWrapper`, once, about 21 seconds in - after the
language switch and the start menu, around the time Calculator is started. Everything the gate checks
still passed: the shell painted, the title bar and its three controls worked, the language catalogue
listed 98 entries, the registry held 26 apps, the start menu opened with 167 nodes, and Calculator
put real text on screen. The error names no URL, so the file is not identified yet.

Check next: run the packaged Linux app with `--enable-logging --v=1` and read the loader line that
precedes the error, or compare the packaged `app/` tree against the references the running page makes
(`performance.getEntriesByType('resource')` filtered to entries with `transferSize === 0`).

## Windows installer payload crash 0xC0000005 (Sentrix 2.2.1, 2026-12-06)
- What happened: the styled Setup host reported "payload exit -1073741819" on both attempts of the first
  setup run, in one Sentrix 2.2.1 Windows run (47642892879), with a Pillow-written icon.ico. A rebuild with an
  ImageMagick icon.ico passed every gate and published (run 47643932548).
- What was ruled out: planes=0 in the ico header. PRISM 1.0.60 shipped with a planes=0 icon, and the controlled
  run 47645644511 (payload built with the Pillow ico, the same ico patched to planes=1, and the ImageMagick ico,
  3 silent installs each) had no failures and no crash events. Limit: that test started the payload directly,
  not through the styled host.
- Cause: unknown. Published build verified; no recurrence so far.
- Decision already made, for whoever runs this next: on the next 0xC0000005 anywhere in a Sentrix release run,
  run the full styled-Setup install three times with the Pillow ico (do not publish from it), and read the
  Windows Application event log (Id 1000, "Faulting module name") for each attempt. The release gate itself
  keeps the host log and screenshots, not the Windows event log, so add the Id 1000 read to the setup step
  before that test (the pwsh block in ico-crash-test.yml shows how). Do not gate builds on icon header fields
  until that test points at one.

## BUG: Setup host stalls instead of showing an error when the install folder is unwritable (found 2026-12-06)
- Seen in the throwaway failure-path run 47646780085: AETHON_SETUP_DIR pointed at a drive that does not exist (Z:\...).
  The host log stops after "ui styled", no error screen appears, and the process runs until the test's 120 second
  limit kills it (hang-screen.png in the artifact).
- Wanted: the host shows a clear error on screen, says which folder failed, and stops or lets the person pick
  another folder. No stall.
- Fix in the next Sentrix version (the Setup host kit, not the app). Test to add to the Setup gate: run the
  installer with a bad folder (a missing drive, and a read-only folder) and require an error message on screen
  (screenshot plus the host log line "fail ...") within 20 seconds and a non-zero exit, in place of the timeout path.
- Fixed in setup-kit-v8 (release asset 862971365, sha256 eb2680b05b94e7b8c9174da616319fc34356eb80b13c0b22d801c04946e99d91).
  Two changes: the wizard waits for the folder check with a 15 s deadline and, when it expires, shows a localized
  sentence, disables Next and tells the host (ui/wizard.js, autoFail); and the host takes that message as its own
  failure - exit code 1, the sentence written to %TEMP%\aethon-setup-ui-error.txt, an x-error screenshot, and a
  close when AETHON_SETUP_AUTOCLOSE=1 (host/SetupForm.cs, UiFailed). Before that the host logged the message and
  exited 0, which is an error path that reports success.
- The gate step is in sentrix-desk-2216.yml ("The wizard's failure branch - a folder check that cannot answer ends
  the run, it does not hang"): default folder on a drive that does not exist, wizard driven in Arabic, requiring a
  non-zero exit inside 60 s, "auto wait gave up", "auto failed: folder", "fail ui", the Arabic sentence on disk,
  an x-error screenshot, and no "install start". An unreachable drive cannot answer, so the deadline is the only
  way out and the proof is deterministic rather than timing-dependent.
- v7 of the kit shipped a wait whose condition was caused by the action that came after it, so the branch fired six
  seconds in, for the wrong reason and with the wrong message (run 48678639575). A wait whose condition is caused by
  the action that comes after it is a timeout with a good excuse.
- Status: fixed and gated. The gate step has not yet been seen green in a completed job - it was skipped in every run
  so far because the three-run loop failed first - so treat the fix as designed and measured in parts, not as proven.

## aethon-dl: every /latest check is a Worker invocation, and a static rule would not be

Observed 2026-12-09 from the Worker's own Analytics Engine dataset: aethon-dl took 22,620 requests
between 00Z and 15Z, of which /gh was 11,850 and /latest 11,050. Every /latest request is a 302 with
an empty body - no file is served - so half the router's spend that day produced a redirect and
nothing else. The caller was Node's default user agent, 10,250 requests, from AS AWS 16509 in PDX and
SEA plus 6,400 rows written before the ASN column existed. Bursty, not steady: 2,350 in the 07Z hour,
700 the next, 1,600 at 09Z. Attribution is still open - cf-connecting-ip now goes into blob10 of the
dataset, so the next sweep can be named instead of inferred.

The design, held and not built: /latest/<product>/<os> for the 12 products x 2 platforms that actually
have an asset (24 rules) can be a static redirect rule in the Pages project rather than a Worker
invocation. The pin already rewrites the feed on every release, so it writes those 24 exact rules at
the same moment, and nothing else moves: a missing OS segment, an unknown product or an iOS ask still
falls through to the Worker, so the helpful errors survive, and both HEAD and GET are served by the
rule.

Why it is not built tonight: aethon-dl has no assets directory, so a static _redirects rule cannot
exist in that Worker without the project gaining one - a change to the deploy config, not a code
change. And if the caller turns out to be our own code (the Sentrix every-minute cron is the open
question), the first fix is to stop that, which makes the redirect an optimisation rather than a
rescue.

Build it when: the caller is anonymous and keeps calling, or /latest is still a fifth of the router's
requests after the poller question is answered.

## The Pages Functions budget: 47,568 requests today, and no way to attribute them to a project

Measured 2026-12-09, 00:00Z to 15:25Z, from `pagesFunctionsInvocationsAdaptiveGroups`
(account 958e5017e0e74e6858938ea978382ae9). The total for the day at that point was 47,568.
It is not attributable to a project, and the reason is in the API rather than in the data.

The dataset's complete dimension list, read from the schema, is: `date`, `datetime`,
`datetimeFifteenMinutes`, `datetimeFiveMinutes`, `datetimeHour`, `datetimeMinute`,
`datetimeSixHours`, `scriptName`, `status`, `usageModel`. There is no project, host, path or route
dimension. The account has exactly two Pages datasets, `pageShieldReportsAdaptiveGroups` and this
one, so no other Pages dataset carries a project name either. The Pages API returns UUIDs for
project ids (`datum-dl` is `3f57235c-bf6e-47d6-8328-1d18b37dc4b2`), which are unrelated to the
8-digit `pages-worker--<id>-production` script ids, and the Workers scripts API returns no
`pages-worker` entries at all, so neither side can be resolved into the other.

Per script, same window, with the status mix:

```
  16,969  pages-worker--25943317-production  16,935 success, 25 clientDisconnected, 9 scriptThrewException
  15,991  pages-worker--26174079-production  15,988 success,  1 clientDisconnected, 2 scriptThrewException
   9,493  pages-worker--25386785-production   9,479 success, 14 clientDisconnected
     983  pages-worker--25431495-production
     927  pages-worker--26164573-production
     897  pages-worker--26079351-production
     895  pages-worker--26001681-production
     529  pages-worker--25782353-production
     454  pages-worker--25330250-production
     267  pages-worker--25332871-production
```
plus `pages-worker--26174079-preview` 113, `pages-worker--25943317-preview` 62, and three scripts
under 15.

The hourly shape of the top four, 00Z through 15Z:

```
  25943317: 1454  947  825 4002 3401  775  361 1221 1497 1582  258  218  157  239   4  28
  26174079: 3549 1365    2 3275 1297    0  555  199 2050 1863  586  378  691  171   4   6
  25386785: 1582  163  277  209  130   48  213  198  543  720 1788 1188 1680  675  51  28
  25431495:   98   20    3   77   72   27   12   50   41  101  143   46  131   98  55   9
```

Two things worth keeping. All four are effectively dead from 14Z (4 and 28, 4 and 6, 51 and 28, 55
and 9), so the 47,568 is mostly history and not a rate the account is still paying. And two of them,
25943317 and 26174079, carry an overnight burst in the same hours as the aethon-dl one, 03Z and 04Z,
at 4,002 and 3,401 and at 3,275 and 1,297. That is the same phenomenon on the Pages side rather than
a separate steady poller.

Caveat for whoever picks this up: the 47,568 is unattributed. Do not attribute it by matching a
script's counts against per-host zone analytics until the numbers look alike. A coincidence of counts
is not a mapping, and a mapping built that way cannot go red when it is wrong, which is worse than no
mapping. What would settle it is a source that carries the project alongside the script, such as the
Pages dashboard read per project.

## The static /latest rules are only as fresh as the last Worker deploy

The rules are generated from the release feed in `dl-worker-deploy.yml` and
`dl-worker-push-deploy.yml`, and written into the Worker's assets directory in the same pass that
writes the feed, which is what stops the two disagreeing at deploy time. What they are not is
attached to a release. `dl-worker-push-deploy.yml` fires on a push that touches
`tools/release/datum-dl-worker/**`, `dl-worker-deploy.yml` is `workflow_dispatch` only,
`feed-on-release.yml` dispatches `feed-freshness.yml` and nothing else, and no workflow or schedule
dispatches `dl-worker-deploy.yml`.

So before 2026-12-09 a release reached `/latest` through the Worker's own 600s feed cache. After the
static rules landed, a static rule wins over the Worker, and the rule keeps pointing at the version
that was current at the last deploy until something deploys the Worker again. A new product or
platform is not affected, because its path has no rule and falls through to the Worker. A version
bump on an existing path is.

`dl-route-watch.yml` compares the live routes against the feed and runs on release, so a stale rule
turns that alarm red instead of passing quietly. A red alarm is not an update path.

Fixed on 2026-12-09 in b3e8946: `feed-on-release.yml` now dispatches `dl-worker-deploy.yml` next to
the feed refresh, so a release regenerates the rules from the same feed within a minute. Proved
without cutting a release, because that workflow has `workflow_dispatch`: a hand run (48336116693)
started both the feed refresh (48336152777) and the router deploy (48336157122), where before it
started only the first. The deploy that ran under it produced a new Worker version
(29d8af84-697e-4a5f-af18-02cd2509a2c9, deployed 15:22:58Z) whose regenerated rules named the newest
published release on the path that has one, and the 60 live /latest URLs were identical before and
after.

## The 60-URL proof covers one host, and saying so matters

Every "60 URLs identical" capture in this file is about `aethon-dl.aethongroup.workers.dev` and
nothing else. It is a strong statement about that host and a silent statement about the rest, and on
9 Dec it was quoted back as if it covered all download URLs in the fleet, which it never did.

What it does not cover: `aethongroup.pages.dev`, which is a 301 to `datumhq.pages.dev` for every path
(`tools/SITE-GATE.md` says so, and the desktop apps use it as their auth base).

The history of this paragraph is the lesson, so it stays in. On 9 Dec a report that
`aethongroup.pages.dev/latest/lucid/android` had started 404ing was checked against the Pages
deployments of `aethongroup` and `datumhq`, no `/latest/` was found in twenty of them, and that was
written up here as a host that had never served the route. The report was right and the write-up was
wrong, twice over.

Wrong the first time: a Pages deployment's file listing does not include `_redirects`. `datum-dl`'s
current deployment lists 150 files with no `_redirects` and no worker or function, and its `/dl/...`
routes answer 302 with a "Redirecting to ..." body from exactly that file. So "not in the deployment"
was never evidence that a route did not exist, on the very host this file had already inspected.

Wrong the second time: the correction that followed said the route was served by a Worker route on
`datumhq.pages.dev`. That cannot be true either, because a `*.pages.dev` hostname belongs to
Cloudflare and a Worker route cannot attach to it. The site lane then checked its own record: 26
deployments today, every one carrying a commit the repo holds, and eight of them probed between
11:59Z and 13:47Z all answer 404 on that path. So the original reading stands: the links published on
the three old hosts have been dead since 6 December, when those hosts became 301 shells, and tonight
is the first time they have worked.

What is true now, probed rather than reasoned: `datumhq.pages.dev/latest/lucid/android` answers 302 to
`datum-dl.pages.dev/latest/lucid/android`, which 302s to the worker, which serves the 1.9.97 APK;
`aethongroup.pages.dev/latest/lucid/android` reaches the same place in three hops and answers 206 on a
one-byte range request. On that host `/dl/...`, `/version/...` and `/versions.json` still answer 404,
so only the `/latest/` family has been restored there.

A deployment list is not a route table, and neither is a plausible mechanism. When two lanes disagree,
each can be right about its own evidence, and only a probe settles which reading holds.

A capture should always name its host. A number that is true about one host, stated without one, is
the thing that gets quoted as if it covered everything.

Where a person can actually tap a download today, swept from the published sites rather than the
repo: 59 download links across ten published Pages roots, all of them on
`aethon-dl.aethongroup.workers.dev`, plus 6 relative `/dl/` links on `lucid-aethon.pages.dev`. Zero
download URLs name `aethongroup.pages.dev`. The only references to that host in published pages are
one CSP `script-src` entry on cortex-datum and eight prose links on datum-policies.

One dead link found in that sweep, on `lucid-aethon.pages.dev`: the Android button's `href` is
`/dl/android` and that path answers 404, while `/dl/mac`, `/dl/mac-intel`, `/dl/windows` and
`/dl/linux` on the same host answer 302 to the worker. An Android visitor to the LUCID web app taps
a dead link.

## A silent desktop install always lands in English

Observed in run 48601568372 (10 Dec, desk 2.2.16): the rename step launched IDENT-Setup.exe with /S
and AETHON_SETUP_AUTO=ar. The host's own log recorded "wizard lang en dir D:\a\_temp\upd", the install
finished with exit 0, and the app came up reading back "LANG en|" - localStorage sx-lang=en and an empty
document dir. The same host with its wizard walked (AETHON_SETUP_AUTOCLOSE=1, AETHON_SETUP_AUTO=ar, ja,
es) applied ar, ja and es in the three-run step of the same job, so the language input works and the
silent path is the part that ignores it.

Layer: the styled setup host in the release-asset kit (asset 839052604), the /S path. Under /S the host
does not read AETHON_SETUP_AUTO and falls back to en, writes setup-language.txt = en, and the app's first
launch follows that file. Nothing in the app is wrong here: it applies the language the file names.

Still unknown: whether the silent path ignores the other AETHON_SETUP_* inputs too (AETHON_SETUP_DIR is
honoured - the install landed in the requested folder), and whether the kit's silent path has a language
input at all.

Gate: the CI rename step now drives the wizard instead of /S, so this defect no longer blocks a release.
A silent install from a shop or a coworker still comes up in English, which is the path nobody in CI runs.

## A publish that waits for the other platform can only end as "cancelled"

Observed on 2026-12-10 in run 48667566933 (`lucid-build-win.yml`, "LUCID desktop build and publish -
windows"). The `win` job started 22:57:24Z and the run ended at 23:37:37Z, 40m13s later, as `cancelled`.
Nobody cancelled it: the check-run's annotations (job 149584708541) carry "The job has exceeded the
maximum execution time of 40m0s" beside "The operation was canceled.", and the job carries
`timeout-minutes: 40`.

The step it died in is "Publish the draft, now that this platform's bytes are checked". It loops up to
90 times, 30 seconds apart, reading the draft release for `.exe`, `.AppImage` and `.deb`, and publishes
only once all three are there. At the cut it was at check 37/90, printing `exe=1 appimage=0 deb=0` on
every pass: the Windows installer and its sidecar were in the draft and the Linux pair never arrived.
The two steps after it ("Ask the download feed to rebuild", "Verify the route this platform serves")
were skipped. The `always()` artifact upload still ran: `lucid-198-win`, 82,361,682 bytes, artifact
16467912728.

The Linux side was already dead. `lucid-build-linux.yml` ran twice that night (48662050250 at 22:24:40Z,
48663590730 at 22:33:31Z) and both failed at step 5, "Build Linux packages, read the real UI and
publish". No Linux run was in flight between 22:57Z and 23:37Z; the next one started at 23:42:31Z and
failed too. So the wait was polling a release that could not change.

Why this is a defect and not just a timeout: 90 x 30s is 45 minutes of waiting, and about 21 minutes of
build and verify happen before the loop starts, inside a job allowed 40 minutes. The loop can never
reach its own FAIL line ("the release never received every platform's assets"), so whenever the other
platform is missing the run always ends cut off and the reason it ended is never printed. The workflow's
own concurrency comment says "a cancelled release must be visible as cancelled, not as a gap". It is
visible, but the word reads as a person stopping the run, and that is how it was read tonight before
anyone fetched the annotations.

What to change, both halves:

- bound the loop by the time actually left in the job rather than by a fixed count, so the loop exits
  with its own sentence instead of being cut off, and give the job a timeout larger than build plus wait
  so that sentence has room to print;
- fail fast when the sibling platform's run has already failed, instead of polling a release that cannot
  change. A loop that waits on something already dead wastes the whole budget and then reports nothing.

Left behind: release `lucid-desktop-v1.10.10` is still a draft (created 2026-12-10T23:18:24Z, two assets,
the `.exe` and its `.sha256`, `published_at` null). Nothing later published it, so it is a Windows-only
draft that no Linux route serves and no download link reaches.

Still unknown: why the Linux build failed at step 5 in those two runs. Not investigated here.


## ORION's plural form sets cannot say what 17 languages require

Found 2026-12-11 in orion-web, before any further fill work, because every fill written against the
current shape bakes the defect in. The packs are keyed `_zero`/`_one`/`_other` only, so a language that
distinguishes more categories has nowhere to put them: Arabic needs `two`, `few` and `many`, and be, cs,
cy, ga, lt, pl, ru, sk and uk need `few` and `many`. With one/other/zero, Arabic is served the `other`
form for 2 and for 3 to 10, which is wrong grammar in the language the product is most likely to be
read in.

This is a source-shape defect, not a translation gap: no amount of filling fixes it, and a fill written
now has to be rewritten when the shape changes. The reshape is ICU plural templates with
zero/one/two/few/many/other, chosen per language from the categories that language actually has, with
the page selecting by the CLDR rule rather than by a count test.

Rules for whoever takes it:
- do not hand-write the Arabic (or any other) plural forms as part of the reshape. The language lane is
  putting those behind a native check, and a reshape that fills them in passing would put unreviewed
  grammar into the packs under cover of a structural change.
- the reshape lands with the existing ratchets re-taken deliberately in the same commit, and with
  check-packs' key-space record re-recorded (`--record-keys`), because every key changes.
- the singular of each form set is worth a check while it is open: `sr pl_cores_one` carried "jezgara",
  the genitive plural, where the singular is "jezgro". That one cell is fixed in orion-web (lang/sr.json
  and its provenance mark moved to `agent`); the class of defect is what this entry is for.

Order: ahead of any further fill work. Fill against the current shape is work that will be thrown away.

### The family the page reads, and the two defects under it (2026-12-11, measured)

The entry above describes the shape from the packs' side. The page's side is different, and the
difference is the more useful fact.

`cph()` in `index.html` reads `plf_<family>_<band>` - base `plf_cores`, suffix `_one` - with
`plf_<family>_two_p` for the Arabic dual, falling back to `_other` then `_one`, and then to the bare
numeral. Fourteen families: apps, boots, chars, cores, files, folders, items, langs, lines, mins, secs,
strings, windows, words. Seven bands, so 98 `plf_` keys per pack.

Measured on 2026-12-11:

- 1 pack of 97 carries any `plf_` key: `ar`, 98 of them.
- 96 of 97 carry none. They carry `pl_cores`, `pl_f_items`, `pl_n_chars`, `pl_ws_windows` instead, a
  second family in a shape the page never asks for.
- 83 of those 96 already carry the matching `pl_` nouns, so the words exist and the lookup does not
  reach them.
- 13 families are reachable from a call site. `strings` (211 cells) is not: nothing asks for it.
- Of the 18 `CNT` entries: 17 have a call site and `lng_total` has none; 16 are reached through
  `cnts`/`tf`/`tn` so a form is selected; `languages` is rendered with `t()` plus a replace in the
  picker, so its family is never consulted.

**Defect A - the noun comes from the family cell.** `st_count`, `arc_created` and `arc_extracted` take
their noun from the family cell, and the family cell is absent in 96 packs. A search count renders as
"12"; an archive line as "Wrote x with 3". These are the `plf_` cases, and because the nouns already
exist under `pl_` in 83 packs this is a lookup repair rather than a translation job.

**Defect B - the noun is inside the sentence.** The other 14 of the 17 carry the noun in their own
sentence, `cores`, `secs` and `windows` among them. A bare "2" on the System Monitor line therefore comes
from the pack's sentence, not from a missing key. This one is a content fix across 96 packs and needs
native review; no key added anywhere will fix it.

Plural project's starting counts: 14 families, 7 bands, 98 keys per pack, 2,743 reachable cells over 13
families.

One route is already refused: aliasing `plf_<family>_<band>` to its `pl_` equivalent was tried on real
packs and produces a doubled noun in 83 locales - de "Kern Kerne", ru "ядро ядер", sr "jezgara jezgara" -
because those sentences already carry the noun, so the phrase is substituted into a slot that has one.
The alias reads as the cheap fix and is not one.

## A smoke row's screen claim had no picture behind it

`apk-smoke-test.yml` captures `ev/screen.png` on the runner and its evidence upload excluded every png,
jpg and jpeg, so the file that answers "what did the person see" was thrown away on every run. Run
48741639350 is the case that found it: it reported the app gone after 45 seconds and delivered a 6.5 MB
logcat with no frame. Fixed in e598a8ccc - the image is kept, mp4 still is not.

Two things follow. Any smoke row read before 11 December that describes the screen describes a
description, not a picture: the readings (focus, pid, first error line, what the app wrote) are still
real, the screen claim is not. And the harness now takes the emulator image as an input, `target`,
because a reading taken on `google_apis` is a reading about a machine with Play Services on it: Majlis
Rooms 1.0.1 displayed and was then killed by the system when a provider inside Play Services died, which
says nothing about the same app on a phone that has no Play Services at all - and that is the population
an AppGallery submission is for.

## The read-scoped release probe, retired

`release-endpoint-probe.yml` existed to answer one question: why did CORTEX's publish job get HTTP 403
on a GET of `releases/tags` from a job that declared `contents: write` at both levels, while the same
run read a release asset with the same token. It asked the API directly, printed the status, the scope
headers and the body for one tag that exists and one that certainly does not, and asserted the pair so
that a rate limit could not be read as a permission refusal.

The answer is not a permission: it was the installation's hourly API budget - `core remaining 0 of 5000`
- and the same 403 that made `kit-check` report exit 22 for two days. A job with `contents: write` gets
the same 403 on a read when the installation has spent its quota, which is why the write token never
explained it.

It is retired rather than converted because its subject was a write-scoped token: the job-permissions
rule wants a read-only token in a job that only reads, and this job's whole point was to measure what a
write token is told. Narrowing it would have measured a different thing and printed a line that was no
longer true. The question a write token actually raises - can this installation write a release at all
- is answered by `release-write-probe.yml`, which creates one draft release and deletes it inside the
same run.

## A blobless clone cannot push, and the error reads like a permission

2026-12-11. A branch push from `/tmp/ad` - the working clone, made with `--filter=blob:none` so the
history costs less - was rejected with:

    remote: fatal: did not receive expected object 144ce5ab960546f6e1d28e7e4c979214ad4b2580
    error: remote unpack failed: index-pack failed
     ! [remote rejected] HEAD -> credential-test-delete-me (failed)

The same push from a full clone of the same repository, with the same credential, landed and was
deleted. A partial clone holds commits and trees but not every blob, so the pack it sends can name
an object it never fetched, and the server refuses the whole push - and "remote rejected" reads like
a permission problem, which is what it was taken for until it was tried the other way.

So: a push into a repository that is not this one has to come from a full clone of that repository.
The rule is about the clone, not the token. The permissions API answered `push: true` throughout,
and it was telling the truth.

## A publish into a spent installation budget fails as if the product were broken

2026-12-11. Four FORGE desktop runs in a row (05161a6, 1ea0923, 096c641, e4eef22, 08:27-08:42Z) went red
at the publish, and none of them was a defect in FORGE. The build was fine and the probe held -
"attempts 20, crashed 0, did not install 0", "probe result held: every one of the attempts installed and
none crashed" - and all three installers were on disk. The step that died was the release call:

    error checking for existing release: HTTP 403 (https://api.github.com/.../releases/tags/forge-desktop-v1.0.30)

That is the installation's hourly API budget, spent. The distinguishing symptom is exactly that shape: a
403 on a *read* of the release, a green probe and working installers behind it, and the same job passing
once the quota resets. A red in that shape is a quota, not a product - check the reset time before
bisecting anything.

The first fix is not a guard: a publish path should not be spending the installation budget at all, and
the shared publish steps in desktop-release.yml now use RELEASE_TOKEN for gh writes for that reason. The
reset-time refusal belongs behind it, for the case where even the user token is spent - it is the second
line, not the fix.

## The deployed download router can be read, and this is how (opened 2026-12-11)

For most of 2026-12-11 the download router was treated as unreadable from inside the fleet: the Cloudflare
Worker's script was assumed to be visible only in the dashboard. It is not. `sentrix-live-snapshot.yml`
dispatches `dl-worker-readback`, which fetches the live script and uploads it as an artifact, and it prints
whether the deployed bytes carry the repo copy's string literals in the same order. Read the artifact, not the
green tick.

Use it for any question of the form "is the deployed thing the repo thing". What it proves: the deployed
script is the same program as the repo copy at that revision. What it does not prove: that a prefix present in
the router's family list actually resolves, because a prefix with no matching tag resolves to nothing and looks
exactly like a prefix that is not in the list. A prefix change needs one tag cut with the new prefix and a read
of `/version/ident/<os>` afterwards.

## IDENT's window title does not follow the window-title rule (opened 2026-12-11)

Measured on the 2.2.31 mac build, on the CI runner, from the DOM the launch gate reads:

- the content window's `document.title` is `IDENT console`;
- the title-bar label element (`#tt`) reads `IDENT`.

The rule for a product window is `<PRODUCT> by DATUM`, so both of those are the wrong shape: one adds a word
the rule does not have, the other leaves out the attribution.

Deferred out of the 2.2.31 mac cut on purpose - that cut already carries an architecture fix and an
evidence-path fix, and one change per cut is the rule where it can be kept. It belongs in the pass that
normalises window titles across the products, so that every product changes together and the diff says what
it did.

The mac lane asserts the title starts with `IDENT`, so a title of `IDENT by DATUM` passes it and the gate does
not need to change when this is fixed. It is not asserted to be exactly `IDENT console`, so fixing it does not
turn the lane red.

## IDENT: pressing Run works, but the Recent runs list does not refresh (opened 2026-12-11)

Measured on the deployed console (sentrix.aethongroup.workers.dev), signed in as the review account, on the
demo workflow "Demo Co - weekly order summary", 2026-12-11:

- pressing **Run** executed the workflow: `Run 505ca382 succeeded`, four nodes green, with real outputs
  (`total` returned 300, `label` returned "DEMO CO WEEKLY TOTAL READY");
- the **Recent runs** list did not change: one entry before (`12/10/2026, 11:06:38 AM`), the same one entry
  after. `#runs` innerText was identical before and after, and the row count stayed 1. On a workflow with no
  history the list keeps saying "No runs yet.".

Cause, from `ident-console/src/006-visualEditor.mjs`: `open(id)` fetches `/api/runs?workflowId=…` once and
renders `#runs`; the Run handler posts the run and calls `showRun(r,out,…)`, which renders into `out` - the
last element of the card, below Recent runs, Version history and Failure alert. Nothing re-fetches the list.

What a person experiences: they press Run, one small green line appears, the list above their eyes does not
change, and the evidence is a scroll away. It reads as a dead button, and it has already been reported as one.

The fix is a console change (edit, rebuild, deploy, record provenance), not a desktop cut. Order it as:
re-fetch the runs after a run and prepend the new one, and put the run result above the list or scroll it
into view.

## A shared NSIS include that does not compile breaks every product's installer, not just the one that changed it

2026-12-11. A marker was added to tools/desktop/shell/nsis/installer-check.nsh on main (46781d0) that
interpolated `${Silent}` into a FileWrite string. `${Silent}` is a LogicLib compile-time test and cannot
appear inside a string, so makensis refused the whole script - "Error in macro customInit on macroline
7" - for every product that builds from the shared shell. It was fixed 12 minutes later (312e3fb).

The audit of that window, because "did anything publish from a broken shell" is the question that
matters and not "did the file look wrong":

- runs on main between 46781d0 and 312e3fb: 12 hygiene/gate, 12 LUCID web deploy, 6 of the
  desktop-assemble-smoke workflow file (its own parse bug at that sha, fixed separately at 4351884),
  3 Desktop assemble smoke, 2 Desktop opening screen, 2 CORTEX Android, 1 Windows self-update.
- no Desktop release and no product desktop build ran inside the window, so no installer was built
  from the broken include and nothing published from one.
- the two runs pinned to 46781d0 that would have built it (Desktop assemble smoke 48791754474,
  Desktop opening screen 48791754581) were still queued and were cancelled rather than left to go red
  on a commit already superseded.
- the one failure in the window, Windows self-update 48791923313, failed in LUCID's own update path:
  "no update.log ... the app never reached the update code". It installed the previously published
  LUCID, so it did not build from the broken include either.

The lesson is about the marker's shape, not about NSIS: a change to a shared build script needs a
compile of one product before it is pushed, because the blast radius is every product and the failure
shows up in lanes that never touched the file. A cheap local `makensis` compile of one product's script
would have caught this before the push.

## A silent install that cannot write its folder exits 0, removes the existing install, and leaves nothing

2026-12-11, FERRY, run 48795164857 on windows-2022. Measured with the app already installed:

- `/S` alone: exit 0, installed to %LOCALAPPDATA%\Programs\FERRY, ferry.exe present, page hash identical
  to the repo, app launched, window title "FERRY by DATUM", engine listening, /api/info answering.
- `/S /D=<writable temp folder>`: exit 0, ferry.exe there.
- `/S /D=C:\Program Files\FERRY-silent-check` passed **unquoted**: **exit 0**, and ferry.exe at none of
  the five locations checked. Corrected on the next run: the installer had not failed - it had used
  `C:\Program`, the path cut at the first space, and installed there. electron-builder 25.x reads /D
  with StdUtils.GetParameter, which strips quotes and cuts an unquoted path at the first space; the
  26.12.0+ templates parse /D themselves and want it unquoted. This repo already records that rule in
  sentrix-desk-src/build/installer.nsh.
- `/S /D="C:\Program Files\FERRY-silent-check"` passed **quoted**: the installer used exactly the folder
  the caller named and exited 0, because the runner account is an administrator and can write Program
  Files. So that shape does not test an unwritable folder on this machine; it tests the /D form.

The defect is therefore narrower and more specific than "installs nowhere": a caller that passes /D the
way the NSIS documentation describes, unquoted and last, gets an install into a truncated path and an
exit code of 0. The include cannot catch it by parsing the command line - measured: `$CMDLINE` inside
customInit is `"...\FERRY-v23db69f-win-x64.exe" /S`, with the /D already consumed.

So an unattended install that cannot write the folder it was given reports success, and the machine is
left with no app at all. A deployment tool reads exit 0 as success. This is the failure the shared
installer-check.nsh exists to prevent, and it did not prevent it.

Two rules that follow, and they belong in the include rather than in each product:

1. **Never remove before you have proved you can write.** If the target cannot be created or written,
   the installer must exit non-zero and leave the existing installation exactly as it was. An upgrade
   that fails is a no-op, not an uninstall.
2. **Exit 0 means installed and launchable.** A post-install check that cannot find the executable is a
   failure with a code, never a silent success.

What is known about why the include did not stop it: NSIS consumes `/D` itself before any script code
runs, so a customInit that parses "/D=" out of the command line finds nothing - the branch written for
exactly this case could never fire. Whether $INSTDIR already holds the requested folder at customInit is
the open measurement; the include now writes a marker with mode and INSTDIR at customInit, and the
shapes step prints it for this run, which answers it.

## FERRY is not in the download router, so its only person-facing link is github.com

2026-12-11. `https://datum-dl.pages.dev/dl/ferry/android` and
`https://aethon-dl.aethongroup.workers.dev/dl/ferry/android` both answer 404, while every other product
answers there. That is a gap in the router's product list rather than a decision: the router route and
the site listing are two different things, and FERRY stays off the site until the owner says otherwise.

The consequence for a person: the only route that resolves for FERRY's APK is the GitHub release asset,
so a message to somebody has to carry the file or a github.com link. Worth closing when FERRY is
allowed to be public, and worth knowing before the next "send him the build" happens.

## A /version read can exhaust the Worker's subrequest budget, and nothing counted that route

2026-12-12. `GET https://aethon-dl.aethongroup.workers.dev/version/cortex/mac` answered
`{"error":"lookup_failed"}` with Cloudflare's own message, "Too many subrequests by single Worker
invocation", at 12:41:55Z. The invocation was the per-answer walk for one product and platform with no
cached release list: the release feed pages, matching-refs per tag prefix, and a release read per
candidate tag. Five reads of the same route two minutes later all answered 5.87.1, which is a fresh
budget rather than the fault going away.

The ceiling is fifty subrequests per invocation and the count grows with the release feed, which is past a
thousand releases. `tests/dl-subrequest-budget.mjs` counted `/dl/versions` only - today 17 against a
budget of 30 - so the route that actually died had no number anywhere. It now drives
`/version/cortex/mac` with cold caches as well, and asserts both the answer and the count.

Why it matters more than a retry: a person cannot tell a route that ran out of budget from a route that
does not exist. Both are an error from the router at the moment they ask, and both send them to support
instead of to a download.

## An app already on a -rNN rebuild is not offered a reinstall of the same build

2026-12-12. The router and the feed now state `5.87.1` for `cortex-desktop-v5.87.1-r35` rather than
`5.87.1-r35`, because the suffix says which build of that version and not a different version. One line
belongs in the next CORTEX release note: a build already on 5.87.1-r35 is not offered the same build
again, and its next update is a real version bump.

## A release made with GITHUB_TOKEN is a different release from one made with the PAT

2026-12-12. Two tokens can publish in this repository and they do not behave the same, and nothing in
the log says which one ran:

- `secrets.GITHUB_TOKEN` is the workflow's installation token. A release it creates is authored by
  `github-actions[bot]`, and a commit or tag it pushes does **not** trigger other workflows, because
  GitHub suppresses runs caused by that token. Its write scope comes from the `permissions:` block in
  the workflow file, not from the repository default.
- `secrets.RELEASE_TOKEN` is a PAT owned by the `aethongroup` account. A release it creates is authored
  by that account, and a push it makes **does** trigger the workflows watching that branch.

Both are visible after the fact and neither is visible at the time: read the release's author
(`gh api repos/<repo>/releases/tags/<tag> --jq .author.login`) - a User means the PAT, `github-actions[bot]`
means the installation token. On 12 December, `alhayat-android-v2.7.5` was authored by `aethongroup`
and `orion-android-v0.5.2` by the bot, from two workflows that both looked correct.

Why it bites: `GH_TOKEN: ${{ secrets.RELEASE_TOKEN || secrets.GITHUB_TOKEN }}` is a silent downgrade.
While the secret exists it is the PAT; the day it is missing or rotated the step quietly becomes the
bot, which for a push means the downstream workflow never runs and for a release means the release is
authored by a bot - and nothing anywhere says so. `tools/ci/lint-step-token.py` names every step in
that shape and reports it as UNMEASURED rather than passing it. Prefer the PAT alone, with a guard
that names the secret and the consequence:

    if [ -z "${GH_TOKEN:-}" ]; then
      echo "FAIL: RELEASE_TOKEN is not set; this job publishes as github-actions[bot] and will not trigger downstream workflows"
      exit 1
    fi

And a safety step that demotes a bad release must never end in `|| true`: a demote that cannot run
leaves the release published, which is the outcome the step exists to prevent. Say the tag and say it
is still public, and exit non-zero.

## Porting a change from a packaged app: two anchors that look right and do nothing

2026-12-12, landing the "aurora" look from a lane that had built it inside the published 2.2.32 package.

The patch named `p.workspace` for the current workspace. This server's principal carries `p.ws`, so the API
would have returned a field that is always `undefined` - and the picker it was meant to fill would have stayed
blank while the diff looked applied.

The patch also edited `src/server-multi.js`. The engine starts from `server.js`, which has its own copy of the
same handler and never loads the other file. Measured with the field added to `server-multi.js` only:
`GET /api/workspaces` still answered without it. Both carry it now.

The rule this leaves: a port from a packaged tree has to prove the field and the file are the ones the running
program uses. `rg -c <anchor> <file>` in each candidate, then start the engine and read the endpoint, is the
cheap version of that check. An anchor that appears once in the wrong file is the failure mode.

## A deploy whose upload matches what is already live has not proved anything

2026-12-12. The console deploy's gate printed three numbers that were supposed to disagree:
`record 1284478 / acf7b872`, `served 1284478 / acf7b872`, `this run 1284478 / acf7b872`. It read as green and
was the opposite: the run was about to upload the bytes production already served, because the change it was
supposed to carry was not in the tree. Both commits had been pushed minutes earlier and neither was an ancestor
of main by the time the lane checked out.

The rule: when the "this run" number equals the "served" number, the deploy proves nothing about a change. It
either has nothing to deploy or it is missing the change entirely, and the gate cannot tell those apart. A
change worth deploying is one whose bundle differs from what is live, so read that number before reading the
green.

The companion check, because the same failure produced it: `git merge-base --is-ancestor <commit> origin/main`
immediately before dispatching a lane, not after. A push that reports success is not evidence the commit is on
the branch - main moves under it, and a lane dispatched from main builds whatever main is.

## A rollback does not put the previous bytes back

2026-12-12. Three readings of the live console script inside twenty minutes: `1290901 / e3e59e37` before,
`1374008 / 85c33b47` uploaded by deploy run 49006971755, and `1297460 / d3082643` after that run's page check
hit the Workers plan limit and the lane rolled back. The rollback deploys the saved copy through wrangler
again, and wrangler re-bundles it, so what production serves afterwards is a new script: the same behaviour,
different bytes, different sha.

The rule: "rolled back" is not "the previous bytes are live". Anything that compares a stored id against
production has to re-read production after a rollback instead of assuming the pre-deploy value, and a record
written at upload time has to be corrected on the way out or it becomes the next stale number. The console
lane now re-reads and re-records in its rollback branch. The drift gate was right to go red the moment the
bytes changed, which is how the difference was found.

## A version bump cannot ship: two guards, one invariant, enforced at both ends

2026-12-12. LUCID's 1.10.25 could not be cut, and the cause is structural rather than a defect in any
one guard. A wrapper-only change (the Capacitor hostname) touched no web content and still could not
reach an APK:

1. the site may not deploy a label ahead of a published release (`version-has-release.sh`);
2. a payload must pack what the site serves, file for file;
3. an APK's payload must be the build the site serves, by identity (`stamp-fresh.mjs`);
4. an APK's payload must be the tree it is cut from (ancestry + web build id);
5. a version bump moves the build id, because definition 3 in `build-id.py` hashes the version in - added
   on 2026-12-11 because one id was serving two versions.

So a bump forces a site deploy, the site deploy is refused before a release exists, and a release needs
the APK. That is true for every product and every version bump with a wrapper-only change, not just for
LUCID on this night.

Both guards enforce the same invariant - a label a site advertises always has a published, installable
build behind it - and the deploy guard enforces it at the one moment when it is guaranteed to be false.
The design for enforcing it once, at the end, with the label rollback inside the same run, is in
`tools/release/label-release-invariant.md`. Read it before changing either guard.

## The join inserts a newline the page may already end with

2026-12-13. The console HTML lives in one template literal split across the joined sources, and the join is
`files.map(read).join('\n')` - one newline between every file. Replacing 46 chunks with the served page in
one file made the built page 47 bytes longer than the page it was copied from: 46 newlines from the emptied
chunks and one from the join before the closing backtick.

The shape that works: 063 carries the page without its final newline, the chunks that used to hold the tail
are deleted rather than emptied, and 110 keeps the closing backtick. Then the resolved bytes are identical,
which is what the page-digest guard proves - and it proves it in one line, so the next person does not have
to count newlines to find out whether a port is right.

## A scheduled run can conclude success with its deploy job skipped (measured 2026-12-16)

`dl-worker-deploy.yml` ran on its 03:41 schedule as run 49712092884 and GitHub reports it `success`. Its
`deploy` job is `skipped`, so the step that puts a GitHub token on the Worker and reads a route back to prove
it took never ran. The Worker was answering `matching-refs eon-desktop-v answered 401` for every digest and
HTTP 503 for every `/version` route it resolves upstream at the time, and it still was after that green run.
A green schedule that refreshed nothing is worse than a red one: it looks like the lane is watched.

The conclusion of a run speaks only for the jobs that ran. Anywhere a job carries an `if:` that can skip it,
the run's colour says nothing about that job, and a scheduled deploy in that shape needs to say so in words
("the deploy job was skipped, so nothing was refreshed") rather than inherit the run's green. The same class
as a dispatch step that exits zero: the outcome that matters is the one the job prints, not the one the run
reports.

Still unknown: whether the 401 is the revoked classic PAT in the Worker secret, the way it was in
`secrets.RELEASE_TOKEN` on runs 49702554379 and 49706170749. That is the router lane's to settle; the
download lane's part is only that the schedule that should have re-put the token did not run its deploy.

## A self-test that exits the process it was imported into is not a check (measured 2026-12-16)

`derive-downloads.mjs --self-test` has been run by `downloads-page.yml` and `workflow-hygiene.yml` and has
printed six release-window cases and exited, without executing a single case of its own. The cause is one
line: `release-window.mjs` ran its self-test at import time and called `process.exit`, and
`derive-downloads.mjs` imports `stopBefore` from it, so the importer's own block below never ran. Every rule
planted in `derive-downloads.mjs` - the EON regression replay, the changed-asset case, the edge rules, the
router parity table - was unexercised while both workflows stayed green.

The fix is the shape to keep: the window cases return their failures, the importer owns the exit, the module
still runs standalone from its own entry point, and the run's first line names which file is running so the
next break shows in the log. A case added after this was checked by putting the defect back: with the reader
restored to its old two-answer form the run exits 1 and names the case, which is the only proof a fixture is
worth anything.

The defect that made the missing case matter: the link check read a body inside a try and then decided
`verdict` from the status, which was already 200 before the body was read. A read that threw at 11,861,593 of
103,615,031 bytes left the digest empty and the count partial and the row still went `ok`; the empty digest
skipped the digest check, and the partial count was compared against the row's size, which quarantined a
correct row on run 49707645941. Three answers, never two: ended with a digest, failed mid-read, or ended
short of its own `content-length`. The last two are transient and then could-not-measure.

## The sentrix baseline note is six megabytes behind the file it describes (measured 2026-12-17)

`sentrix-engine/deployed/PROVENANCE.md` calls `worker.mjs` "the deployed script, byte for byte" and records it
as 979,227 bytes with SHA-256 `f106c5859d58d37a4b996e10eacbfc307accb935e57a0d572000eb264bb253b3`. The file it
describes is 6,416,172 bytes with SHA-256 `206626b4a3051042421afaafebbd2fd8b6c1cd4bdd4c3d91897a56ce41a1eb40`.
The snapshot workflow rewrites the file and does not touch the note: three commits carried it on 2026-12-17
alone (08:33, 11:56, 12:52), each titled `sentrix: record the live Worker script as deployed <time>`.

How it was found: a dead address had to be fixed in the Worker's program directory - the CORTEX tile pointed at
`omniverse-6av.pages.dev`, a project deleted on 2026-12-12 - and the recorded bundle was the only copy of that
entry in the repository, so its note was read before deciding whether the file could be edited. It cannot: it is
a record of what runs, an edit would corrupt the record, and the next snapshot would overwrite it. The fix went
into `tools/release/sentrix-site/patch-site-worker.py`, which patches the live script instead.

Still unknown: whether the note's size was ever right for the file now on disk, or whether it describes a
snapshot that has since been replaced several times. The note names one fetch (2026-12-07, via the Workers
Scripts API) and no revision marker, so nothing ties its measurement to a particular file, and a reader has no
way to tell which parts of the note - the bindings, the console it says is inlined - still hold. The note should
either be re-measured by the job that rewrites the file, or retired in favour of that workflow's own record;
until one of those happens it reads as authoritative about a file it does not describe.

Fixed 2026-12-17, by writing the note from the job: the size and hash now live in one delimited block that
`tools/release/sentrix-site/provenance-block.mjs --write` rewrites in the snapshot job, in the same commit as
`worker.mjs`, and `--check` fails `console-drift.yml` when the block and the file disagree. The prose around it
is still a person's, and the tool leaves every byte outside the markers untouched, so the job cannot rewrite a
decision. The old numbers and what they cost stay above, because the reason the block exists is that this note
read as authoritative for ten days while describing a file six megabytes smaller than the one on disk.
## CORTEX sign-in answered 500 for every caller, and every probe said healthy (2026-12-17)

`POST /v1/auth/session`, `POST /v1/auditor/auth/session` and `POST /v1/auth/register` on
https://cortex-cloud-api.aethongroup.workers.dev answered 500 `server_error` for every input, while `GET /health`
answered 200 and every protected route answered 401 to an unauthenticated caller - which is also what a healthy
Worker answers, so nothing looked wrong from outside. CORTEX sign-in was broken for every person who tried it.

The cause was a limit that exists only in the hosted runtime: the Worker asked for 210,000 PBKDF2 iterations and
Cloudflare's runtime refuses above 100,000 with `NotSupportedError: Pbkdf2 failed: iteration counts above 100000
are not supported`. workerd and `wrangler dev` enforce no such cap, so every test in this repository passed. Every
route that hashes a password failed; every route that does not, worked.

Two confident numbers were wrong before the cause was found. A probe reported 19 of the 32 `cortex_*` tables
missing: the job printed its table list through `tail -c 1200`, the JSON was truncated, and the comparison invented
sixteen tables that had existed all along. The DDL was applied on the strength of that number, and after the apply
all 32 tables were present and the 500s continued - which is what ruled the schema out.

Fixed 2026-12-17: `ITERATIONS` is 100,000, the runtime ceiling, recorded as an accepted trade-off in
`cortex/site-src/api-d1/PASSWORD-HASHING.md` with the controls that carry the risk instead (the durable
`cortex_login_attempts` throttle, MFA where enabled) and what would move the work factor back up (a separate
hashing service, or a WASM KDF). `scripts/test-password-iterations.mjs` fails if the number is raised, and
`GET /health?deep=1` performs a real derivation, so a refused KDF answers 503 instead of a healthy-looking 200.

Closed by measurement the same evening, on the deployed Worker:

- `cortex_users` held **zero** rows, and no iteration buckets at all, so no 210,000 hash existed and no reset path
  is needed. The one row that exists now is the proof account created by the run below.
- The whole chain ran against the live database: register 201 (owner `87b3a3f2-477a-4883-a490-60e6b3d3895d`), owner
  session 200, auditor share 201, invitation 201, invitation accept 201, auditor session 200, decisions 200, a real
  decision POST 201 and read back in the list, and a foreign origin refused 403.
- On the deployed Worker: `GET /health` 200 with its body unchanged, `GET /health?deep=1` 200 with
  `owner_sign_in_read`, `auditor_sign_in_read` and `password_kdf` all true - the third of those is the check that
  could not have passed at 210,000 - and both sign-in routes answering 401 `invalid_credentials` to a wrong password
  where they had answered 500.
- The MFA columns the first apply skipped (`cortex_users.mfa_enabled`, `mfa_secret_enc`, `mfa_enabled_at`, and the
  four on `cortex_auditor_users`) were applied additively after the sign-in proof. This entry lands with them, so
  the record and the schema move together.

## The fleet has one lane of execution for the things that publish, and it is fed work that supersedes itself (measured 2026-12-21)

Four products waited on the download feed while it named 1.0.47 for mac and 1.0.49 for android, with the 1.0.53
releases published and complete. The queue, read at 15:18Z: two rebuilds created one second apart on one commit
(50829834563 push, 50829836510 release), a third pending since 15:05, and a release-triggered rebuild from 14:53
still running twenty-five minutes later. Nothing was broken; everything was waiting.

The shape is the same one as the private-repo capacity: publishing work has one lane, and the work arriving in
that lane supersedes itself. A feed rebuild reads the newest releases and the current tree, so a rebuild
overtaken by a newer one is worth nothing - and the fleet was spending its one slot on rebuilds of the same
commit, one per trigger, none of which could cancel the others.

What changed here, and what to check first when a queue looks slow: the feed's concurrency key is now the commit
rather than the event (downloads-page.yml), so two arrivals for one commit are one rebuild, and the feed's upload
slot is named feed-rebuild rather than edge-deploy, which no other workflow used. What did NOT change, and is the
finding to carry: any new publisher added to this fleet joins the same single lane, so a new publisher that can
be asked for repeatedly is a new source of self-superseding work. The next person will meet this as a slow queue
and not recognise it, which is why it is written down.

## Shell inside YAML must be read with continuation lines joined

An audit of every workflow that calls a body or asset-list generator found eleven "problems" on a
line-by-line pass and exactly one real one. The real defect was in `ident-desktop-release.yml`, where
the call is a multi-line command: `--commit` sat on the line after the one naming the script, so a
grep that reads single lines reported it missing on a call that had it, and would equally have
reported a call that lacked it as fine if the flag appeared in a neighbouring line's text.

Read shell inside YAML by joining backslash continuations into one command first, then check the
arguments against what the generator itself refuses without. This is the same family as the
page-shaped assumption in a release-list lookup: the tool answers confidently about a unit that is
not the unit the question was about.

## A check that runs after an answer and writes a verdict it did not take (audited 2026-12-24)

Five desktop update paths were read for one question: when a cadence skip comes back, can it erase an answer a
person was already given? LUCID could, and it is fixed in 1.10.158. The other four cannot, and each for a reason
worth copying rather than re-inventing.

The defect, measured twice on the real feed, on a fresh 1.10.157 install, with nothing forced or planted
(windows-self-update-from-feed.yml runs 51639116704 and 51640216714):

    17:58:41.106Z  check: available version 1.10.158 document generated 2026-12-24T17:41:00.230Z
    17:58:41.709Z  check: asking https://datum-dl.pages.dev/versions.json as version 1.10.157 (startup, cadence applies)
    17:58:41.710Z  check: the policy returned skipped (checked-recently)
    17:58:41.729Z  check: skipped by the cadence (checked-recently), so nothing was measured and the previous answer stands

The log line says the previous answer stands. The code, lucid-desk-src/main.js at tag lucid-desktop-v1.10.157
lines 361-363, cannot do it:

    if (v.status === 'skipped') {
      updLog('check: skipped by the cadence (' + v.why + '), so nothing was measured and the previous answer stands');
      upd.status = upd.status === 'checking' ? 'idle' : upd.status;

The status was set to 'checking' on entry to the check, so that ternary is always 'idle', and the offer the
person had just been shown is gone. The page then carried no update control and the proof found nothing to
press. Because 1.10.158 is the build that fixes this, the broken updater was the only thing that could deliver
the fix - which is why this is a known issue and not a footnote.

THE FIVE PATHS, AS READ ON 2026-12-24:

- LUCID - HAD IT. Fixed in 1.10.158 by stateAfterSkip (lucid-desk-src/update-doc.cjs), which restores the
  status, version, url, sha256Url, error and errorKind the check found before it started.
- CORTEX - SAFE. cortex/site-src/src/ota.js keeps its own `state` and `check(payload)` sets 'available' only
  from a payload that carries a version; the shell pushes only an available answer, so a skip never reaches the
  card.
- FERRY - SAFE. ferry/desktop/main.js `rowOf(r)` returns `(r && r.row) || rememberedRow(app) || verifiedRow`,
  so a skipped check hands the page the row the last real read left behind: an answer to compare against, not a
  claim of freshness.
- alhayat-room and every product built on tools/desktop/shell/main.js - SAFE. A skip becomes state 'quiet'
  ("this build checked for updates <why> and will not ask again yet"), a state of its own and not 'none'
  ("the feed lists no build"), so it cannot claim the feed is empty.
- PRISM, FORGE, SENTRIX - SAFE, and they are safe for the other reason: the card asks MANUAL and paints only on
  an available answer. sentrix-desk-src/public/ota.js carries the measurement that made this a rule - "the app's
  log said 'offering 2.2.86' twice while the proof found no visible control for 120 s" on sweep 51281462289 -
  and prism/desk-src/app/ota.js says the same line was copied into every card in the fleet.

WHAT TO CHECK IN THE NEXT CUT, in one line: a check that runs AFTER an answer must not write a verdict it did
not take. Two shapes pass - keep the answer (FERRY's fallback, the shell's 'quiet', CORTEX's stored state), or
ask manual so the person's own question cannot be answered by a cadence skip (PRISM, FORGE, SENTRIX). LUCID had
neither, and its startup check ran after the person's ask rather than before it. A product built on the shared
shell that inverts that order will have LUCID's defect without LUCID's code, and a sweep row will not catch it,
because the card still asks manual.

## The install page is correct and its deploy has been manual since 12 December (measured 2026-12-24)

`datumhq.pages.dev/install/` reads the door's document in the browser at page load (`install/app.js` fetches
`https://datum-dl.pages.dev/versions.json`, VURL at line 252, and paints each platform's own tag), so a published
release reaches the page without a rebuild. Read off the rendered page at 18:28Z on 2026-12-24: LUCID's card
painted `LUCID-1.10.158.AppImage` with sha256 `207fea9b95fd...ddb0`, which is the feed's own linux row for
1.10.158, while the build artifact `install/versions.json` still said `lucid-desktop-v1.10.157`. REDLINE is the
control in the other direction: the artifact says 0.8.60 and the page paints `REDLINE-0.8.59-linux.AppImage`,
the feed's live row. The artifact is a record that lags between pin runs; the page is the feed.

What is not deployed is the tree. `.github/workflows/deploy-on-push.yml` in aethongroup/datumhq is switched off
with `if: false` since 2026-12-12, and the comment above it says why: private-repo Actions minutes are refused on
this account ("recent account payments have failed or your spending limit needs to be increased"), so every run
failed in under four seconds and mailed a failure on every push. The deploy is `sh tools/deploy.sh` from a
workspace, straight to Cloudflare. Every run since is `skipped`, including run 51643745964 on 2026-12-24, so no
push to that repo has published anything for twelve days. This is the same refused-minutes account problem other
lanes hit the same night, and it is why a skipped deploy here means "nobody ran the script", not "nothing
changed".

Carried by the next deploy and not by any push: `tools/install-listing-guard.mjs` and the six `not_listed`
entries added on 2026-12-24 (almahdy, majlis, datum-tv, hub, cortex-full, orbit). The guard fails the install
hub generation when a product the feed ships a package for appears in neither `products` nor `not_listed`, which
is what let the page carry five products while the door shipped eighteen. The next deploy is the morning after
his answer on the listing, and if no answer comes it is still that morning: the guard and the six entries go up
without waiting for a decision, because they decide nothing and the page is not complete without them.

How to tell it landed: `node tools/install-listing-guard.mjs --feed https://datum-dl.pages.dev/versions.json`
prints either PASS with the shipped/shown/held counts or the products in neither list, and the served page's
build id line changes. A deploy that reports success while the workflow run says `skipped` is the one thing not
to trust here - read the served page, not the run.

## Half the declared surfaces serve a deployment no workflow recorded (measured 2026-12-24)

`Surface provenance`, run 51656516076 on `3166aad`, job "Every surface's live deployment traces to a workflow run",
exit 1. Its own tally, printed by the run: "6 traced to a run, 6 deployed outside their workflow, 2 unverified, 1
not applicable (a declared document the host does not serve yet), 1 could not be read, 1 still deploying (not
judged yet)". The number is the finding: half of the surfaces the fleet declares are serving a deployment that
`tools/ci/surface-deployments.jsonl` has no row for, so nothing connects what is live to the workflow that made
it. The count moves run to run; what does not move is that the record is not what production is.

The one red in that run: "redline-monitor: the host is serving deployment
1d0f8544-907f-4762-b015-f64989e0e409 (a0481ccf1d68, 2026-12-23T20:17:26.91166Z), which is not in
tools/ci/surface-deployments.jsonl - something deployed outside the workflow. the record holds no entry for
redline-monitor at all." The record has no redline-monitor entry of any date, so this is not a stale row.

Two candidate causes and this note does not choose between them, because the evidence that separates them has not
been read:

  - a workflow deploys redline-monitor and never writes its row - the fix is in that workflow, and the deployment
    is legitimate;
  - the deployment was made by hand - the fix is either a redeploy through the workflow or a recorded exception
    with its date, and that is a decision rather than an edit.

What must not happen is the shortcut: adding a table row to explain a deployment nobody recorded. That makes the
run green and destroys the only property the table has, which is that a row means a workflow did it.

To settle it: read the redline-monitor Pages project's deployment history for a0481ccf1d68 and see which
workflow, if any, produced it. The other five unrecorded surfaces need the same read one at a time; they are not
one defect, and the run that names them is the place to start rather than a fresh inventory.

## orion-2t5 serves a commit whose own deploy run refused to ship it (measured 2026-12-26)

The host-watch recorder's line for orion-2t5, written by run 51924669411 at 08:56:00Z:

  recorded orion-2t5 deployment 3854655f-21c2-44c7-9525-42a2078ef902 on 4acb706670b0 (read from the host;
  deployed from aethongroup/orion-web; no successful run of orion-web-deploy.yml exists on that commit in
  aethongroup/orion-web)

The deploy time, named so the next person can look at what was running then: commit 4acb706670b0 was authored at
2026-12-26T08:24:38Z, the previous orion-2t5 row was written at 2026-12-25T17:56:45Z, and this row at
2026-12-26T08:56:00Z - so the deployment landed between 08:24:38Z and 08:56:00Z on 26 December. The `at` field in
the record is when the host-watch wrote the row, not when the host deployed.

What was running in that window, and it is not a hand deploy: orion-web run 51921451708, "ORBIT site deploy" on
that exact commit, job "deploy" 160535203154, concluded failure at 08:44:32Z. Its own last words:

  REFUSED: ship: commit the bytes the ship writes and ship again - a writer whose output the repository does not
  hold makes the tree this ship grades one no commit can match
  PUSHED, NOT SHIPPED: d307c0f6a759b74ed58d62f01d45dc2afd4c9cc7 is a descendant of the pushed
  4acb706670b06195711fe0652a62c71eaaa5fb50, and the ship step ended 'failure'

So the one run that names the served commit refused to ship it, and the host serves that commit anyway. That is a
different shape from "someone deployed by hand": the workflow said no and the bytes are live. Two deployers for one
host, and the one with a verdict is the one whose verdict is not being honoured. Until it is settled, the
provenance gate can only report "no successful run on that commit", which is true and points at the wrong thing.

The scale of the gap, counted rather than described: 52 of orion-2t5's rows in
tools/ci/surface-deployments.jsonl carry no run_id, and 19 rows across all surfaces since 25 December do. The
lookup is not broken - one orion-2t5 row does name a run (deployment caf7d0c8, run 51792425684) - it simply finds
a run only when a successful one exists on that commit.

Next step, for whoever picks this up: read the Pages deployment 3854655f's own trigger and creation time in the
account (958e5017e0e74e6858938ea978382ae9, project orion), and say which of the two deployers made it. The fix
belongs on whichever path can put bytes live after the workflow that owns them refused.

## A concurrency group shared across purposes cancels work with no error (sweep owed)

GitHub keeps one running plus one pending run per concurrency group, so a third dispatch cancels the pending one
and the loser gets a cancelled run and no error at all. Measured 2026-12-14: four lanes dispatched within ten
minutes, three cancelled before doing any work. The group key has to name the purpose - the workflow plus whatever
input distinguishes the run - so an ordinary deploy and a full-release-list read never cancel each other. An idle
check before dispatching is a workaround, not the fix.

This is a sweep across every dispatchable workflow rather than one edit, so it is recorded here as a line to work
through rather than fixed in one commit. It is NOT in tools/ci/hygiene-full-known-reds.json on purpose: that file
is a measurement of one run's reds, and a line added there without a run behind it would make the record claim a
measurement nobody took.

## A record, a tag or an announcement sitting behind a correctness check is deleted by a red (sweep owed)

The shape: a step that records, tags or announces runs after a step that checks whether the thing was right, and
GitHub's default is to skip it when the check fails. A deployment that happened is then left out of the record
precisely because somebody doubted it - the most interesting row in the file, omitted.

Measured 2026-12-26 on ORBIT's deploy, run 51924221519: the ship went out and the site moved to 0.6.50 at
872a4d816a27, the page check then failed, and "Record it, so provenance can trace this surface to this run" and
"Tell the image repository the shell moved" were both skipped. Fixed there by running the record under
`always()` (with the page check's verdict written into the row) and the announcement whenever the ship succeeded.

The sweep: every workflow where a record, a tag, an upload of evidence or an announcement follows a check. The
rule is that the evidence runs whatever the check said, and the check's verdict travels inside the evidence rather
than deciding whether it exists.

## A carried duplicate table goes stale the moment a release publishes, and reds every arrival until the next full read (recorded 2026-12-28, not fixed)

The shape: `duplicate-names.json` is rewritten by a generation that reads the whole release list, and the daily
full read is the only one that does. Every other generation carries the file forward. So a release published
after that file was written adds a name the file does not have, and the verdict job's cross-check - correctly -
refuses to treat the carried file as authority:

    CROSS-CHECK CAUSE: duplicate-names.json and the release lists do not name the same files - only the release
    lists have 1 name(s) (datum-tv-release.apk)
    SOURCE: duplicate-names.json (generated 2026-12-27T11:15:54.005Z)

Measured 2026-12-28 on arrival run 52211551829, the first arrival after the one-writer change: the file predated
DATUM TV 1.0.9, the new name was noticed, and the run ended red. The red is honest and it is about the carried
file, not about the arrival - which is exactly why it will be misread, because the run it reds is a run that only
marked and generated nothing.

Two ways out, and the choice is a decision rather than a repair, so neither was taken tonight:
  - the full read happens more often than daily, which costs requests every time it runs; or
  - the cross-check's red is downgraded to a named could-not-measure for as long as the carried file predates the
    newest published release, and goes back to a red when it does not.
A red that is certain by design between full reads is a watcher nobody will trust, and this repository already has
a rule against those.

## actionlint refuses desktop-release.yml for declaring 25 workflow_dispatch inputs (ladder item, recorded 2026-12-28)

The exact text:

    .github/workflows/desktop-release.yml:54:3: maximum number of inputs for "workflow_dispatch" event is 10
    but 25 inputs are provided. see https://docs.github.com/en/actions/using-workflows/events-that-trigger-workflows#providing-inputs [events]

It is pre-existing, not introduced by any change tonight: the same check run against the tree before the
2026-12-28 pointer change prints the same line.

BEFORE CHANGING ANYTHING, CHECK WHETHER ACTIONLINT'S LIMIT IS CURRENT. This workflow has been dispatching
successfully all night with 25 inputs declared - the Al-Hayat cut went through it at 03:02Z. So either GitHub's
limit is higher than this actionlint build believes, or the dispatch path does not exercise the declaration the
way the linter reads it. Trimming fifteen inputs to satisfy a linter that may be out of date would be the wrong
repair, and so would leaving the error unexplained.

What the item owes: the current documented limit, read from GitHub's own page for the actionlint version in use;
then either an actionlint upgrade, a documented exemption with the reason, or a real trim - in that order of
preference.

## A release event runs the workflow as of the release's own commit, so a release cut from an old tree executes old code (recorded 2026-12-28, not fixed)

THE SENTENCE THAT SAVES THE NEXT PERSON THE DERIVATION: **a release event runs the workflow as of the release's
own commit, not as of main - so any release cut from a tree older than a fix runs the old workflow, however new
main is.**

Measured 2026-12-28, the night the one-writer change landed (7eec1cb48, 02:19Z): alhayat-room-desktop-v1.5.322
published at 03:02:14Z from e388c8cc1, and its release event created run 52213825704 with head e388c8cc1. That
commit's `.github/workflows/downloads-page.yml` has no `mark:` job and no `inputs.writer == '1'` gate - it
predates the change - so the run did what the old code does: it generated a full document, from 03:03:42Z, and
the writer dispatched at 03:06:02Z queued behind it inside its own decide job at "One generation at a time -
queue behind any run already in flight".

So the one-writer design was defeated for one release by the tree the release was built from, and it will be
defeated for every release cut from a tree older than the change until the lanes re-cut. That is not a flaw in
the mark design; it is the trigger executing the wrong version of the file.

Two shapes for the fix, both keeping the property that matters - one writer, current code, whatever tree the
release came from:
  - the release trigger's first job dispatches the workflow on main (`gh workflow run downloads-page.yml
    --ref main`) and returns, so the generating run is always main's code; or
  - the release event is replaced entirely by the mark path on main, and the release job's own checks read the
    feed on main's code as they already do.

Not built tonight. What it needs before it is built: a fixture proving that a release published from a commit
without the mark job still produces exactly one generation, on main's code, and that the run it creates is
identified in the log so a reader can see which tree generated.

## Eight desktop containers package a web build older than their site (PRODUCT defect, recorded 2026-12-28)

THIS IS NOT A MEASUREMENT PROBLEM AND THE FIX IS NOT A THRESHOLD. Eight published desktop builds carry a page
older than the site they belong to, so a person who downloads one today gets a stale page inside it. The fix is
re-cutting those desktop builds, not adjusting a gate.

Measured by tools/release/desk-behind-fleet.sh on 2026-12-28 (run 52218296349, step 5): "0 in step or ahead,
8 behind, 15 not measured, 3 not applicable - 8 of 24 families compared".

    BEHIND LUCID desktop (lucid-desktop-v1.10.179, build-identity-linux.json)
    BEHIND LUCID desktop (lucid-desktop-v1.10.179, build-identity-win.json)
    BEHIND PRISM desktop (prism-desktop-v1.0.157, build-identity-linux.json)
    BEHIND PRISM desktop (prism-desktop-v1.0.157, build-identity-win.json)
    BEHIND FORGE mac (forge-mac-v1.0.56, build-identity-mac.json)
    BEHIND CORTEX desktop (cortex-desktop-v5.162.26, build-identity-win.json)
    BEHIND LUCID desktop (linux family) (lucid-desktop-linux-v1.10.49, build-identity-linux.json)
    BEHIND LUCID desktop (win family) (lucid-desktop-win-v1.10.49, build-identity-win.json)

What it owes: a re-cut of each of those six families (eight containers), and the standing red that used to be
six clears as they land.

THE GATE'S OWN BASELINE MOVED, AND IT MOVED WITHOUT A RE-CUT. When this item was written the standing numbers
were six behind of nine compared with thirteen unmeasurable. Measured again on the live estate on 2026-12-28:
**8 behind of 8 compared, 14 not measured, 0 in step or ahead** - the same eight containers, but the set it could
read narrowed, so the ratio reads worse while nothing about the product changed. Both figures are the same
instrument on the same eight rows; the compared/not-measured split is what moved, and a reader who saw only the
older ratio would take tonight's for a regression. The eight rows above are the measurement; the ratio is a
property of what the sweep could reach that hour.

DO NOT RE-CUT LUCID OR PRISM ON THIS LINE ALONE. A desktop build that packages a page older than its site is
either a build that ran before the site deployed or a pin that never moved, and those want different fixes; the
first four rows are tonight's own releases (LUCID 1.10.179, PRISM 1.0.157), so the cause is worth reading before
the cut.

## Seven gate findings that belong to four other lanes (instrument defect, recorded 2026-12-28)

`tools/ci/lint-tool-absence.py` refuses a line that reads a count or a verdict out of an external tool whose
failure is swallowed, without asserting the tool exists. On 2026-12-28 it printed 22 findings in 13 files. Fifteen
of them were in `tools/ci` and `tools/release` and were fixed in the same commit that added this section - each got
`command -v` at the place the read happens, so a machine without the tool says the tool is missing instead of
reporting the work as unreadable.

These seven are in files this lane does not own, so they are named here rather than fixed blind. Each is one line,
and the fix is the same shape as the fifteen: assert the tool before the read, and say the tool is missing rather
than letting the empty answer become a verdict.

1. `cortex-android-src/gate/keyguard.sh:25` - **adb** - owner: CORTEX Android lane.
   `boot=$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d ' \r')`
   A machine or a step without adb reads an empty boot state, which reads as a device that did not boot.

2. `tools/android/alhayat-room-behaviours-drive.sh:213` - **adb** - owner: Al-Hayat room Android lane.
   `ACT=$(adb shell cmd package resolve-activity --brief com.alhayat.room 2>/dev/null | tail -1 | tr -d '\r')`
   Without adb the resolved activity is empty, which reads as a package that declares none.

3. `tools/android/alhayat-room-behaviours-drive.sh:455` - **python3** - owner: Al-Hayat room Android lane.
   `LANDED=$(python3 tools/android/edit-field.py --read "ev/entry-after-$1.xml" 2>/dev/null | \`
   Without python3 the read is empty, which reads as a field that did not land.

4. `tools/android/alhayat-room-behaviours-drive.sh:777` - **adb** - owner: Al-Hayat room Android lane.
   `MP4_LIST=$(adb shell ls /sdcard/Movies/Al-Hayat/*.mp4 2>/dev/null | tr -d '\r' || true)`
   Without adb the list is empty, which reads as a recording that was never written.

5. `tools/android/alhayat-room-behaviours-drive.sh:779` - **adb** - owner: Al-Hayat room Android lane.
   `MP4_HDR=$(adb shell "head -c 12 /sdcard/Movies/Al-Hayat/*.mp4 2>/dev/null | od -c" 2>/dev/null || true)`
   Same read, same empty answer, and the header is what the recording claim is made from.

6. `tools/android/six-behaviours-selftest.sh:384` - **python3** - owner: Al-Hayat room Android lane.
   `STREAM=$(python3 - <<'PY' 2>/dev/null`
   A suite that cannot run its own reader has not proved anything, and the empty stream reads as a reader that
   answered nothing.

7. `tools/forge/desktop2-build-installers.sh:76` - **python3** - owner: FORGE lane.
   `v=$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1])).get("version",""))' "/tmp/pkjson/$t.json" 2>/dev/null || true)`
   Without python3 the version is empty, which reads as a package that carries none.

The lint's own `owner_of()` attributes every path under `tools/` to `tools/ci`, which is why the four files above
are named with their real lane here instead. `tools/ci/pre-existing-gates.json` carries the remaining count of 7
with a deadline of 2027-01-02, so this list either shrinks or the row comes back red with the reason written down.

## Two products update themselves past what a new install gets (PRODUCT defect, queued 2026-12-28)

A person who installs LUCID or PRISM today gets an older program than the one an existing install is already
running. Measured by the standing review of the live artefacts:

    lucid   payload 1.10.181   against a windows installer at 1.10.179
    prism   payload 1.0.158    against a desktop installer at 1.0.157

That is not a data defect and it does not want a hand edit: the installer has to be re-cut from the payload that
is already published, or the payload held until the installer catches up. It goes in the release queue as two
cuts - LUCID desktop (windows) and PRISM desktop - and it clears when the installer a new user downloads is the
version an existing install already runs.

Queued rather than done tonight because a re-cut is a release, and a release is the owner's call.

## A fixed file name republishes a different file every cut, and the count is kept here rather than in a passing run's log (opened 2027-01-01, not fixed)

The shape: two releases publish a file under one name with different bytes. A download page row links a name, so a
name that means two files is a row that can serve either one. Since 2027-01-01 the generator writes the version into
the file name (`unblock.mjs`, landed d45ec4d2), and this count only falls when a real cut ships with that generator.

The standing count, kept here so it does not depend on somebody opening a green run's log:

    https://datum-dl.pages.dev/duplicate-names.json   the measurement itself, rewritten by a generation that reads the whole release list
    tools/release/route-freshness.py                 compares that document against the reviewed baseline and prints both class counts every pass

Measured 2027-01-01 22:15 EET, source `duplicate-names.json` generated 2027-01-01T18:23:46.947Z, reviewed baseline 2026-12-30T14:43:03Z:

    payload          32   +0 against the reviewed 32
    installer/other  94   +8 against the reviewed 86

The eight names, each published under one name in two or three releases:

    alhayat-linux-unblock.sh     alhayat-linux-unblock.txt     alhayat-room-desktop-v1.5.354, v1.5.352, v1.5.335
    alhayat-windows-unblock.cmd  alhayat-windows-unblock.txt   the same three releases
    CORTEX-linux-unblock.sh      CORTEX-linux-unblock.txt      cortex-desktop-v5.162.45, v5.162.26
    CORTEX-windows-unblock.cmd   CORTEX-windows-unblock.txt    the same two releases

The rule the check follows, decided by the fleet owner on 2027-01-01 after seeing both shapes put to him: a name
ENTERING a duplicate class reds the pass, because that is how a route starts pointing at a file that is not the build;
a count that moves on names already in the class is churn, printed on every pass and not failed. The reason is in the
check's own docstring - a watch that reads non-zero every hour for a reason nobody will act on is a watch people stop
reading. That is exactly why the count has to be written here, where a person reads it, and not only into a run's output.

The count may only shrink. It falls when LUCID, CORTEX, ALMAHDY and alhayat-room's next cut after 1.5.354 publish with
the versioned generator; a cut dispatched before d45ec4d2 landed runs the workflow at its own ref and does not pick it
up. A future release that adds a same-named file with different bytes is a new entry and reds.

The debt underneath, of which this count is the symptom: every installer this fleet publishes is unsigned, so Windows
refuses the first run (Mark of the Web, then Smart App Control which a script cannot clear), Linux needs the execute bit
the AppImage arrives without, and macOS needs Gatekeeper opened. The cure is a signing certificate, which sits with the
owner and not in this repository. Until it exists every product of ours ships with a manual step, and this count is
where that stays visible instead of becoming furniture.
