#!/usr/bin/env python3
"""icon-png-check.py - the icon a desktop leg builds from has to be a PNG at 512 or larger.

Why: tools/desktop/assemble.mjs copies its input icon byte for byte into work/app/build/icon.png, and
the app itself loads that file - main.js sets the window icon from it and splash.html shows it with a
relative img src. Pass an .ico and build/icon.png is an ICO wearing a .png name: the window and the
splash lose their mark, and electron-builder refuses the package with

    image .../work/app/build/icon.png must be at least 512x512   (macOS)
    image ...\work\app\build\icon.png must be at least 256x256  (Windows)

which is how ORION's 0.5.4 died twice on 2026-12-12, once on each platform. One PNG at 1024 clears
both floors and electron-builder derives whatever the platform wants from it, so there is one input
and this check refuses anything that is not a PNG, at the top of every leg, by name.

Usage:
  python3 tools/release/icon-png-check.py <path>            a PNG at 512 or larger (the build icon)
  python3 tools/release/icon-png-check.py --ico <path>      a real ICO, more than one size, largest 256+

Two modes because there are two slots and the mistake is passing one where the other belongs: the build
icon has to be a PNG (the app loads it), and the Windows installer's icon has to be an ICO with more than
one size (a single-size .ico is a PNG with a different extension and Windows downsamples it to mush).

Exit: 0 it is a PNG at 512 or larger (prints its size); 1 it is not, and says which input to use;
      3 no path was given, so nothing was measured.
"""
import os
import struct
import sys

PNG_MAGIC = b"\x89PNG\r\n\x1a\n"
MIN = 512


def ico_check(path):
    """A real ICO container, more than one size in it, largest at least 256."""
    if not os.path.exists(path):
        return 1, f'FAIL [icon-png]: there is no icon at {path}, so the installer would carry Electron\'s own'
    with open(path, 'rb') as f:
        head = f.read(6)
    if len(head) < 6:
        return 1, f'FAIL [icon-png]: {path} is too short to be an ICO'
    reserved, kind, count = struct.unpack('<HHH', head)
    if reserved != 0 or kind != 1:
        return 1, (f'FAIL [icon-png]: {path} is not an ICO (type {kind}). The Windows installer icon has to be '
                   'a real .ico: a PNG with an .ico extension is refused by the packager, and Windows would '
                   'downsample a single size to mush in the taskbar.')
    if count < 2:
        return 1, (f'FAIL [icon-png]: {path} carries {count} size(s). One size is a resized picture wearing an '
                   '.ico extension - build it with tools/brand/make-desktop-ico.py, which draws the small '
                   'sizes instead of resizing them.')
    with open(path, 'rb') as f:
        f.seek(6)
        entries = f.read(16 * count)
    sizes = []
    for i in range(count):
        w, h = entries[i * 16], entries[i * 16 + 1]
        sizes.append((w or 256, h or 256))
    largest = max(sizes)
    if largest[0] < 256:
        return 1, f'FAIL [icon-png]: {path} carries no size at or above 256; its largest is {largest[0]}x{largest[1]}'
    return 0, (f'icon: {path} is an ICO with {count} sizes, largest {largest[0]}x{largest[1]} '
               f'({", ".join("%dx%d" % s for s in sorted(sizes))})')


def main(argv):
    if len(argv) > 2 and argv[1] == '--ico':
        rc, line = ico_check(argv[2])
        print(line)
        return rc
    if len(argv) < 2 or not argv[1]:
        print("COULD-NOT-RUN [icon-png]: no icon path given, so the build icon was not measured")
        return 3
    path = argv[1]
    if not os.path.exists(path):
        print(f"FAIL [icon-png]: there is no icon at {path}, so the package would ship Electron's own")
        return 1
    with open(path, "rb") as f:
        head = f.read(24)
    if head[:8] != PNG_MAGIC:
        print(
            f"FAIL [icon-png]: {path} is not a PNG. The build icon has to be a PNG at {MIN} or larger - "
            "electron-builder refuses anything else and the build dies with 'must be at least 512x512'. "
            "Pass a PNG at 1024: every leg builds from it and the .ico is derived, not supplied."
        )
        return 1
    width, height = struct.unpack(">II", head[16:24])
    if width < MIN or height < MIN:
        print(f"FAIL [icon-png]: {path} is a PNG at {width}x{height}; the build icon has to be at least {MIN}x{MIN}")
        return 1
    print(f"icon: {path} is a PNG at {width}x{height}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
