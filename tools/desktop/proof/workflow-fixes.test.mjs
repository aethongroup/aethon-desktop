#!/usr/bin/env node
// Fixes that live inside a file somebody may replace wholesale, held by a marker each.
//
// WHY. A fix in a workflow or a proof script is invisible to every test: nothing imports it, nothing
// calls it, and the only thing that notices it is gone is a run that goes red later - or, worse, a run
// that goes green because the check it carried was the check that vanished. On 2026-12-22 that
// happened for real: cd77c6f19, titled "lucid: the lift is measured against the box the CSS lays out
// against", added 555 lines to windows-self-update-proof.yml, which is a whole-file replacement of a
// workflow its title never mentions, and the exit-by-name fix landed 20 minutes earlier in 78e79774a
// went with the rest of the old file. The next run printed PASS and reported the job as a failure.
//
// So each fix below is a marker with the commit that introduced it and the reason it exists. This
// fails on the push that removes one, instead of three runs later when somebody reads a red that says
// "Process completed with exit code 1".
//
// Run: node tools/desktop/proof/workflow-fixes.test.mjs        (ROOT=<tree> to check another tree)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = process.env.ROOT || path.resolve(here, '../../..');

let failures = 0;
const ok = (name, cond, detail) => {
  if (cond) {
    console.log('ok   ' + name);
  } else {
    failures += 1;
    console.log('FAIL ' + name + (detail ? '\n       ' + detail : ''));
  }
};

const read = (rel) => {
  const p = path.join(root, rel);
  return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null;
};

// 1. The success ending of the Windows self-update judgement exits by name.
//    Introduced 78e79774a, lost in cd77c6f19, re-landed 902bcb15d. A pwsh step that falls off the end
//    exits with $LASTEXITCODE, so a step that printed PASS handed GitHub exit 1 (runs 51183985244 and
//    51190716343).
{
  const rel = '.github/workflows/windows-self-update-proof.yml';
  const s = read(rel);
  const passLine = 'PASS: a person pressed Update now on a one-click install and the app came back on';
  const at = s ? s.indexOf(passLine) : -1;
  const tail = at >= 0 ? s.slice(at, at + 1200) : '';
  ok(rel + ' - the PASS ending still exits 0 by name (78e79774a, re-landed 902bcb15d)',
    at >= 0 && /^\s*exit 0\s*$/m.test(tail),
    at < 0
      ? 'the PASS line itself is gone: the step that judges the update no longer prints its verdict'
      : 'the PASS line is there but no "exit 0" follows it: the step will exit with the last native command\'s status');
}

// 2. The a11y row re-reads the document before every query.
//    Introduced 18ef45ba9. A CDP node id belongs to the document that issued it, and a desktop app
//    navigates from its splash to the app after the first DOM.getDocument (run 51190716343 waited 150 s
//    on a document that had stopped existing).
{
  const rel = 'tools/desktop/proof/dialog-a11y.ps1';
  const s = read(rel);
  const marker = 'THE DOCUMENT IS RE-READ EVERY TIME ROUND';
  const reads = s ? (s.match(/DOM\.getDocument/g) || []).length : 0;
  ok(rel + ' - the wait re-reads the document each round (18ef45ba9)',
    !!s && s.includes(marker) && reads >= 2,
    !s ? 'file is gone' : 'marker ' + (s.includes(marker) ? 'present' : 'MISSING') + ', DOM.getDocument appears ' + reads + ' time(s)');
}

// 3. A download host that answered 429 is could-not-measure, not a kit that changed.
//    Introduced aacc127a6. Run 51190842023 hashed 53 KB of the worker's own error page and reported it
//    as "the kit is <sha>, this workflow pins <sha>" - a hash mismatch about a download that never ran.
{
  const rel = '.github/workflows/ident-desktop-release.yml';
  const s = read(rel);
  const marker = 'COULD-NOT-MEASURE: the setup kit was not fetched';
  const at = s ? s.indexOf(marker) : -1;
  const tail = at >= 0 ? s.slice(at, at + 900) : '';
  ok(rel + ' - a refused kit fetch is could-not-measure (aacc127a6)',
    at >= 0 && /exit 3/.test(tail),
    at < 0
      ? 'the COULD-NOT-MEASURE branch is gone: a 429 will be reported as a kit that changed'
      : 'the branch is there but does not exit 3');
}

