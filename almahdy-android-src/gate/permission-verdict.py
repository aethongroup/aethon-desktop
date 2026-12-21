#!/usr/bin/env python3
"""What the microphone log actually says: granted, refused by the platform, or refused by a person.

The row used to be one grep for a grant line, and its absence printed "the page was never granted the
microphone". Run 50821084375 showed why that is wrong: the app's own log carried

  14:34:45.384 I ALMAHDY : page permission needs the Android dialog: [android.permission.RECORD_AUDIO]
  14:34:45.386 I ALMAHDY : page permission denied by the person, Android can ask again=false

Two milliseconds between asking and being refused. No dialog can be answered in 2 ms: the platform refused
without showing one, and marked it "can't ask again". The app asked correctly and then stopped asking, which
is right. A row that calls that "the page was never granted the microphone" accuses the app of the one thing
the log shows it did.

  granted           the page was granted the microphone                       (exit 0)
  platform-refused  asked, and refused in under PLATFORM_MS without a dialog   (exit 3, could-not-measure)
  refused-for-good  the app says Android will not show the dialog any more     (exit 3, could-not-measure)
  denied-by-person  asked, and refused after a person could have answered      (exit 1, a real red)
  not-asked         the page never asked for the microphone at all             (exit 3, could-not-measure)
"""
import re, sys

PLATFORM_MS = 1500
TS = re.compile(r'(\d\d)-(\d\d) (\d\d):(\d\d):(\d\d)\.(\d{1,3})')

def ms(line):
    m = TS.search(line)
    if not m:
        return None
    mo, d, h, mi, s, ms3 = (int(x) for x in m.groups())
    return (((d * 24 + h) * 60 + mi) * 60 + s) * 1000 + ms3

def main(path):
    try:
        lines = open(path, encoding='utf-8', errors='replace').read().splitlines()
    except OSError as e:
        print("COULD-NOT-RUN: %s could not be read (%s), so what the microphone got is unknown" % (path, e))
        return 3
    granted = [l for l in lines if 'page permission granted' in l]
    if granted:
        print("granted: %s" % granted[-1].split('ALMAHDY :')[-1].strip()[:160])
        return 0
    asked = [l for l in lines if 'page permission needs the Android dialog' in l]
    refused = [l for l in lines if 'page permission denied by the person' in l]
    for_good = [l for l in lines if 'page permission refused for good' in l]
    if asked and refused:
        a, b = ms(asked[-1]), ms(refused[-1])
        gap = (b - a) if (a is not None and b is not None) else None
        if gap is not None and 0 <= gap <= PLATFORM_MS:
            print("platform-refused: the page asked and Android refused %d ms later without a dialog "
                  "(can ask again=false), so this box cannot answer the microphone question" % gap)
            return 3
        if gap is None:
            print("denied-by-person: the page asked and the answer was a denial; the gap could not be read "
                  "from the log, so this is not counted as a platform refusal")
            return 1
        print("denied-by-person: the page asked and the answer came %d ms later, long enough to be a person "
              "answering Android's dialog" % gap)
        return 1
    if for_good:
        print("refused-for-good: the app reports Android will not show the dialog any more, so this box cannot "
              "answer the microphone question")
        return 3
    print("not-asked: the page never asked for the microphone in this log, so nothing about the grant is measured")
    return 3

if __name__ == '__main__':
    if len(sys.argv) != 2:
        print("usage: permission-verdict.py LOG", file=sys.stderr)
        sys.exit(2)
    sys.exit(main(sys.argv[1]))
