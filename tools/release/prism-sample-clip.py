#!/usr/bin/env python3
"""Build PRISM's first-run sample clip: our own intro mark over the card's own gradient.

The sample used to be a still of the title card, so a new project's preview showed a card that moved by
1.5% of its height for four seconds - honest playback of an asset with no motion in it, and it reads as a
frozen editor. This composes a real 4s clip out of two things the app already ships: the gradient card
(same colours, same three glows as sampleCard() in index.html) and prism-intro.mp4, the animated mark the
app plays on launch. Nothing is stock and nothing is downloaded.

    python3 tools/release/prism-sample-clip.py            # writes prism/desk-src/app/media/prism-sample.mp4
"""
import subprocess, sys, os
from PIL import Image, ImageDraw, ImageFilter

W, H = 960, 540
OUT = "prism/desk-src/app/media/prism-sample.mp4"
SRC = "prism/desk-src/app/prism-intro.mp4"

def card():
    im = Image.new("RGB", (W, H))
    px = im.load()
    for y in range(H):
        for x in range(W):
            t = (x / W + y / H) / 2
            px[x, y] = (int(10 + t * 9), int(6 + t * 10), int(24 + t * 2))
    for cx, cy, col in ((300, 180, (255, 45, 149)), (660, 220, (255, 138, 61)), (480, 400, (255, 84, 112))):
        g = Image.new("L", (W, H), 0)
        d = ImageDraw.Draw(g)
        d.ellipse((cx - 260, cy - 260, cx + 260, cy + 260), fill=90)
        g = g.filter(ImageFilter.GaussianBlur(90))
        layer = Image.new("RGB", (W, H), col)
        im = Image.composite(layer, im, g.point(lambda v: int(v * 0.55)))
    return im

def main():
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    bg = "/tmp/prism-sample-bg.png"
    card().save(bg)
    # The mark is drawn on a near-black ground, so it is keyed onto the card rather than boxed into it.
    vf = (
        f"[0:v]scale={W}:{H},format=rgba[bg];"
        f"[1:v]scale=380:380,format=rgba,colorkey=0x08080c:0.10:0.25,"
        f"fade=t=in:st=0:d=0.5:alpha=1[mark];"
        f"[bg][mark]overlay=(W-w)/2:(H-h)/2-40:shortest=1,"
        f"drawtext=text='PRISM':fontcolor=white:fontsize=64:fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf:"
        f"x=(w-text_w)/2:y=h-150,"
        f"drawtext=text='DATUM TECHNOLOGY GROUP':fontcolor=0x9aa2c8:fontsize=22:"
        f"fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf:x=(w-text_w)/2:y=h-78"
    )
    cmd = ["ffmpeg", "-v", "error", "-y", "-loop", "1", "-i", bg, "-i", SRC,
           "-filter_complex", vf, "-t", "4", "-r", "30",
           "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "27", "-preset", "slow",
           "-movflags", "+faststart", "-an", OUT]
    subprocess.run(cmd, check=True)
    print(OUT, os.path.getsize(OUT), "bytes")

if __name__ == "__main__":
    main()
