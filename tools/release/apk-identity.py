#!/usr/bin/env python3
"""What an APK says about itself, read out of the artifact and nowhere else.

Why this exists: on 2026-12-21 the EON android cut refused twice because the site dispatched 1.12.33 while
the tree still said 1.12.31, and the only way to answer "what is in the APK" was to read a build log. A log
is what a build said about itself; the artifact is what it is. So this reads two independent things out of
the package and prints them side by side:

  version.json   assets/public/version.json (or assets/version.json), the identity the build writes
  the manifest   AndroidManifest.xml, binary XML, for versionName and versionCode - the pair Android
                 itself enforces and the one a store reads

They must agree. When they do not, that is a package whose own two documents disagree about what it is,
which is a worse fault than a stale row, and it exits 1 rather than choosing a winner.

Usage:
  python3 tools/release/apk-identity.py --url https://.../EON-Android-1.12.31.apk
  python3 tools/release/apk-identity.py --file /tmp/eon.apk
  python3 tools/release/apk-identity.py --selftest
"""
import io
import json
import struct
import sys
import urllib.request
import zipfile

UA = {"User-Agent": "apk-identity"}


def read_string_pool(buf, off):
    """The string pool chunk at `off`, as a list of str."""
    _type, header_size, _size = struct.unpack_from("<HHI", buf, off)
    count, _styles, flags, strings_start, _styles_start = struct.unpack_from("<IIIII", buf, off + 8)
    utf8 = bool(flags & (1 << 8))
    offsets = struct.unpack_from("<%dI" % count, buf, off + header_size)
    base = off + strings_start
    out = []
    for o in offsets:
        p = base + o
        if utf8:
            # two lengths: utf16 length, then utf8 byte length, each 1 or 2 bytes
            n = buf[p]
            p += 2 if (n & 0x80) else 1
            n = buf[p]
            if n & 0x80:
                n = ((n & 0x7F) << 8) | buf[p + 1]
                p += 2
            else:
                p += 1
            out.append(buf[p:p + n].decode("utf-8", "replace"))
        else:
            n = struct.unpack_from("<H", buf, p)[0]
            p += 2
            if n & 0x8000:
                n = ((n & 0x7FFF) << 16) | struct.unpack_from("<H", buf, p)[0]
                p += 2
            out.append(buf[p:p + n * 2].decode("utf-16-le", "replace"))
    return out


def manifest_identity(raw):
    """versionName and versionCode out of an APK's binary AndroidManifest.xml.

    The manifest is Android's own statement about the package: versionName is a string attribute and
    versionCode an int, and both sit on the <manifest> element. Attribute names come from the string pool
    by index, so this walks the chunk table and reads the first start-element called "manifest" rather
    than scanning the bytes for something that looks like a version.
    """
    if struct.unpack_from("<H", raw, 0)[0] != 0x0003:
        raise ValueError("not a binary XML document")
    strings = None
    resmap = []
    off = 8
    while off + 8 <= len(raw):
        ctype, hsize, csize = struct.unpack_from("<HHI", raw, off)
        if csize == 0:
            break
        if ctype == 0x0001:
            strings = read_string_pool(raw, off)
        elif ctype == 0x0180:
            n = (csize - hsize) // 4
            resmap = list(struct.unpack_from("<%dI" % n, raw, off + hsize))
        elif ctype == 0x0102 and strings:
            name_idx = struct.unpack_from("<I", raw, off + 20)[0]
            attr_start, attr_size, attr_count = struct.unpack_from("<HHH", raw, off + 24)
            if strings[name_idx] == "manifest":
                version_name, version_code = None, None
                for i in range(attr_count):
                    a = off + 16 + attr_start + i * attr_size
                    _ns, aname, _raw = struct.unpack_from("<III", raw, a)
                    dtype, data = struct.unpack_from("<BB", raw, a + 15)[0], struct.unpack_from("<I", raw, a + 16)[0]
                    key = strings[aname] if aname < len(strings) else ""
                    if key in ("versionName", "versionCode"):
                        if key == "versionName":
                            version_name = strings[data] if dtype == 0x03 and data < len(strings) else str(data)
                        else:
                            version_code = data
                    elif aname < len(resmap) and resmap[aname] == 0x0101021B:
                        version_code = data
                    elif aname < len(resmap) and resmap[aname] == 0x0101021C:
                        version_name = strings[data] if dtype == 0x03 and data < len(strings) else str(data)
                return version_name, version_code
        off += csize
    raise ValueError("no <manifest> element in the binary manifest")


