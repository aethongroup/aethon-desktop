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
import os
import re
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
        if "AndroidManifest.xml" not in names:
            raise ValueError("the APK carries no AndroidManifest.xml")
        version_name, version_code = manifest_identity(z.read("AndroidManifest.xml"))
        if not candidates:
            # No identity document is a finding about the package, not a reason to stop reading it: the
            # manifest still states the version and the code, and the versionCode series rule has to be
            # applied to those or five products would go unchecked for the one thing that breaks installs.
            return None, version_name, version_code
        candidates.sort(key=lambda n: (n.count("/"), len(n)))
        where = candidates[0]
        ident = json.loads(z.read(where).decode("utf-8", "replace"))
        ident["_identity_path"] = where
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


SERIES_RECORD = os.environ.get("APK_SERIES_RECORD",
                               os.path.join(os.path.dirname(os.path.abspath(__file__)), "apk-code-series.json"))


def load_series_record(path=None):
    try:
        return json.load(open(path or SERIES_RECORD, encoding="utf-8"))
    except Exception:
        return {"series": {}}


def next_patch(version):
    parts = str(version).split(".")
    if len(parts) == 3 and all(p.isdigit() for p in parts):
        return f"{parts[0]}.{parts[1]}.{int(parts[2]) + 1}"
    return None


def code_series_verdict(product, version, code, record=None):
    """Can this product take its next release without a versionCode that Android refuses?

    Android refuses an update whose versionCode is not higher than the installed one, so the only thing
    that matters about the code is the direction it moves in. The fleet scheme (tools/apk-version.sh:
    major*10000 + minor*100 + patch) is how the next release's code is derived, so a product already
    shipped ABOVE the scheme would take a LOWER code on its next release and install for nobody.

    Measured 2026-12-21: LUCID carries 20103 where 1.10.103 derives 11103, and FERRY carries 1018 where
    0.1.18 derives 118. Both are one release away from that. A product BELOW the scheme is safe - its
    next release moves up - so REDLINE at 69 under 0.8.57 needs nothing.

    A divergent series is allowed when it is RECORDED with its reason in apk-code-series.json, and then
    the next release must continue it. That is the difference between a decision and an accident.
    """
    record = record if record is not None else load_series_record()
    scheme = derived_code(version)
    if scheme is None:
        return 0, [f"SERIES: {version} is not a three-part version, so no scheme code to compare"]
    entry = (record.get("series") or {}).get(product) or {}
    recorded = entry.get("code")
    nxt, next_scheme = next_patch(version), derived_code(next_patch(version) or "")
    if code == scheme:
        return 0, [f"SERIES: versionCode {code} is what {version} derives"]
    if code > scheme:
        if recorded is None:
            return 1, [f"SERIES: DIVERGENT AND UNRECORDED - versionCode {code} is above the {scheme} the scheme "
                       f"gives {version}, and {product} is not in tools/release/apk-code-series.json. The next "
                       f"release under the scheme is {nxt} at {next_scheme}, which Android refuses as a downgrade "
                       f"against {code}: {product} is one release away from installing for nobody. Record the "
                       f"series with its reason, or correct the code before that release."]
        if int(code) < int(recorded):
            return 1, [f"SERIES: WENT BACKWARDS - the record has {product} at {recorded} and this package "
                       f"carries {code}. A versionCode may only ever increase."]
        return 0, [f"SERIES: DIVERGENT AND RECORDED - versionCode {code} is above the {scheme} the scheme gives "
                   f"{version}; recorded at {recorded} ({entry.get('version')}) with its reason. The next release "
                   f"must continue this series at {int(code) + 1} or higher, never the scheme value {next_scheme}."]
    # below the scheme
    if recorded is not None:
        return 1, [f"SERIES: the record has {product} on a divergent series at {recorded} and this package "
                   f"carries {code}, which is below both the record and the scheme's {scheme}. A versionCode "
                   f"may only ever increase; the record and the package disagree."]
    return 0, [f"SERIES: versionCode {code} is below the {scheme} the scheme gives {version}; the next release "
               f"moves up to the scheme ({nxt} at {next_scheme}) and nothing is refused."]


