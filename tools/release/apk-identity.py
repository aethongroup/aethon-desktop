#!/usr/bin/env python3
"""What an APK says about itself, read out of the artifact and nowhere else.

Why this exists: on 2026-12-21 the EON android cut refused twice because the site dispatched 1.12.33 while
the tree still said 1.12.31, and the only way to answer "what is in the APK" was to read a build log. A log
is what a build said about itself; the artifact is what it is. So this reads two independent things out of
the package and prints them side by side:

  version.json   assets/public/version.json (or assets/version.json), the identity the build writes
  the manifest   AndroidManifest.xml, binary XML, for versionName and versionCode - the pair Android
                 itself enforces and the one a store reads

They must agree when the identity document names the product: then a version that differs from the
manifest is the package contradicting itself, and it exits 1 rather than choosing a winner.

A package that wraps a web app is a different shape, and 2026-12-21 is when that was learned the hard way.
ORION's payload carries its own release line - the shell is 0.6.x and the page inside it is 0.5.x - so
"version.json says 0.5.46 while the manifest says 0.6.6" is the shell and its content, not a contradiction.
The measurable question for that shape is parity: does the payload's build equal the build the site
serves? Pass --site and this answers it, which is the question that would catch an app wrapping a page
nobody can get.

Usage:
  python3 tools/release/apk-identity.py --url https://.../EON-Android-1.12.31.apk
  python3 tools/release/apk-identity.py --file /tmp/eon.apk
  python3 tools/release/apk-identity.py --url https://.../ORION-Android-0.6.6-release.apk --site https://orion-2t5.pages.dev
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
                version_name, version_code, package_name = None, None, None
                for i in range(attr_count):
                    a = off + 16 + attr_start + i * attr_size
                    _ns, aname, _raw = struct.unpack_from("<III", raw, a)
                    dtype, data = struct.unpack_from("<BB", raw, a + 15)[0], struct.unpack_from("<I", raw, a + 16)[0]
                    key = strings[aname] if aname < len(strings) else ""
                    if key == "package":
                        package_name = strings[data] if dtype == 0x03 and data < len(strings) else str(data)
                    if key in ("versionName", "versionCode"):
                        if key == "versionName":
                            version_name = strings[data] if dtype == 0x03 and data < len(strings) else str(data)
                        else:
                            version_code = data
                    elif aname < len(resmap) and resmap[aname] == 0x0101021B:
                        version_code = data
                    elif aname < len(resmap) and resmap[aname] == 0x0101021C:
                        version_name = strings[data] if dtype == 0x03 and data < len(strings) else str(data)
                return version_name, version_code, package_name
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
        version_name, version_code, package_name = manifest_identity(z.read("AndroidManifest.xml"))
        if not candidates:
            # No identity document is a finding about the package, not a reason to stop reading it: the
            # manifest still states the version and the code, and the versionCode series rule has to be
            # applied to those or five products would go unchecked for the one thing that breaks installs.
            return None, version_name, version_code, package_name
        candidates.sort(key=lambda n: (n.count("/"), len(n)))
        where = candidates[0]
        ident = json.loads(z.read(where).decode("utf-8", "replace"))
        ident["_identity_path"] = where
    return ident, version_name, version_code, package_name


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


# THE FLOOR AND THE DERIVATION ARE NOT THIS FILE'S TO INVENT. tools/published-versioncode.txt is the one
# record of what has actually gone out, per applicationId, with a third field naming a package's
# derivation when it is not the default; tools/check-versioncode.py is the one implementation of the two
# formulas and the reader of that file. This file asked its own question with its own formula on
# 2026-12-21 and manufactured a fault for LUCID and FERRY, which have shipped as minor*1000 all along -
# a second record of the same floor is exactly the defect this repository keeps removing.
HERE = os.path.dirname(os.path.abspath(__file__))
FLOORS = os.environ.get("APK_FLOORS", os.path.join(os.path.dirname(HERE), "published-versioncode.txt"))
CHECKER = os.environ.get("APK_VERSIONCODE_CHECKER", os.path.join(os.path.dirname(HERE), "check-versioncode.py"))
_checker_mod = None


def checker():
    """tools/check-versioncode.py, loaded by path so its one formula table is the one used here."""
    global _checker_mod
    if _checker_mod is None:
        import importlib.util
        spec = importlib.util.spec_from_file_location("check_versioncode", CHECKER)
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        _checker_mod = mod
    return _checker_mod


def next_patch(version):
    parts = str(version).split(".")
    if len(parts) == 3 and all(p.isdigit() for p in parts):
        return f"{parts[0]}.{parts[1]}.{int(parts[2]) + 1}"
    return None


def code_floor_verdict(package, version, code):
    """Can this package take its next release without a versionCode Android refuses?

    Android compares versionCodes, not names, and refuses an update that is not above the installed one.
    Two things decide that here, and neither is this file's invention:
      * the derivation the package actually ships under, read from tools/published-versioncode.txt (a
        third field names it when it is not the default; LUCID and PRISM are minor*1000);
      * the floor for that applicationId, read from the same file.
    Then the monotonic rule, which needs no formula to be correct: the NEXT release's derived code must be
    above the code this package carries, or the release installs for nobody who already has the app.
    """
    cv = checker()
    floors, schemes, general = cv.read_floors(FLOORS)
    scheme = cv.scheme_for(schemes, package)
    lines, rc = [], 0
    try:
        want = cv.derive(version, scheme)
    except Exception as e:
        return 3, [f"FLOOR: no versionCode can be derived from {version} ({e})"]
    floor, why, recorded = cv.floor_for(floors, general, package)
    if not recorded:
        rc = 1
        lines.append(f"UNRECORDED: {package} has no line in tools/published-versioncode.txt ({why}), so "
                     f"neither its floor nor the derivation it numbers with is known. That is a gap in the "
                     f"record and it is reported on its own; the two lines below are worked out with the "
                     f"fleet formula because no other is recorded for this package, and neither is a "
                     f"statement about what the package's own numbering does.")
        scheme = "minor100"
    elif code < floor:
        rc = 1
        lines.append(f"FLOOR: versionCode {code} is BELOW the recorded floor {floor} ({why}) - a phone "
                     f"holding that release refuses this APK.")
    elif code > floor:
        lines.append(f"FLOOR: versionCode {code} is above the recorded floor {floor}; the record is behind "
                     f"this package and should be raised with --record in the same commit that ships it.")
    else:
        lines.append(f"FLOOR: versionCode {code} is the recorded floor for {package}.")
    if code != want and code < want and recorded:
        # Below what its own name derives is not a fault by itself: the next release rises past it and
        # nothing is refused - the floor check above is what catches a release that went backwards.
        lines.append(f"NOTE: {version} derives {want} under {cv.formula(scheme)} and the package carries "
                     f"{code}, below it. Nothing is refused while the next release's code rises above "
                     f"{floor}; the floor line is what would catch a release that went backwards.")
    elif code != want:
        if not recorded:
            lines.append(f"DERIVATION (fallback): {version} derives {want} under {cv.formula(scheme)}, and "
                         f"the package carries {code}. Unproven for this package until its derivation is "
                         f"recorded: a product that numbers another way is not a product that diverged.")
        else:
            rc = 1
            lines.append(f"DERIVATION: {version} derives {want} under {cv.formula(scheme)}, and the package "
                         f"carries {code}.")
    nxt = next_patch(version)
    if nxt:
        try:
            next_code = cv.derive(nxt, scheme)
        except Exception:
            next_code = None
        if next_code is not None:
            if next_code <= code:
                if not recorded:
                    lines.append(f"MONOTONIC (fallback): under the fleet formula the next release {nxt} "
                                 f"derives {next_code}, not above the {code} this package carries. Whether "
                                 f"that is true of this package depends on its unrecorded derivation, so it "
                                 f"is not a verdict: record the line and the check can be made.")
                else:
                    rc = 1
                    lines.append(f"MONOTONIC: the next release {nxt} derives {next_code} under "
                                 f"{cv.formula(scheme)}, which is not above the {code} this package carries - "
                                 f"Android refuses it as a downgrade, so that release would install for nobody "
                                 f"who already has this one.")
            else:
                lines.append(f"MONOTONIC: the next release {nxt} derives {next_code}, above {code}.")
    return rc, lines


def site_parity(site, payload_build):
    """Does the page this package wraps exist on the site it belongs to, at the same build?

    The payload's build id is the page's own; the site's meta build is the page it serves. An app whose
    payload build is not the one the site serves wraps a page nobody can get - which is a real defect,
    unlike a payload version that differs from the shell's. Returns (rc, lines).
    """
    if not payload_build:
        return 3, ["PARITY: COULD-NOT-RUN - the package states no payload build id, so there is nothing "
                   "to compare with the site"]
    req = urllib.request.Request(site.rstrip("/") + "/", headers=UA)
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            html = r.read().decode("utf-8", "replace")
    except Exception as e:
        return 3, [f"PARITY: COULD-NOT-RUN - the site could not be read ({e})"]
    m = re.search(r'<meta name="build" content="([^"]*)"', html)
    if not m:
        return 3, [f"PARITY: COULD-NOT-RUN - {site} serves no <meta name=\"build\">, so the site's build "
                   f"was not measured"]
    site_build = m.group(1)
    if payload_build == site_build:
        return 0, [f"PARITY: the payload's build {payload_build} is the build {site} serves"]
    return 1, [f"PARITY: the package wraps build {payload_build} and {site} serves {site_build} - the app "
               f"wraps a page that is not the one anyone gets from the site"]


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
        print("usage: apk-identity.py --url URL | --file PATH | --selftest [--record]")
        return 2
    try:
        ident, vname, vcode, package = identity_from_apk(data)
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
    print(f"manifest       package={package}")
    if "--record" in argv:
        cv = checker()
        floors, schemes, general = cv.read_floors(FLOORS)
        prev = floors.get(str(package))
        scheme, why = cv.detect_scheme(str(vname), int(vcode), schemes.get(str(package)))
        if prev is not None and prev > int(vcode):
            print(f"RECORDED       nothing: {package} already has the floor {prev}, and a floor is never "
                  f"lowered. The package served here carries {vcode}, which is BELOW it.")
        elif cv.record(FLOORS, str(package), int(vcode), scheme):
            print(f"RECORDED       {package} {vcode} {scheme} in {FLOORS} (derivation: {why})")
        else:
            print(f"RECORDED       nothing: {package} is already recorded at {prev} with {scheme}")
    if ident is None:
        # The series rule is applied to the manifest's pair: a versionCode that cannot increase is a worse
        # fault than a missing identity document, and a package with no identity is exactly the one nobody
        # would otherwise check.
        _rc, _lines = code_floor_verdict(str(package or ident_name), str(vname), int(vcode))
        for _l in _lines:
            print(_l)
        print("NO IDENTITY DOCUMENT: the package states its version only in its manifest. That is the gap the "
              "identity todo names; the series rule above is the part this run could still measure.")
        return 1 if _rc else 3
    if str(vname) != str(stated):
        if ident.get("product"):
            print(f"DISAGREE the package's two documents disagree: version.json says {stated} and the "
                  f"manifest says versionName {vname}. The document names the product {ident.get('product')}, "
                  f"so it claims to describe this app and contradicts it.")
            return 1
        print(f"PAYLOAD LINE: the payload document states version {stated} while the shell states {vname}. "
              f"The wrapped payload carries its own release line - that is the shell and its content, not "
              f"the app contradicting itself. What decides whether the app wraps a page anyone can get is "
              f"the payload's build against the site's; pass --site to measure it.")
    derived = derived_code(stated)
    series_rc, series_lines = code_floor_verdict(str(package or "unknown"), str(vname), int(vcode))
    for line in series_lines:
        print(line)
    ident_code = identity_version_code(ident)
    if ident_code is not None and int(ident_code) != int(vcode):
        print(f"DISAGREE version.json states versionCode {ident_code} and the manifest carries {vcode}")
        return 1
    print(f"AGREE the shell {vname} carries versionCode {vcode}"
          + (f", and {vcode} is what {vname} derives" if derived is not None and int(vcode) == derived else "")
          + ("" if str(vname) == str(stated) else f"; its payload states {stated}"))
    if "--site" in argv:
        site_rc, site_lines = site_parity(argv[argv.index("--site") + 1], str(ident.get("build") or ""))
        for line in site_lines:
            print(line)
        if site_rc == 1:
            return 1
        if site_rc == 3 and series_rc == 0:
            return 3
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

    # The floor file is read by every case, so the planted one is installed before the first main() call
    # and removed after the last: a self-test that reads the repository's real floor file passes or fails
    # for reasons outside itself.
    floors_dir = tempfile.mkdtemp()
    floors_path = os.path.join(floors_dir, "floors.txt")
    open(floors_path, "w").write("# planted\n"
                                 "com.test.plain 11233\n"
                                 "com.test.minor1000 20103 minor1000\n"
                                 "com.test.low 30000\n"
                                 "com.test.wrap 606\n")
    saved_floors = globals().get("FLOORS")
    globals()["FLOORS"] = floors_path

    def build_manifest(vname, vcode, package="com.test.plain"):
        strings = ["versionCode", "versionName", "manifest", "android", vname, package, "package"]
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
        for name_idx, dtype, value in ((0, 0x10, vcode), (1, 0x03, 4), (6, 0x03, 5)):
            attrs += struct.pack("<III", 0xFFFFFFFF, name_idx, 0xFFFFFFFF) + struct.pack("<HBBI", 8, 0, dtype, value)
        start = struct.pack("<HHI", 0x0102, 16, 16 + 20 + len(attrs)) + struct.pack(
            "<IIII", 1, 0xFFFFFFFF, 0xFFFFFFFF, 2) + struct.pack("<HHHHHH", 20, 20, 3, 0, 0, 0) + attrs
        body = pool + resmap + start
        return struct.pack("<HHI", 0x0003, 8, 8 + len(body)) + body

    def apk(vname, vcode):
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as z:
            z.writestr("assets/public/version.json",
                       json.dumps({"product": "x", "version": vname, "build": "v0"}))
            z.writestr("AndroidManifest.xml", build_manifest(vname, vcode))
        return buf.getvalue()

    bad = []
    for vname, vcode in (("1.12.33", 11233), ("2.6.24", 20624)):
        got = manifest_identity(build_manifest(vname, vcode))
        if got[:2] != (vname, vcode) or got[2] != "com.test.plain":
            print(f"FAIL selftest: planted {vname}/{vcode} read as {got}")
            bad.append('case failed')
    if derived_code("1.12.33") != 11233 or derived_code("2.6.24") != 20624:
        print("FAIL selftest: the derived versionCode is not what this project's scheme produces")
        bad.append('case failed')

    with tempfile.TemporaryDirectory() as d:
        # agreeing pair -> exit 0
        good = os.path.join(d, "good.apk")
        open(good, "wb").write(apk("1.12.33", 11233))
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            rc = main(["--file", good])
        if rc != 0 or "AGREE" not in buf.getvalue():
            print(f"FAIL selftest: an agreeing pair exited {rc}: {buf.getvalue().strip()[:160]}")
            bad.append('case failed')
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
            bad.append('case failed')
        # The floor and derivation rule, planted against a floor file shaped like the real one.
        # the planted floor file installed at the top of this function is the one these cases read
        cases = [
            ("at its recorded floor", "com.test.plain", "1.12.33", 11233, 0, "is the recorded floor"),
            ("a minor1000 package", "com.test.minor1000", "1.10.103", 20103, 0, "is the recorded floor"),
            ("below its recorded floor", "com.test.low", "1.12.33", 11233, 1, "BELOW the recorded floor"),
            ("no line for the package", "com.test.unrecorded", "1.12.33", 11233, 1, "has no line"),
            ("next release would not rise", "com.test.plain", "1.12.33", 20133, 1, "MONOTONIC"),
        ]
        for name, pkg, ver, code, want, needle in cases:
            got_rc, lines = code_floor_verdict(pkg, ver, code)
            joined = " ".join(lines)
            if got_rc != want or needle not in joined:
                print(f"FAIL selftest: {name} -> rc {got_rc} ({joined[:140]}), expected {want} with {needle!r}")
                bad.append('case failed')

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
            bad.append('case failed')

    # A wrapper whose payload names another version line is the shell and its content, not a contradiction.
    rc, _lines = site_parity("https://example.invalid", "")
    if rc != 3:
        print("FAIL selftest: parity with no payload build id was not could-not-run"); bad.append("x")
    d2 = tempfile.mkdtemp()
    wrap = os.path.join(d2, "wrap.apk")
    wb = io.BytesIO()
    with zipfile.ZipFile(wb, "w") as z:
        # ORION's shape: the payload document carries its own release line and names no product.
        z.writestr("assets/www/version.json", json.dumps({"version": "0.5.46", "build": "81088467b41c"}))
        z.writestr("AndroidManifest.xml", build_manifest("0.6.6", 606, package="com.test.wrap"))
    open(wrap, "wb").write(wb.getvalue())
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        rc = main(["--file", wrap])
    out = buf.getvalue()
    if "PAYLOAD LINE" not in out:
        print("FAIL selftest: a wrapper's payload line was not reported as a payload line"); bad.append("x")
    if "DISAGREE" in out:
        print("FAIL selftest: a wrapper's payload line was reported as a contradiction"); bad.append("x")
    if rc == 1:
        print("FAIL selftest: a wrapper whose payload names its own line exited 1"); bad.append("x")

    if saved_floors is not None:
        globals()["FLOORS"] = saved_floors
    if bad:
        return 1
    print("SELFTEST OK: a planted binary manifest is read for versionName, versionCode and package; an "
          "agreeing pair passes; a package whose two documents disagree fails; a package at its recorded "
          "floor passes and one below it fails; a package with no line in the floor file fails rather than "
          "being waved through on a general number; a package whose next release would not derive above "
          "the code it carries fails; a minor1000 package is measured with its own formula; a wrapper whose "
          "payload names its own line is a payload line and not a contradiction; parity with no payload "
          "build is could-not-run; and an APK with no identity is could-not-run rather than a pass")
    return 0


if __name__ == "__main__":
    if "--selftest" in sys.argv:
        sys.exit(_selftest())
    sys.exit(main(sys.argv[1:]))
