#!/usr/bin/env python3
"""Decide the opening-gap row from two numbers measured on one machine.

usage: opening-gap-verdict.py --candidate N [--previous M] --ceiling N [--where TEXT]
       opening-gap-verdict.py --self-test

The row exists because the platform splash can outlive the app's own paint. Its ceiling (400 ms) rests on a handful of
readings on one emulator, and run 50973634991 proved what that costs: a package byte-identical to one that read 111 ms read
448 ms and went red. So the previous build's gap is measured in the same run on the same emulator (prev-gap.sh) and the two
numbers are read together:

  inside the ceiling                              -> pass, and the previous build's number is printed beside it
  past the ceiling, previous build measured       -> pass when the candidate is within 40% of the previous build's number,
                                                     because then this machine's handover moved for both builds and the
                                                     comparison the row exists for was still made on one machine;
                                                     fail when the candidate is worse than that, naming both numbers
  past the ceiling, previous build not measured   -> fail, with the fallback announced in the sentence

Exit 0 pass, 1 fail, 3 could-not-run (a number that is not a number). The 40% band is the same band main set for the
page-paint row on 2026-12-22: identical passes, 40% slower fails.
"""
import sys

BAND_PCT = 40


def verdict(candidate, previous, ceiling, where="", previous_where=""):
    """-> (exit code, sentence)"""
    if candidate is None:
        return 3, "COULD-NOT-RUN: the app reported no opening mark or no splash release on this launch, so the opening gap was not measured"
    if candidate < 0:
        return 3, "COULD-NOT-RUN: the candidate gap came back negative (%d ms), which is the impossible-order fault and not a gap" % candidate
    if candidate <= ceiling:
        line = ("the app drew its own opening mark and the platform splash was released %d ms later, inside the %d ms ceiling"
                % (candidate, ceiling))
        if previous is not None:
            line += " - and the previous build, measured in the same run on the same emulator%s, read %d ms" % (
                (" (" + previous_where + ")") if previous_where else "", previous)
        if where:
            line += ". That ceiling is a ceiling on this machine's behaviour, not a claim about a phone: it rests on %s" % where
        return 0, line
    if previous is None:
        # NO VERDICT, AND STILL RED. An unmeasured comparison is not a green - but a red about the harness must not wear the
        # clothes of a red about the build, or the first person to see it chases the app (main's instruction, 2026-12-22).
        # So the sentence starts with NO VERDICT and says in as many words which thing it is about. It must also be
        # impossible to confuse with the airplane rows' absent-artifact sentence: this one is about a NUMBER, that one about
        # the APK file.
        return 1, ("NO VERDICT: the previous build's opening gap could not be measured on this runner - either its APK never "
                   "arrived or the measurement failed on both attempts - so this row did NOT judge the app. This red is "
                   "about the harness, not the build. The candidate's own gap was %d ms against a %d ms ceiling, and that "
                   "number is not judged here"
                   % (candidate, ceiling))
    if previous <= 0:
        return 1, ("the platform splash was released %d ms after the app drew its own opening mark, past the %d ms ceiling, "
                   "and the previous build's own gap read %d ms on this runner, which is not a number to compare against"
                   % (candidate, ceiling, previous))
    # INTEGER ARITHMETIC ON THE LIMIT, not a rounded percentage: 561 against 400 is 40.25% worse, and a rounded 40 would
    # have let it through as "not worse than 40%". The band is a limit, so the limit is what is computed.
    limit = previous * (100 + BAND_PCT) // 100
    worse = (candidate - previous) * 100 // previous
    if candidate > limit:
        return 1, ("the platform splash was released %d ms after the app drew its own opening mark, and the previous build "
                   "measured in the same run on the same emulator%s read %d ms: %d%% worse, past both the %d%% band and the "
                   "%d ms ceiling. The splash is outliving the app's paint by more on this build than on the one in the shop"
                   % (candidate, (" (" + previous_where + ")") if previous_where else "", previous, worse, BAND_PCT, ceiling))
    # WHAT THIS GREEN MEANS, IN ITS OWN WORDS. The band absorbs a real regression as well as machine noise: 448 against a
    # previous build at 448 passes, and so does 620 against 448. That is the deliberate trade - a band narrow enough to
    # catch a 40%-scale slowdown would fail on a noisy machine every other run - but the sentence may never let a reader
    # conclude the app got faster or is as fast as it was. It says "within the band", and it says what the band cannot see.
    return 0, ("the platform splash was released %d ms after the app drew its own opening mark, and the previous build "
               "measured in the same run on the same emulator%s read %d ms (%+d%%): both are past the %d ms ceiling, and this "
               "build is WITHIN %d%% OF THE PREVIOUS BUILD ON THIS MACHINE - not as fast as it was, and not measured as "
               "faster. A slowdown of up to %d%% against the previous build would read the same way on this row, so this "
               "green says the two numbers came from one machine and the candidate is not more than %d%% worse; it does not "
               "say the handover is quick"
               % (candidate, (" (" + previous_where + ")") if previous_where else "", previous, worse, ceiling, BAND_PCT, BAND_PCT, BAND_PCT))