def identity_from_apk(data):
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        names = z.namelist()
        # THE SHAPE IS NOT FIXED, SO THE READER DOES NOT ASSUME ONE. Measured 2026-12-21: CORTEX nests the
        # version under "package", ORION writes assets/www/version.json, and the rest write
        # assets/public/version.json or assets/version.json. A reader that knows one path reports a gap
        # that is not there, so it takes the shallowest version.json under assets/ (or at the root) and
        # says which one it read.
        candidates = [n for n in names
                      if n == "version.json" or (n.startswith("assets/") and n.endswith("/version.json"))]
        if not candidates:
            raise ValueError("the APK carries no version.json under assets/ and none at its root")
        candidates.sort(key=lambda n: (n.count("/"), len(n)))
        where = candidates[0]
        ident = json.loads(z.read(where).decode("utf-8", "replace"))
        ident["_identity_path"] = where
        if "AndroidManifest.xml" not in names:
            raise ValueError("the APK carries no AndroidManifest.xml")
        version_name, version_code = manifest_identity(z.read("AndroidManifest.xml"))
    return ident, version_name, version_code


def identity_version(ident):
    """The version a package's identity document states, in either of the two shapes the fleet writes.

    Most products put "version" at the top; CORTEX nests it under "package" beside its own versionCode.
    Measured 2026-12-21: reading only the top level made a perfectly good CORTEX package look like one
    contradicting itself, which is the worst kind of false red on this check.
    """
    v = ident.get("version")
    if v is None:
        pkg = ident.get("package") or {}
        v = pkg.get("version") if isinstance(pkg, dict) else None
    return v


def identity_version_code(ident):
    pkg = ident.get("package") or {}
    return pkg.get("versionCode") if isinstance(pkg, dict) else None


def main(argv):
    data = None
    if "--url" in argv:
        url = argv[argv.index("--url") + 1]
        req = urllib.request.Request(url, headers=UA)
        with urllib.request.urlopen(req, timeout=120) as r:
            data = r.read()
    elif "--file" in argv:
        data = open(argv[argv.index("--file") + 1], "rb").read()
    else:
        print("usage: apk-identity.py --url URL | --file PATH | --selftest")
        return 2
    try:
        ident, vname, vcode = identity_from_apk(data)
    except Exception as e:
        print(f"COULD-NOT-RUN: the APK's own identity could not be read ({e})")
        return 3
    stated = identity_version(ident)
    print(f"version.json   {ident.get('_identity_path')} product={ident.get('product')} version={stated} "
          f"build={ident.get('build')}"
          + (f" versionCode={identity_version_code(ident)}" if identity_version_code(ident) is not None else ""))
    print(f"manifest       versionName={vname} versionCode={vcode}")
    if not vname or vcode is None:
        print("COULD-NOT-RUN: the manifest states no versionName or versionCode, so the package's own pair "
              "was not measured")
        return 3
    if str(vname) != str(stated):
        print(f"DISAGREE the package's two documents disagree: version.json says {stated} and the manifest "
              f"says versionName {vname}. That is the package contradicting itself, not a stale row.")
        return 1
    derived = None
    parts = str(stated).split(".")
    if len(parts) == 3 and all(p.isdigit() for p in parts):
        derived = int(parts[0]) * 10000 + int(parts[1]) * 100 + int(parts[2])
    if derived is not None and int(vcode) != derived:
        print(f"DISAGREE versionName {vname} derives versionCode {derived} and the manifest carries {vcode}")
        return 1
    ident_code = identity_version_code(ident)
    if ident_code is not None and int(ident_code) != int(vcode):
        print(f"DISAGREE version.json states versionCode {ident_code} and the manifest carries {vcode}")
        return 1
    print(f"AGREE version {stated} and versionCode {vcode} are the package's own pair"
          + (f", and {vcode} is what {stated} derives" if derived is not None else ""))
    return 0


def derived_code(version):
    """The versionCode this project derives from a three-part version, or None."""
    parts = str(version).split(".")
    if len(parts) == 3 and all(p.isdigit() for p in parts):
        return int(parts[0]) * 10000 + int(parts[1]) * 100 + int(parts[2])
    return None


