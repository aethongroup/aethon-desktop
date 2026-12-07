#!/usr/bin/env python3
"""Read a recorded launch.

    python3 gate/start.py ev/frames-port port ev

The video starts before the app does, so the frames open on the launcher. The
app's own first frame is the first frame painted in the app's background
colour. From there the three frames the proof needs are exact offsets: the
first frame, +1 s and +11 s. Nothing is sampled from a running clock, so a
slow emulator cannot move them.
"""
import glob
import os
import re
import subprocess
import sys

frames_dir, tag, ev = sys.argv[1], sys.argv[2], sys.argv[3]
BG = (3, 12, 27)  # the app's own background, #030c1b
frames = sorted(glob.glob(os.path.join(frames_dir, 'p*.png')))
if not frames:
    print('FAIL: the recording produced no frames')
    sys.exit(1)


def sample(path, x=0.5, y=0.6):
    """The colour at a fraction of the frame."""
    r = subprocess.run(
        ['magick', path, '-format', '%%[fx:int(w*%s)] %%[fx:int(h*%s)]' % (x, y), 'info:'],
        capture_output=True, text=True)
    try:
        px, py = [int(v) for v in r.stdout.split()]
    except ValueError:
        return (0, 0, 0)
    r = subprocess.run(['magick', path, '-format', '%%[pixel:p{%d,%d}]' % (px, py), 'info:'],
                       capture_output=True, text=True)
    nums = [int(n) for n in re.findall(r'\d+', r.stdout)[:3]]
    return tuple(nums) if len(nums) == 3 else (0, 0, 0)


def fps():
    r = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0',
                        '-show_entries', 'stream=r_frame_rate', '-of', 'csv=p=0',
                        os.path.join(ev, 'eon-start-%s.mp4' % tag)],
                       capture_output=True, text=True)
    try:
        num, den = r.stdout.strip().split('/')
        return float(num) / float(den)
    except Exception:
        return 30.0


rate = fps()
first = None
for i, f in enumerate(frames):
    c = sample(f)
    if all(abs(a - b) <= 12 for a, b in zip(c, BG)):
        first = i
        break
if first is None:
    print('FAIL: the app never painted its own background in %d frames' % len(frames))
    sys.exit(1)

print('%s: %d frames at %.1f fps, the app is first painted at frame %d (+%.2fs into the recording)'
      % (tag, len(frames), rate, first + 1, first / rate))

want = [('1-first', 0.0), ('2-one-second', 1.0), ('3-eleven-seconds', 11.0)]
for name, off in want:
    idx = first + int(round(off * rate))
    if idx >= len(frames):
        print('NOTE: %s is past the end of the recording (%d frames)' % (name, len(frames)))
        idx = len(frames) - 1
    out = os.path.join(ev, 'eon-%s-%s.png' % (name, tag))
    subprocess.run(['magick', frames[idx], out], check=False)
    print('  %-18s frame %d (+%.2fs after the app\'s first frame) -> %s'
          % (name, idx + 1, (idx - first) / rate, out))

# The first twelve frames after the app appears, side by side, so the whole
# start is one picture: a second splash would be visible in it.
strip = []
for i in range(first, min(first + 12, len(frames))):
    lab = os.path.join(ev, '.lab-%s-%02d.png' % (tag, i - first))
    subprocess.run(['magick', frames[i], '-resize', '240x',
                    '-gravity', 'south', '-background', '#111111', '-splice', '0x20',
                    '-fill', '#ffd479', '-pointsize', '16',
                    '-annotate', '+0+2', 'f%02d +%.2fs' % (i - first + 1, (i - first) / rate),
                    lab], check=False)
    strip.append(lab)
out = os.path.join(ev, 'eon-0-start-%s.png' % tag)
subprocess.run(['montage'] + strip + ['-tile', '6x2', '-geometry', '+3+3',
                                      '-background', '#111111', out], check=False)
for lab in strip:
    try:
        os.remove(lab)
    except OSError:
        pass
print('  start strip -> %s' % out)
