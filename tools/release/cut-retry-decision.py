#!/usr/bin/env python3
"""Decide whether a failed Al-Hayat Room Android cut gets its one retry.

The failure this exists for, measured 2026-12-20 on run 50642556595:

    * What went wrong:
    A problem occurred configuring root project 'alhayat'.
    > Could not resolve all artifacts for configuration ':classpath'.
       > Could not resolve org.jetbrains.kotlin:kotlin-stdlib-jdk8:1.9.20.

That is an artifact fetch, not a defect in the numbers: the version pair was derived and sent by the deploy's own
dispatch line, and the build died before it could read them. Nothing retried it, because the deploy that dispatched
it had finished long before, so the feed stayed a version behind with nobody to notice.

The rule is deliberately narrow. A retry is spent only when all three hold:

  * the failing step is the build step, "Build the release APK" - not a gate, not the publish, not the page check.
    A refusal by a gate is a verdict and re-running it is how a verdict gets worn down;
  * the log names a dependency that could not be resolved - the transient shape;
  * this is attempt 1. Attempt 2 is reported and stops. One retry, then a person.

Exit 0 = retry, 4 = no retry and why, 5 = the retry already happened and failed the same way, so stop and report.
"""
import argparse
import re
import sys

BUILD_STEP = "Build the release APK"

RESOLVE = re.compile(r"Could not resolve (?!all artifacts)([A-Za-z0-9_.\-]+:[A-Za-z0-9_.\-]+(?::[A-Za-z0-9_.\-+]+)?)")
UNRESOLVED = re.compile(r"Could not resolve all (?:artifacts|dependencies) for configuration '([^']+)'")


def decide(step, log, attempt):
    """Return (code, line). Pure: the same three inputs always give the same answer."""
    if attempt < 1:
        return 4, f"NO RETRY: attempt {attempt} is not a real attempt number, so nothing is retried."
    if step != BUILD_STEP:
        return 4, (f"NO RETRY: the run failed at '{step}', not at '{BUILD_STEP}'. A failure anywhere else is a "
                   f"verdict or a different fault, and re-running it would only make a red look like a fetch.")
    artifacts = [a.rstrip(".") for a in RESOLVE.findall(log)]
    if not artifacts:
        return 4, (f"NO RETRY: the run failed at '{BUILD_STEP}' but its log names no dependency that could not be "
                   f"resolved, so this is not the transient shape and it is left as it stands.")
    artifact = artifacts[0]
    config = UNRESOLVED.search(log)
    where = f" for configuration '{config.group(1)}'" if config else ""
    if attempt >= 2:
        return 5, (f"RETRY FAILED: attempt {attempt} failed at '{BUILD_STEP}' on the same artifact fetch again "
                   f"({artifact}){where}. One retry is all this mechanism spends, so it stops here. The fix is in "
                   f"alhayat-room-android-src/settings.gradle, whose repository set is google(), mavenCentral(), "
                   f"gradlePluginPortal(); that file belongs to the room lane, not to the retry.")
    return 0, (f"RETRY: attempt {attempt} failed at '{BUILD_STEP}' on an artifact fetch ({artifact}){where}, which is "
               f"transient by nature and not a verdict about this build. Re-running the same run once, which keeps "
               f"its inputs and makes this attempt 2. There is no second retry.")



# The version a run was asked for, read from the cut's own line rather than guessed:
#   "the page says 1.5.41 / 10541; this run was asked for 1.5.41 / 10541"
ASKED = re.compile(r"this run was asked for ([0-9]+\.[0-9]+\.[0-9]+) / ([0-9]+)")


def asked_version(log):
    """The version and code this run was asked for, or (None, None) when the log does not name them."""
    found = ASKED.findall(log)
    if not found:
        return None, None
    return found[-1][0], found[-1][1]