// 4. A BUILD RECORD NAMES THE TREE THE LEG BUILT, NOT THE COMMIT THE DISPATCH CAME FROM.
//    Introduced cdaa9ec2a, after ferry-v0.1.20 built both legs and was refused twice by finalize: the tag
//    named 966c5d069, the windows build record said f3909f3e, and both were true of different commits -
//    github.sha is the CALLER's commit inside a reusable workflow, and the caller was main while the tree
//    was the tagged commit. A release that describes a tree it did not build is the same defect as a leg
//    that runs a stale tool and a tag that no longer matches the branch: three ways for the record to lie.
//    This is the check the writer cannot outlive: every build record must be written from BUILT_SHA, and
//    every leg that builds must resolve its own HEAD and export it.
{
  const rel = '.github/workflows/desktop-release.yml';
  const s = read(rel);
  // The records a leg writes about itself: anything that names a commit in a file it attaches.
  const writers = s ? [...s.matchAll(/printf[^\n]*at commit %s[^\n]*\n/g)].map((m) => m[0]) : [];
  const bad = writers.filter((line) => !line.includes('BUILT_SHA'));
  ok(rel + ' - every build record is written from the leg\'s own HEAD (cdaa9ec2a)',
    !!s && writers.length >= 1 && bad.length === 0,
    !s ? 'file is gone'
      : writers.length === 0 ? 'no build-record writer was found at all, so this check cannot see one'
        : bad.length + ' writer(s) still name a commit that is not BUILT_SHA: ' + bad.join(' | ').slice(0, 300));
  // ...and the export it reads has to exist in every leg that resolves its HEAD for the record. The step
  // named "The commit this platform was built from" is where each leg does that, so that is what is read:
  // a writer reading a variable nobody sets falls back to $GITHUB_SHA and is right only by accident.
  const legs = s ? (s.match(/- name: The commit this platform was built from/g) || []).length : 0;
  const exported = s
    ? (s.match(/- name: The commit this platform was built from[\s\S]{0,2500}?BUILT_SHA=\$SHA/g) || []).length
    : 0;
  ok(rel + ' - each leg that resolves its HEAD exports BUILT_SHA (cdaa9ec2a)',
    legs >= 1 && exported === legs,
    exported + ' of ' + legs + ' build-commit step(s) export BUILT_SHA: a leg that resolves HEAD without exporting it leaves the record to guess');

  // ...and the SAME RULE for the identity documents, which the first version of this check could not see.
  // Measured 2026-12-23: the build.txt writers were all fixed, and all three legs' build-identity-<container>.json
  // still wrote "source_commit":"$GITHUB_SHA" - the dispatch commit, beside a build.txt naming BUILT_SHA. One
  // release could then carry two records that disagreed about which commit built it, and the reader would have to
  // know which to trust. The check matched the phrase "at commit %s" and nothing else, so the json documents went
  // on lying for a day after the fix was called done: a guard written against one shape of record is not a guard
  // on the records.
  // The arguments sit on the continuation line - the printf line ends with a backslash - so the match carries
  // the line after it. A check that read only the format string would see the %s and none of what fills it,
  // which is the same blindness in a smaller place.
  const jsonWriters = s
    ? [...s.matchAll(/printf[^\n]*"source_commit":"%s"[^\n]*\\\n[^\n]*\n/g)].map((m) => m[0])
    : [];
  const jsonBad = jsonWriters.filter((line) => !line.includes('BUILT_SHA'));
  ok(rel + ' - every identity document is written from the leg\'s own HEAD too (2026-12-23)',
    !!s && jsonWriters.length >= 1 && jsonBad.length === 0,
    !s ? 'file is gone'
      : jsonWriters.length === 0 ? 'no identity-document writer was found at all, so this check cannot see one'
        : jsonBad.length + ' identity document(s) still record a commit that is not BUILT_SHA: ' + jsonBad.join(' | ').slice(0, 300));
}