def self_test():
    n = 0
    failed = 0

    def ok(name, cond):
        nonlocal n, failed
        n += 1
        if cond:
            print("ok   " + name)
        else:
            failed += 1
            print("FAIL " + name)

    code, line = verdict(120, 118, 400)
    ok("a reading inside the ceiling passes", code == 0 and "120 ms" in line and "118 ms" in line)
    code, line = verdict(120, None, 400)
    ok("inside the ceiling passes with no previous number", code == 0 and "inside the 400 ms ceiling" in line)
    code, line = verdict(448, 430, 400)
    ok("past the ceiling with the previous build past it too passes", code == 0 and "both are past" in line)
    ok("that green says WITHIN the band, never as fast as it was",
       "WITHIN 40% OF THE PREVIOUS BUILD ON THIS MACHINE" in line and "not as fast as it was" in line and "as fast as it was." not in line)
    code, line = verdict(448, 430, 400, "", "right before the candidate's cold start, guest uptime 214 s")
    ok("the previous number is printed with the condition it was taken under",
       code == 0 and "right before the candidate's cold start, guest uptime 214 s" in line)
    code, line = verdict(620, 448, 400)
    ok("a 138% reading inside the band still passes, and the sentence says a slowdown would read the same",
       code == 0 and "A slowdown of up to 40%" in line)
    code, line = verdict(448, 448, 400)
    ok("identical numbers on one machine pass", code == 0 and "+0%" in line)
    code, line = verdict(448, 120, 400)
    ok("past the ceiling against a fast previous build fails", code == 1 and "273%" in line)
    code, line = verdict(560, 400, 400)
    ok("exactly 40 percent worse still passes", code == 0)
    code, line = verdict(561, 400, 400)
    ok("more than 40 percent worse fails", code == 1)
    code, line = verdict(448, None, 400)
    ok("past the ceiling with no previous number is red, and says NO VERDICT rather than a failure of the build",
       code == 1 and line.startswith("NO VERDICT:") and "did NOT judge the app" in line
       and "This red is about the harness, not the build" in line)
    ok("that sentence cannot be confused with the absent-artifact sentence",
       "no .apk under apk/" not in line and "APK this job reads" not in line)
    code, line = verdict(None, 120, 400)
    ok("no candidate number is could-not-run", code == 3)
    code, line = verdict(-12, 120, 400)
    ok("a negative gap is could-not-run, never a pass", code == 3)
    code, line = verdict(448, 0, 400)
    ok("a zero previous gap is refused rather than divided by", code == 1)
    print("opening-gap-verdict self-test: %d passed" % n if not failed else
          "opening-gap-verdict self-test: FAILED (%d of %d)" % (failed, n))
    return 1 if failed else 0


def main(argv):
    if "--self-test" in argv:
        return self_test()
    args = {}
    i = 1
    while i < len(argv):
        a = argv[i]
        if a in ("--candidate", "--previous", "--ceiling", "--where", "--previous-where"):
            args[a[2:]] = argv[i + 1] if i + 1 < len(argv) else ""
            i += 2
        else:
            print("unknown argument: " + a, file=sys.stderr)
            return 2
    try:
        candidate = int(args["candidate"]) if args.get("candidate", "").strip() else None
    except ValueError:
        candidate = None
    previous = None
    if args.get("previous", "").strip():
        try:
            previous = int(args["previous"])
        except ValueError:
            previous = None
    try:
        ceiling = int(args.get("ceiling") or 400)
    except ValueError:
        ceiling = 400
    code, line = verdict(candidate, previous, ceiling, args.get("where", ""), args.get("previous-where", ""))
    print(line)
    return code


if __name__ == "__main__":
    sys.exit(main(sys.argv))