def _selftest():
    """A planted binary manifest and a planted APK, so the reader is proved able to read and to fail."""
    import contextlib
    import os
    import tempfile

    def build_manifest(vname, vcode):
        strings = ["versionCode", "versionName", "manifest", "android", vname]
        data = b""
        offsets = []
        for s in strings:
            offsets.append(len(data))
            data += struct.pack("<H", len(s)) + s.encode("utf-16-le") + b"\x00\x00"
        while len(data) % 4:
            data += b"\x00"
        hdr = 28
        strings_start = hdr + 4 * len(strings)
        pool = struct.pack("<HHI", 0x0001, hdr, strings_start + len(data)) + struct.pack(
            "<IIIII", len(strings), 0, 0, strings_start, 0) + struct.pack("<%dI" % len(strings), *offsets) + data
        resmap = struct.pack("<HHI", 0x0180, 8, 8 + 4 * 4) + struct.pack("<4I", 0, 0x0101021B, 0x0101021C, 0)
        attrs = b""
        for name_idx, dtype, value in ((0, 0x10, vcode), (1, 0x03, 4)):
            attrs += struct.pack("<III", 0xFFFFFFFF, name_idx, 0xFFFFFFFF) + struct.pack("<HBBI", 8, 0, dtype, value)
        start = struct.pack("<HHI", 0x0102, 16, 16 + 20 + len(attrs)) + struct.pack(
            "<IIII", 1, 0xFFFFFFFF, 0xFFFFFFFF, 2) + struct.pack("<HHHHHH", 20, 20, 2, 0, 0, 0) + attrs
        body = pool + resmap + start
        return struct.pack("<HHI", 0x0003, 8, 8 + len(body)) + body

    def apk(vname, vcode):
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as z:
            z.writestr("assets/public/version.json",
                       json.dumps({"product": "x", "version": vname, "build": "v0"}))
            z.writestr("AndroidManifest.xml", build_manifest(vname, vcode))
        return buf.getvalue()

    bad = 0
    for vname, vcode in (("1.12.33", 11233), ("2.6.24", 20624)):
        got = manifest_identity(build_manifest(vname, vcode))
        if got != (vname, vcode):
            print(f"FAIL selftest: planted {vname}/{vcode} read as {got}")
            bad += 1
    if derived_code("1.12.33") != 11233 or derived_code("2.6.24") != 20624:
        print("FAIL selftest: the derived versionCode is not what this project's scheme produces")
        bad += 1

    with tempfile.TemporaryDirectory() as d:
        # agreeing pair -> exit 0
        good = os.path.join(d, "good.apk")
        open(good, "wb").write(apk("1.12.33", 11233))
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            rc = main(["--file", good])
        if rc != 0 or "AGREE" not in buf.getvalue():
            print(f"FAIL selftest: an agreeing pair exited {rc}: {buf.getvalue().strip()[:160]}")
            bad += 1
        # versionName disagrees with version.json -> exit 1
        mixed = os.path.join(d, "mixed.apk")
        b = io.BytesIO()
        with zipfile.ZipFile(b, "w") as z:
            z.writestr("assets/public/version.json", json.dumps({"product": "x", "version": "1.12.31"}))
            z.writestr("AndroidManifest.xml", build_manifest("1.12.33", 11233))
        open(mixed, "wb").write(b.getvalue())
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            rc = main(["--file", mixed])
        if rc != 1 or "DISAGREE" not in buf.getvalue():
            print(f"FAIL selftest: a package contradicting itself exited {rc}")
            bad += 1
        # versionCode does not derive from versionName -> exit 1
        wrong = os.path.join(d, "wrong.apk")
        open(wrong, "wb").write(apk("1.12.33", 11231))
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            rc = main(["--file", wrong])
        if rc != 1 or "DISAGREE" not in buf.getvalue():
            print(f"FAIL selftest: a versionCode that does not derive from its versionName exited {rc}")
            bad += 1
        # no identity documents -> exit 3, never a pass
        empty = os.path.join(d, "empty.apk")
        b = io.BytesIO()
        with zipfile.ZipFile(b, "w") as z:
            z.writestr("classes.dex", b"x")
        open(empty, "wb").write(b.getvalue())
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            rc = main(["--file", empty])
        if rc != 3:
            print(f"FAIL selftest: an APK with no identity documents exited {rc}, expected 3")
            bad += 1

    if bad:
        return 1
    print("SELFTEST OK: a planted binary manifest is read for versionName and versionCode, an agreeing "
          "pair passes, a package whose two documents disagree fails, a versionCode that does not derive "
          "from its versionName fails, and an APK with no identity is could-not-run rather than a pass")
    return 0


if __name__ == "__main__":
    if "--selftest" in sys.argv:
        sys.exit(_selftest())
    sys.exit(main(sys.argv[1:]))