//   2026-12-23: ten releases carried a latest.yml naming a file that did not exist, because GitHub turns the
//   spaces in an uploaded asset's name into dots and the manifest was written from the local name. The repair
//   was of the output; the fix is at the name: the installer is renamed to the name it will be served under
//   before anything writes that name down. This check fails if the rename leaves the manifest step, or if it
//   ever lands after the line that picks the file - which is the same defect with a later date on it.
{
  const rel = '.github/workflows/desktop-release.yml';
  const s = read(rel);
  // THE STEP'S BODY IS BOUNDED BY THE NEXT STEP, NOT BY A CHARACTER COUNT. Measured 2026-12-28 on
  // b2bc827: a correct commit added 444 characters inside this step - the PN spelling fix - which took it
  // from 3,645 characters to 4,089, past the 4,000 this window allowed. The check then reported "the
  // manifest step is gone" over a step that was there, with the rename still before the pick, and turned
  // the Desktop assemble smoke red on every push. A window a comment can walk out of is a check that goes
  // red for the tree growing.
  const start = s ? s.indexOf('- name: The update file electron-updater reads') : -1;
  const rest = start >= 0 ? s.slice(start) : '';
  const end = rest.indexOf('\n      - ', 1);
  const step = end >= 0 ? rest.slice(0, end) : rest;
  const settle = step.indexOf("case \"$f\" in");
  const pick = step.indexOf('EXE=$(ls *.exe');
  ok(rel + ' - the installer is renamed to its served name before latest.yml names it (2c7e1d9f8)',
    !!step && settle >= 0 && step.includes("tr ' ' '.'") && pick >= 0 && settle < pick,
    !step ? 'the manifest step is gone'
      : settle < 0 ? 'the name is no longer settled in the manifest step, so a space in a product name reaches latest.yml again'
        // A CHECK THAT NAMES THE WRONG REASON IS THE NEXT RED NOBODY CAN ACT ON. Measured 2026-12-28 while
        // proving this check could still fail: deleting the rename line alone left the `case` in place, so
        // the verdict was right and the sentence was "the rename runs after the file is picked" - about an
        // order that had not changed and a rename that was gone. Each way it can fail now says its own thing.
        : !step.includes("tr ' ' '.'") ? 'the rename itself is gone from the manifest step, so a space in a product name reaches latest.yml again'
          : pick < 0 ? 'no installer pick was found, so this check cannot see the order'
            : 'the rename runs after the file is picked, which is the same defect in a new place');
}

// N. The sweep refuses a pair the feed has left behind.
//    Added 2026-12-23 after main asked for the rule to live in the sweep rather than in one agent's
//    judgement on one dispatch. Room cut 1.5.79, 1.5.80 and 1.5.81 inside 95 minutes while the feed
//    generates about every 30, so the feed named 1.5.80 with 1.5.81 already published; proving
//    1.5.79 -> 1.5.80 would have come back red for the feed moving, not for the product failing.
{
  const rel = '.github/workflows/windows-updater-sweep.yml';
  const s2 = read(rel);
  const marker = 'Refuse a pair the feed has left behind, or one that skips a newer cut';
  const at = s2 ? s2.indexOf(marker) : -1;
  const body = at >= 0 ? s2.slice(at, at + 2000) : '';
  ok(rel + ' - the sweep refuses a pair the feed has left behind (2026-12-23)',
    at >= 0 && /pick-pair\.mjs/.test(body) && /exit "\$rc"/.test(body),
    at < 0
      ? 'the rule step is gone: the sweep will sweep whatever pair it is handed, including one the feed has already left behind'
      : 'the step is there but no longer runs pick-pair.mjs or no longer fails on its refusal');
}

