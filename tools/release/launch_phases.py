#!/usr/bin/env python3
"""Read a launch recording frame by frame and fail when the launch is not one opening screen
followed by the app.

The user's rule (2026-12-07): opening a program shows exactly ONE screen before the app - no
system splash followed by an app splash, no white flash then a coloured screen then the app.

Frames are grouped by the colour of their corners, which is what changes when one screen is
replaced by another. Motion inside the opening screen (the mark moving) does not change the
corner colour, so it stays one screen. Usage:

    launch_phases.py 'ev/rec-*.png' [home-screen-reference.png]
"""
import sys, glob
import numpy as np
from PIL import Image

def sig(p, size=(48, 96)):
    return np.asarray(Image.open(p).convert('RGB').resize(size)).astype(int)

def near(a, b, tol=10):
    return float((np.abs(a - b).max(axis=2) <= tol).mean()) > 0.97

def corner(a):
    k = 4
    patches = [a[:k, :k], a[:k, -k:], a[-k:, :k], a[-k:, -k:]]
    return np.median(np.concatenate([p.reshape(-1, 3) for p in patches]), axis=0)

frames = sorted(glob.glob(sys.argv[1] if len(sys.argv) > 1 else ''))
if not frames:
    print('FAIL: no launch frames'); sys.exit(1)

# Frames that are still the home screen are not part of the launch.
if len(sys.argv) > 2:
    ref = sig(sys.argv[2])
    dropped = 0
    while frames and near(ref, sig(frames[0])):
        frames.pop(0); dropped += 1
    print('dropped %d frame(s) that were still the home screen' % dropped)
    if not frames:
        print('FAIL: the recording never shows the app starting'); sys.exit(1)

phases = []
light = []
for p in frames:
    a = sig(p)
    if a.mean() > 170:
        light.append(p)
    c = corner(a)
    if phases and float(np.abs(phases[-1]['c'] - c).max()) <= 8:
        phases[-1]['n'] += 1
        phases[-1]['last'] = p
        phases[-1]['a'] = a
    else:
        phases.append({'c': c, 'first': p, 'last': p, 'n': 1, 'a': a})

print('%d frames, %d distinct screen(s):' % (len(frames), len(phases)))
for i, ph in enumerate(phases):
    print('  screen %d: %s .. %s (%d frames) corner rgb %s'
          % (i + 1, ph['first'].split('/')[-1], ph['last'].split('/')[-1], ph['n'],
             tuple(int(v) for v in ph['c'])))

bad = []
if light:
    bad.append('%d light/white frame(s), first at %s' % (len(light), light[0].split('/')[-1]))
if len(phases) > 2:
    bad.append('%d screens before the app; the rule is one opening screen then the app'
               % (len(phases) - 1))
if len(phases) == 1 and near(phases[0]['a'], sig(frames[-1])):
    bad.append('the last frame is still the opening screen: the app never painted')

print('LAUNCH PASS: one opening screen, then the app' if not bad else 'FAIL: ' + ' | '.join(bad))
sys.exit(1 if bad else 0)
