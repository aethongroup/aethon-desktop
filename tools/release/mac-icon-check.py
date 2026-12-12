#!/usr/bin/env python3
"""mac-icon-check.py - the icon the macOS leg builds from has to be a PNG at 512 or larger.

Why: tools/desktop/assemble.mjs copies its input icon byte for byte into work/app/build/icon.png.
Pass it an .ico and build/icon.png is an ICO wearing a .png name; electron-builder then reads the
first image in that container and refuses the whole mac package with

    image .../work/app/build/icon.png must be at least 512x512

which is exactly how ORION's 0.5.4 mac leg died on 2026-12-12, after the linux leg had already
built. One input cannot serve both platforms: Windows wants the .ico, macOS wants the PNG. This
refuses the wrong file at the top of the leg, naming the input that carries it, instead of leaving
the reason to a line of electron-builder output 40 seconds into a build.

Usage:
  python3 tools/release/mac-icon-check.py <path>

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
        print("COULD-NOT-RUN [mac-icon]: no icon path given, so the macOS icon was not measured")
        return 3
    path = argv[1]
    if not os.path.exists(path):
        print(f"FAIL [mac-icon]: there is no icon at {path}, so the macOS package would ship Electron's own")
        return 1
    with open(path, "rb") as f:
        head = f.read(24)
    if head[:8] != PNG_MAGIC:
        print(
            f"FAIL [mac-icon]: {path} is not a PNG. The macOS icon has to be a PNG at {MIN} or larger - "
            "electron-builder refuses anything else and the build dies with 'must be at least 512x512'. "
            "Pass the .ico as icon (Windows) and a PNG through icon_mac."
        )
        return 1
    width, height = struct.unpack(">II", head[16:24])
    if width < MIN or height < MIN:
        print(f"FAIL [mac-icon]: {path} is a PNG at {width}x{height}; the macOS icon has to be at least {MIN}x{MIN}")
        return 1
    print(f"mac icon: {path} is a PNG at {width}x{height}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
