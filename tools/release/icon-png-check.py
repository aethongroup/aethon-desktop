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
  python3 tools/release/icon-png-check.py <path>

Exit: 0 it is a PNG at 512 or larger (prints its size); 1 it is not, and says which input to use;
      3 no path was given, so nothing was measured.
"""
import os
import struct
import sys

PNG_MAGIC = b"\x89PNG\r\n\x1a\n"
MIN = 512


def main(argv):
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