def main(argv):
    data = None
    ident_name = "unknown"
    if "--url" in argv:
        url = argv[argv.index("--url") + 1]
        m = re.search(r"/dl/([^/]+)/android", url)
        ident_name = m.group(1) if m else "unknown"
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
    stated = identity_version(ident) if ident else None
    if ident:
        print(f"version.json   {ident.get('_identity_path')} product={ident.get('product')} version={stated} "
              f"build={ident.get('build')}"
              + (f" versionCode={identity_version_code(ident)}" if identity_version_code(ident) is not None else ""))
    else:
        print("version.json   ABSENT - the package carries no identity document, so the only statement about "
              "it is its own manifest")
    print(f"manifest       versionName={vname} versionCode={vcode}")
    if not vname or vcode is None:
        print("COULD-NOT-RUN: the manifest states no versionName or versionCode, so the package's own pair "
              "was not measured")
        return 3
    if ident is None:
        # The series rule is applied to the manifest's pair: a versionCode that cannot increase is a worse
        # fault than a missing identity document, and a package with no identity is exactly the one nobody
        # would otherwise check.
        _rc, _lines = code_series_verdict(str(ident_name), str(vname), int(vcode))
        for _l in _lines:
            print(_l)
        print("NO IDENTITY DOCUMENT: the package states its version only in its manifest. That is the gap the "
              "identity todo names; the series rule above is the part this run could still measure.")
        return 1 if _rc else 3
    if str(vname) != str(stated):
        print(f"DISAGREE the package's two documents disagree: version.json says {stated} and the manifest "
              f"says versionName {vname}. That is the package contradicting itself, not a stale row.")
        return 1
    derived = derived_code(stated)
    series_rc, series_lines = code_series_verdict(str(ident.get("product") or "unknown"), str(stated), int(vcode))
    for line in series_lines:
        print(line)
    ident_code = identity_version_code(ident)
    if ident_code is not None and int(ident_code) != int(vcode):
        print(f"DISAGREE version.json states versionCode {ident_code} and the manifest carries {vcode}")
        return 1
    print(f"AGREE version {stated} and versionCode {vcode} are the package's own pair"
          + (f", and {vcode} is what {stated} derives" if derived is not None and int(vcode) == derived else ""))
    return series_rc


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
        # The series rule, four planted cases. A code ABOVE the scheme is one release away from an
        # install nobody gets; a code BELOW it is safe because the next release moves up.
        cases = [
            ("above the scheme, unrecorded", "x", "1.12.33", 20133, {}, 1, "DIVERGENT AND UNRECORDED"),
            ("above the scheme, recorded", "x", "1.12.33", 20133,
             {"series": {"x": {"version": "1.12.33", "code": 20133, "reason": "planted"}}}, 0,
             "DIVERGENT AND RECORDED"),
            ("below the scheme, unrecorded", "x", "1.12.33", 11231, {}, 0, "moves up to the scheme"),
            ("recorded series but the package is below the record", "x", "1.12.33", 20100,
             {"series": {"x": {"version": "1.12.33", "code": 20133, "reason": "planted"}}}, 1, "WENT BACKWARDS"),
        ]
        for name, prod, ver, code, record, want, needle in cases:
            got_rc, lines = code_series_verdict(prod, ver, code, record)
            if got_rc != want or needle not in " ".join(lines):
                print(f"FAIL selftest: {name} -> rc {got_rc} ({' '.join(lines)[:120]}), expected {want} with {needle!r}")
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
    print("SELFTEST OK: a planted binary manifest is read for versionName and versionCode; an agreeing pair "
          "passes; a package whose two documents disagree fails; a versionCode above the scheme fails unless "
          "the divergent series is recorded, and then it passes with the next code it must carry; a code "
          "below the scheme passes because the next release moves up; a package that went backwards under a "
          "recorded series fails; and an APK with no identity is could-not-run rather than a pass")
    return 0


if __name__ == "__main__":
    if "--selftest" in sys.argv:
        sys.exit(_selftest())
    sys.exit(main(sys.argv[1:]))