// N+1. The static "this product writes no update.log" verdict stays deleted.
//    Deleted 2026-12-23. Run 51275573207 printed it ("this pair cannot be measured, ever") and then read a
//    populated update.log from the exact path it named: a grep of an unpacked app cannot know how a path is
//    built. Main: delete the check rather than repair it - the runtime log is the evidence.
{
  const rel = '.github/workflows/windows-self-update-proof.yml';
  const s2 = read(rel);
  ok(rel + ' - no static verdict that a build writes no update.log (deleted 2026-12-23)',
    s2 !== null && !/Write-Host "COULD-NOT-RUN: this product's shell does not write update\.log/.test(s2),
    s2 === null
      ? 'the workflow is gone'
      : 'the static verdict is back: it will declare a measurable pair unmeasurable on a string grep');
}

// N+2. The press step gets a launch that actually asks the feed.
//    Added 2026-12-23. Room 1.5.80 restarted itself to take a new page package, the second launch fell inside
//    the app's four-hour check window, and the row measured nothing while reading like a product that will not
//    offer. The app's own line - "the check was skipped (checked-recently)" - is the fact; the row forces a
//    fresh check by clearing update-check.json and relaunching, and says so.
{
  const rel = 'tools/desktop/proof/press-update.ps1';
  const s2 = read(rel);
  ok(rel + ' - a skipped check is retried on a relaunched app, and said out loud (2026-12-23)',
    s2 !== null && /function Restart-ForFreshCheck/.test(s2) && /update-check\.json/.test(s2)
      && s2.includes("the check was skipped \\("),
    s2 === null ? 'the press script is gone' : 'the cadence retry is gone: a row can measure the app\'s check window and report it as no offer');
}

// N+3. The sweep takes its not-measured reason from the app's own log, or files a harness fault.
//    Added 2026-12-23, Main's rule: "no offer" and "check skipped" are different facts. A row with no app-log
//    line is the instrument's fault, not the product's.
{
  const rel = '.github/workflows/windows-updater-sweep.yml';
  const s2 = read(rel);
  ok(rel + ' - a not-measured row quotes the app\'s own log, or it is a harness fault (2026-12-23)',
    s2 !== null && /the app's own cadence skipped its check this launch/.test(s2) && /harness-fault/.test(s2),
    s2 === null ? 'the sweep is gone' : 'the rule is gone: a row can report not-measured with no line from the app');
}

// N+4. A row that measured nothing says so in the run list, and exits 3 rather than 1.
//    Added 2026-12-23, Main: a step that prints "Nothing here is a verdict about IDENT" and then turns the job
//    red has said one thing and done another, and the run list is believed over the sentence. Run 51297582151
//    read as an IDENT failure when its own words said it had measured nothing.
{
  const rel = '.github/workflows/windows-self-update-proof.yml';
  const s2 = read(rel);
  ok(rel + ' - a not-measured row is named in the run list and does not exit 1 (2026-12-23)',
    s2 !== null && /NOT MEASURED - Windows self-update/.test(s2) && /actions: write/.test(s2)
      && /steps\.press\.outputs\.measured == 'false'/.test(s2),
    s2 === null ? 'the workflow is gone' : 'the not-measured naming is gone: a red row can again read as a broken product');
}

// N+5. An offer that a restart swallowed is retried, not reported as no offer.
//    Added 2026-12-23 after FORGE 1.0.57 (twice) and IDENT 2.2.86: the app writes "offering <v>", starts again
//    ~3 s later, and the instance the row measures never offers. The app did offer - the row must not say it did
//    not. One fresh launch, and the line that says why.
{
  const rel = 'tools/desktop/proof/press-update.ps1';
  const s2 = read(rel);
  ok(rel + ' - an offer lost to the app\'s own restart is retried on a fresh launch (2026-12-23)',
    s2 !== null && /function Test-OfferLostToRestart/.test(s2) && /Test-OfferLostToRestart \$LogPath/.test(s2),
    s2 === null ? 'the press script is gone' : 'the restart retry is gone: a row will report "no offer" about a launch that did offer');
}