CASES = [
    # (step, log, attempt, want_code, must_appear)
    (BUILD_STEP, "> Could not resolve all artifacts for configuration ':classpath'.\n"
                 "   > Could not resolve org.jetbrains.kotlin:kotlin-stdlib-jdk8:1.9.20.",
     1, 0, "RETRY: attempt 1 failed at 'Build the release APK' on an artifact fetch "
           "(org.jetbrains.kotlin:kotlin-stdlib-jdk8:1.9.20)"),
    (BUILD_STEP, "> Could not resolve org.jetbrains.kotlin:kotlin-stdlib-jdk8:1.9.20.", 2, 5, "RETRY FAILED"),
    (BUILD_STEP, "> Could not resolve org.jetbrains.kotlin:kotlin-stdlib-jdk8:1.9.20.", 3, 5, "RETRY FAILED"),
    ("The page inside the package is the version this run was asked for",
     "FAIL: the page inside the package derives versionCode 10541 and this run was asked for 10540",
     1, 4, "NO RETRY"),
    (BUILD_STEP, "FAIL: the build finished and there is no app-release.apk", 1, 4, "NO RETRY"),
    (BUILD_STEP, "", 1, 4, "NO RETRY"),
    ("Publish the release", "> Could not resolve org.jetbrains.kotlin:kotlin-stdlib-jdk8:1.9.20.", 1, 4, "NO RETRY"),
    (BUILD_STEP, "> Could not resolve all artifacts for configuration ':classpath'.", 1, 4, "NO RETRY"),
]


ASKED_CASES = [
    ("the page says 1.5.41 / 10541; this run was asked for 1.5.41 / 10541", ("1.5.41", "10541")),
    ("no version line here", (None, None)),
    ("the page says 1.5.40 / 10540; this run was asked for 1.5.40 / 10540\nthe page says 1.5.41 / 10541; this run was asked for 1.5.41 / 10541", ("1.5.41", "10541")),
]


def self_test():
    bad = 0
    for log, want in ASKED_CASES:
        got = asked_version(log)
        if got != want:
            bad += 1
            print(f"SELF-TEST FAIL asked_version({log!r}) = {got!r}, wanted {want!r}")
    for step, log, attempt, want, must in CASES:
        code, line = decide(step, log, attempt)
        if code != want or must not in line:
            bad += 1
            print(f"SELF-TEST FAIL step={step!r} attempt={attempt}: got {code} {line!r}, wanted {want} with {must!r}")
    if bad:
        return 1
    print("SELF-TEST OK: an artifact fetch at the build step on attempt 1 is the only thing that retries; the same "
          "failure on attempt 2 or later stops and says where the fix belongs; a gate refusal, a build step that "
          "failed for another reason, an empty log, and a fetch in a step that is not the build all get no retry.")
    return 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--step", help="the name of the step that failed")
    ap.add_argument("--log", help="path to that job's log")
    ap.add_argument("--attempt", type=int, help="the run's attempt number")
    ap.add_argument("--self-test", action="store_true")
    ap.add_argument("--asked-version", action="store_true",
                    help="print the version and code this run was asked for, from its own log line")
    a = ap.parse_args()
    if a.self_test:
        return self_test()
    if a.asked_version:
        if a.log is None:
            ap.error("--asked-version needs --log")
        try:
            with open(a.log, "r", errors="replace") as f:
                log = f.read()
        except OSError as e:
            print(f"COULD-NOT-RUN: {a.log} could not be read ({e})", file=sys.stderr)
            return 3
        v, c = asked_version(log)
        if v is None:
            return 4
        print(f"{v} {c}")
        return 0
    if a.step is None or a.log is None or a.attempt is None:
        ap.error("--step, --log and --attempt are all required (or --self-test)")
    try:
        with open(a.log, "r", errors="replace") as f:
            log = f.read()
    except OSError as e:
        print(f"COULD-NOT-RUN: {a.log} could not be read ({e}), so whether this failure is a fetch is unknown. "
              f"Nothing is retried.", file=sys.stderr)
        return 3
    code, line = decide(a.step, log, a.attempt)
    print(line, file=sys.stderr if code else sys.stdout)
    return code


if __name__ == "__main__":
    sys.exit(main())
