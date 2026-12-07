#!/usr/bin/env python3
"""Group consecutive launch frames into screens and fail when a launch shows more than one
opening screen before the app, or flashes a light (white) frame.

The user's rule (2026-12-07): opening a program shows exactly ONE screen before the app.
Usage: launch_phases.py ev/launch-*.png
"""
import sys, glob
import numpy as np
from PIL import Image

def sig(p):
    a = np.asarray(Image.open(p).convert('RGB').resize((48, 96))).astype(int)
    return a

def near(a, b, tol=10):
    return float((np.abs(a - b).max(axis=2) <= tol).mean()) > 0.97

frames = sorted(glob.glob(sys.argv[1]) if len(sys.argv) > 1 else [])
if not frames:
    print('FAIL: no launch frames'); sys.exit(1)
# Drop the frames that are still the home screen: the launch has not started in those.
if len(sys.argv) > 2:
    ref = sig(sys.argv[2])
    dropped = 0
    while frames and near(ref, sig(frames[0])):
        frames.pop(0); dropped += 1
    print('dropped %d frame(s) that were still the home screen' % dropped)
    if not frames:
        print('FAIL: the recording never shows the app starting'); sys.exit(1)
phases = []
for p in frames:
    a = sig(p)
    if phases and near(phases[-1][1], a):
        phases[-1][0].append(p)
    else:
        phases.append(([p], a))
print('%d frames, %d distinct screen(s):' % (len(frames), len(phases)))
bad = []
for i, (ps, a) in enumerate(phases):
    lum = a.mean()
    print('  screen %d: %s .. %s  mean luminance %.1f' % (i + 1, ps[0].split('/')[-1], ps[-1].split('/')[-1], lum))
    if lum > 170:
        bad.append('screen %d is a light/white flash (luminance %.0f)' % (i + 1, lum))
if len(phases) > 2:
    bad.append('%d screens before the app; the rule is one opening screen then the app' % (len(phases) - 1))
print('LAUNCH PASS: one opening screen, then the app' if not bad else 'FAIL: ' + ' | '.join(bad))
sys.exit(1 if bad else 0)