// N+6. The press step reads only the lines its own launch wrote.
//    Added 2026-12-23 after run 51297582151: the a11y step launches the app, reads it and kills it, then the press
//    step launches its own - and the press step quoted the killed instance's offer as its own and would have
//    retried on the harness's own second launch. The row starts two instances; the log is one file.
{
  const rel = 'tools/desktop/proof/press-update.ps1';
  const s2 = read(rel);
  ok(rel + ' - the press step reads only the lines its own launch wrote (2026-12-23)',
    s2 !== null && /function Get-NewLogLines/.test(s2) && /\$script:logBase/.test(s2),
    s2 === null ? 'the press script is gone' : 'the baseline is gone: the press step will read the a11y instance\'s lines as its own');
}

// N+7. The a11y launch does not spend the press launch's check.
//    Added 2026-12-23: the a11y instance writes userData/update-check.json, which puts the press launch inside the
//    shell's four-hour window. Removing it makes the press launch a first ask, which is what a person gets.
{
  const rel = '.github/workflows/windows-self-update-proof.yml';
  const s2 = read(rel);
  ok(rel + ' - the a11y launch leaves no check window behind for the press launch (2026-12-23)',
    s2 !== null && /removed the check window the a11y launch wrote/.test(s2),
    s2 === null ? 'the workflow is gone' : 'the cleanup is gone: the press launch will be inside the a11y launch\'s window');
}

// N+8. The pair rule pages deep enough to see the build below the to-version.
//    Added 2026-12-23: cortex-desktop-v5.162.21 was published at 2026-12-21T17:53:32Z and the repo had cut more
//    than 300 releases since, so a three-page window made pick-pair refuse 5.162.21 -> 5.162.24 with "nothing is
//    published below 5.162.24" about a build that was published and downloadable.
{
  const rel = 'tools/desktop/proof/pick-pair.mjs';
  const s2 = read(rel);
  /* THE WITNESS CHECKS THE RULE, NOT THE NUMBER. It pinned `page <= 12` and went red on 2026-12-25 when the
     ceiling was legitimately widened to 40 to reach a build 300 releases back - a proof file reporting a fix as
     gone when the fix was still there and stronger. What must hold is that the read stops when it has a build
     below the to-version, that the ceiling is a named constant, and that the sentence it throws names that same
     constant: the defect the widening left behind was a message claiming twelve pages while the loop allowed 40. */
  ok(rel + ' - the release window reaches the build below the to-version (2026-12-23)',
    s2 !== null && /const below = \(\) =>/.test(s2) && /page <= PAGE_CEILING/.test(s2)
      && /const PAGE_CEILING = \d+/.test(s2) && /if \(toVersion && below\(\)\) \{ pagedToEnd = true; break; \}/.test(s2)
      && /longer than \$\{PAGE_CEILING\} pages/.test(s2),
    s2 === null ? 'pick-pair is gone'
      : 'the fixed window is gone: the read no longer pages until it holds a build below the to-version, or its ceiling and the sentence it throws disagree again');
}

// N+9. The press launch's baseline is the count taken before the app was started.
//    Added 2026-12-23 after FERRY run 51320887400: the workflow starts the app and then runs the press script,
//    so a count taken inside the script already held this launch's own "start" line, and the row printed
//    "this launch starts at line 8" over a launch whose start line was 6. The workflow now hands over the count
//    it took before Start-Process, and the script prefers it.
{
  const wf = read('.github/workflows/windows-self-update-proof.yml');
  const ps = read('tools/desktop/proof/press-update.ps1');
  ok('.github/workflows/windows-self-update-proof.yml + press-update.ps1 - the baseline is counted before the app is started (2026-12-23)',
    wf !== null && ps !== null && /-LogBase \$logBefore/.test(wf) && /\[int\]\$LogBase/.test(ps)
      && /\$LogBase -ge 0 -and \$LogBase -le \$counted/.test(ps),
    wf === null || ps === null ? 'the workflow or the press script is gone'
      : 'the handed-over baseline is gone: the press step will call its own launch\'s first lines an earlier instance\'s');
}

