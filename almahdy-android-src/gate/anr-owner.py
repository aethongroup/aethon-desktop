#!/usr/bin/env python3
"""Whose ANR dialog is on screen: the app's, or something else on the device?

Run 50857905822 went red with "an ANR dialog is on screen at launch ... so this is the app hanging and not a
starved device", and the dialog in its own window dump said:

  text="Pixel Launcher isn't responding"

and the event buffer said:

  am_anr : [0,1073,com.google.android.apps.nexuslauncher,885767749,Input dispatching timed out]

The row saw the words "isn't responding" and stopped reading. The launcher had ANR'd; the app had not. That row
then blocked a release twice in one evening, and a red that names the wrong process is the same fault as a green
that measured nothing.

  app <subject>    the dialog names the app                          (exit 1: a real red for the app)
  other <subject>  the dialog names something else on the device     (exit 0: not the app's)
  none             no "isn't responding" dialog in the dump          (exit 2)
  COULD-NOT-RUN    the dump could not be read                        (exit 3)
"""
import argparse, html, re, sys

PATTERNS = [re.compile(r'([^"<>]{2,60}?)\s+isn\'t responding', re.I),
            re.compile(r'([^"<>]{2,60}?)\s+لا يستجيب'),
            re.compile(r'([^"<>]{2,60}?)\s+مش بيستجيب')]

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('dump')
    ap.add_argument('--app-label', action='append', default=[])
    a = ap.parse_args()
    try:
        text = html.unescape(open(a.dump, encoding='utf-8', errors='replace').read())
    except OSError as e:
        print("COULD-NOT-RUN: %s could not be read (%s), so whose ANR it is unknown" % (a.dump, e))
        return 3
    subjects = []
    for t in re.findall(r'text="([^"]*)"', text):
        for p in PATTERNS:
            m = p.search(t)
            if m:
                subjects.append(m.group(1).strip())
    if not subjects:
        print("none")
        return 2
    subject = subjects[0]
    low = subject.lower()
    for label in a.app_label:
        if label and label.lower() in low:
            print("app %s" % subject)
            return 1
    print("other %s" % subject)
    return 0

if __name__ == '__main__':
    sys.exit(main())
