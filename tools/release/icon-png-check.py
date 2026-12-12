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


def self_test():
    """Drive every refusal in this file from bytes, so none of them needs a build to be reached.

    The two slots take different files, and the mistake is passing one where the other belongs, so each
    row below is a real file written to a temp dir and fed to the same main() the build calls.
    """
    import contextlib
    import io
    import tempfile

    cases = [0]
    bad = [0]

    def bad_row(why):
        print('SELF-TEST FAIL: ' + why)
        bad[0] += 1

    def row(name, argv, want_rc, want_text):
        cases[0] += 1
        buf = io.StringIO()
        try:
            with contextlib.redirect_stdout(buf):
                rc = main(argv)
        except Exception as exc:  # a removed rule turns into a raise here, and a raise is a red row, not a crash
            bad_row('%s: raised %s: %s' % (name, type(exc).__name__, exc))
            return
        out = buf.getvalue()
        if rc != want_rc:
            bad_row('%s: exited %d, wanted %d - %s' % (name, rc, want_rc, out.strip()))
        elif want_text not in out:
            bad_row("%s: exited %d but never said '%s' - %s" % (name, rc, want_text, out.strip()))
        else:
            print('PASS self-test: %s (exit %d, said: %s)' % (name, rc, want_text))

    def png(path, w, h):
        # magic, the IHDR length and tag, then the two 32-bit dimensions main() reads.
        with open(path, 'wb') as fh:
            fh.write(PNG_MAGIC + struct.pack('>I', 13) + b'IHDR' + struct.pack('>II', w, h) + b'\x08\x06\x00\x00\x00')

    def ico(path, sizes, kind=1):
        with open(path, 'wb') as fh:
            fh.write(struct.pack('<HHH', 0, kind, len(sizes)))
            for s in sizes:
                fh.write(struct.pack('<BBBBHHII', 0 if s >= 256 else s, 0 if s >= 256 else s, 0, 0, 1, 32, 0, 0))

    d = tempfile.mkdtemp()
    big = os.path.join(d, 'icon.png')
    small = os.path.join(d, 'small.png')
    text = os.path.join(d, 'icon.ico')
    png(big, 1024, 1024)
    png(small, 64, 64)
    with open(text, 'w') as fh:
        fh.write('not a picture\n')
    one = os.path.join(d, 'one.ico')
    ico(one, [256])
    tiny = os.path.join(d, 'tiny.ico')
    ico(tiny, [48, 128])
    good = os.path.join(d, 'good.ico')
    ico(good, [32, 256])
    short = os.path.join(d, 'short.ico')
    with open(short, 'wb') as fh:
        fh.write(b'\x00\x00')
    notico = os.path.join(d, 'notico.ico')
    ico(notico, [32, 256], kind=2)
    missing = os.path.join(d, 'nope.png')

    row('no path given is a could-not-run, not a pass', ['icon-png-check.py'], 3, 'COULD-NOT-RUN [icon-png]: no icon path given')
    row('a build icon that is not there', ['icon-png-check.py', missing], 1, 'there is no icon at')
    row('a file that is not a PNG', ['icon-png-check.py', text], 1, 'is not a PNG')
    row('a PNG below 512', ['icon-png-check.py', small], 1, 'is a PNG at 64x64')
    row('a PNG at 1024 passes', ['icon-png-check.py', big], 0, 'is a PNG at 1024x1024')
    row('an installer icon that is not there', ['icon-png-check.py', '--ico', missing], 1, 'there is no icon at')
    row('an installer icon too short to hold a header', ['icon-png-check.py', '--ico', short], 1, 'is too short to be an ICO')
    row('a file that is not an ICO at all', ['icon-png-check.py', '--ico', notico], 1, 'is not an ICO (type 2)')
    row('an installer icon with one size', ['icon-png-check.py', '--ico', one], 1, 'carries 1 size(s)')
    row('an installer icon with no size at 256', ['icon-png-check.py', '--ico', tiny], 1, 'carries no size at or above 256')
    row('an installer icon with a 256 in it passes', ['icon-png-check.py', '--ico', good], 0, 'is an ICO with 2 sizes')

    if bad[0]:
        print('SELF-TEST FAILED: %d of %d case(s) did not behave' % (bad[0], cases[0]))
        return 1
    print('self-test: %d/%d - every refusal in this file fires from bytes, and the two that must pass do'
          % (cases[0], cases[0]))
    return 0


def main(argv):
    if '--self-test' in argv:
        return self_test()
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