// N+10. A row with no start line reads the running process's own image instead of giving up.
//    Added 2026-12-24 after Al-Hayat Room ended three rows in a row (51402045001, 51408247201, 51460389818) with
//    "COULD-NOT-TELL: there is no start line to read (the from-build keeps no update.log, or never wrote one)" -
//    a sentence that was false each time, because the log existed and held the press. What is missing is a line
//    from the NEW instance, and the process that came back still carries its version in its own image. Reading it
//    turns a standing unknown into a measurement, and gives the row a FAIL path it did not have: an old image
//    running under a replaced exe is exactly the half-replaced install this row exists to catch.
{
  const rel = '.github/workflows/windows-self-update-proof.yml';
  const s2 = read(rel);
  ok(rel + ' - a row with no start line reads the running process image (2026-12-24)',
    s2 !== null && /MainModule\.FileVersionInfo\.FileVersion/.test(s2) && /RUNNING PASS from the process image/.test(s2)
      && /the app wrote no start line this launch/.test(s2),
    s2 === null ? 'the workflow is gone' : 'the image fallback is gone: a product that writes no start line can only ever report not-measured');
}

// N+11. The row that proves the promise compares the bytes to the feed's own row, and forces nothing.
//    Added 2026-12-24. windows-self-update-from-feed.yml is the row where a person installs the build they
//    are given, opens it, and the app offers the newer one and updates itself. Its three assertions are the
//    whole point: the offer names the version under test, the downloaded file's name, size and sha256 equal
//    the live feed's row, and the version on disk afterwards is that version. It must also stay unforced: no
//    planted dismissal, no cleared check window. A row that compares the bytes only to what the app says
//    about itself is not the same claim, and a row that clears the check window measures the harness.
{
  const rel = '.github/workflows/windows-self-update-from-feed.yml';
  const s2 = read(rel);
  const ps = read('tools/desktop/proof/press-update.ps1');
  ok(rel + ' - the row compares the bytes to the feed row and forces nothing (2026-12-24)',
    s2 !== null && /steps\.feed\.outputs\.feed_sha/.test(s2) && /steps\.feed\.outputs\.feed_size/.test(s2)
      && /-NoCadenceRetry/.test(s2) && /NO STUB, NO PLANTED DOCUMENT, NO FORCED CHECK/.test(s2),
    s2 === null ? 'the from-feed row is gone' : 'the row no longer holds its three assertions');
  // Two ways this row could pass without proving anything, both named by Main on 2026-12-24:
  //   - it starts where it ends (install the version under test and "update" to it);
  //   - the offer never appears and the row waits instead of failing, when a person opening the app and not
  //     being offered the update is exactly the failure they experience.
  ok(rel + ' - a row that starts where it ends fails, and a missing offer fails rather than waiting (2026-12-24)',
    s2 !== null && /This pair can prove something/.test(s2) && /the row installs the version it proves/.test(s2)
      && /never wrote a line offering/.test(s2) && /This is the product, not the press/.test(s2),
    s2 === null ? 'the from-feed row is gone' : 'one of the two empty-proof guards is gone');
  ok('tools/desktop/proof/press-update.ps1 - a row can ask for no cadence retry (2026-12-24)',
    ps !== null && /\[switch\]\$NoCadenceRetry/.test(ps) && /NOT FORCED: this row does not clear the check window/.test(ps),
    ps === null ? 'the press script is gone' : 'the unforced switch is gone: every row would clear the check window');
}

if (failures) {
  console.log('\n' + failures + ' fix(es) are gone from the tree. Each line above names the commit that put it there and why it exists; restore it rather than deleting the check.');
  process.exit(1);
}
console.log('\nevery recorded fix is still in the tree');
