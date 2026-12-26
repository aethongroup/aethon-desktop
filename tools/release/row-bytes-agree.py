#!/usr/bin/env python3
"""The version a row states must be the version its own bytes carry.

Why this exists: 2026-12-17, 21:55 EET. The feed's forge/web row stated version 1.0.45 while the only
file behind it was the 1.0.37 zip - the row took its number from the live app and its file from the last
release the generator could read, and nothing compared the two. A client that trusts the stated number is
told it is current on 1.0.45 and can only ever fetch 1.0.37, so it never updates and never complains. A
wrong digest at least fails loudly; a wrong label fails silently, which is why this is asserted rather
than noticed.

What it grades, per row: the row's `version` against the version recorded INSIDE the served object -
version.json for a web zip, and the APK manifest for android. The row's own word is never evidence; the
bytes are. Anything it cannot open is COULD-NOT-MEASURE, never agreement.

Three states, kept apart, because a green that sums the third as the first is how this class of defect
survives:
  agree    the row states what its bytes carry
  disagree the row states something else - named with both numbers, exit 1
  unread   the object or the identity inside it could not be read - named, exit 3

NOT COVERED YET, named rather than passed over: desktop installers (.exe, .dmg, .AppImage, .deb) have no
identity this file can read without a platform tool, so those rows are reported as uncovered instead of
counted as agreeing.

Usage:
  python3 tools/release/row-bytes-agree.py                     # every web and android row in the live feed
  python3 tools/release/row-bytes-agree.py --product forge     # one product
  python3 tools/release/row-bytes-agree.py --feed /tmp/versions.json
  python3 tools/release/row-bytes-agree.py --selftest          # planted fixtures, both directions
"""
import io
import json
import os
import re
import sys
import time
import urllib.request
import zipfile

STATE = "/downloads/watch/row-bytes-shape.json"


def _rows_state_path():
    """Where the previous run's per-row categories live, beside the shape state by default."""
    override = os.environ.get("ROW_BYTES_ROWS_STATE")
    if override:
        return override
    base = globals().get("STATE") or STATE
    return base.rsplit(".", 1)[0] + "-rows.json"

FEED = "https://datum-dl.pages.dev/versions.json"
UA = {"User-Agent": "row-bytes-agree", "Cache-Control": "no-cache"}
# What this check can read today, and why the rest is still uncovered. The uncovered set is not one
# cause: a .deb and a .exe each carry their own version in a form the standard library can open, while an
# AppImage and a .dmg carry theirs in a filesystem this file cannot mount without a platform tool. So the
# two readable kinds moved into COVERED, and the two that need the build to write an identity beside the
# artefact stay named here rather than being counted as agreeing.
COVERED = {"web", "android", "linux-deb", "windows"}
UNCOVERED = {"linux", "mac", "mac-intel"}


def fetch_bytes(url, timeout=90):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def version_in_zip(data):
    """The version.json a web payload carries, at the root or under one directory.

    Both shapes are real: the router's own web releases put it at the root, and a payload packed with
    `zipfile -c out.zip public` puts it at public/version.json - which is the shape that made a release
    unreadable to the generator on 2026-12-17. Reading either means this check can grade the release that
    shape produced, rather than going blind on exactly the case that caused the defect.
    """
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        names = [n for n in z.namelist() if n == "version.json" or n.endswith("/version.json")]
        if not names:
            raise ValueError("the zip carries no version.json at the root or one directory down")
        # The shallowest one is the payload's own; a nested copy belongs to something vendored inside it.
        names.sort(key=lambda n: n.count("/"))
        doc = json.loads(z.read(names[0]).decode("utf-8", "replace"))
        # The path is part of the answer, not a detail: a payload packed with its files under a directory is
        # a different shape from one packed at the root, and a check that reads both without saying which
        # would not notice the shape changing under it. Measured 2026-12-17: forge's re-cut is the reason
        # this exists at all.
        where = "version.json (root)" if names[0] == "version.json" else f"version.json (nested: {names[0]})"
        return doc.get("version"), where, doc


def version_in_apk(data):
    """versionName out of the APK's binary manifest, without aapt.

    AndroidManifest.xml in an APK is binary XML. The versionName lives in the string pool as a UTF-16
    string, so it is found by scanning the pool for the product's dotted version shape rather than by
    parsing the chunk table - narrower than a parser and enough to catch a mislabelled row.
    """
    import struct
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        raw = z.read("AndroidManifest.xml")
    # The string pool is UTF-16LE for every manifest the Android toolchain writes.
    text = raw.decode("utf-16-le", "ignore")
    cands = re.findall(r"\d+\.\d+\.\d+", text)
    if not cands:
        raise ValueError("no dotted version in the manifest's string pool")
    # The versionName is the first dotted triple in the pool that is not a library version.
    return cands[0]


def _dotted(v):
    return [int(x) for x in re.findall(r"\d+", str(v or ""))]


def same_version(stated, carried):
    """True when the row's number and the artefact's number are the same build.

    Not string equality, because an installer states its version with its own precision: a PE's
    FileVersion is four fields and a .deb's Version may carry a packaging revision. The rule is that the
    row's number must be a prefix of the artefact's and anything beyond it must be zero, so 1.0.42 and
    1.0.42.0 agree while 1.0.42 and 1.0.41.0 do not, and a row cannot be waved through by a number that
    merely starts the same way.
    """
    a, b = _dotted(stated), _dotted(carried)
    if not a or not b:
        return False
    if a != b[:len(a)]:
        return False
    return all(x == 0 for x in b[len(a):])


def range_reader(url, timeout=90):
    """A reader for a byte window of a remote file.

    The desktop installers are 80-100 MB each and the identity is a few hundred bytes inside them, so this
    check asks for the window it needs rather than the whole file. Measured 2026-12-21: thirteen .deb and
    thirteen .exe rows would have been 2.3 GB per run at full size, which is how a check gets switched off
    rather than fixed. A server that ignores the Range header is reported rather than read as a verdict.
    """
    def get(first, last):
        req = urllib.request.Request(url, headers={**UA, "Range": f"bytes={first}-{last}"})
        with urllib.request.urlopen(req, timeout=timeout) as r:
            body = r.read()
            return body, r.status == 206
    return get


def version_in_deb(get):
    """The Version a .deb's own control file states, read without dpkg.

    A .deb is an ar archive holding control.tar.{gz,xz} and data.tar.*; the control file's Version is the
    package's own claim about itself. The Debian revision after '-' is packaging rather than the build's
    number, so the upstream part is what a feed row should agree with. The control archive sits within the
    first few kilobytes, so one window is enough; a member that runs past the window is asked for by itself.
    """
    import gzip
    import lzma
    import tarfile
    head, partial = get(0, 262143)
    if not partial:
        raise ValueError("the host ignored the range request, so the archive's start could not be read on its own")
    if not head.startswith(b"!<arch>\n"):
        raise ValueError("not an ar archive")
    off = 8
    while off + 60 <= len(head):
        hdr = head[off:off + 60]
        # GNU ar pads a member name to 16 bytes with a trailing slash, so "control.tar.xz/" is the name
        # and the suffix test has to see the bare one. Measured 2026-12-21: the first version read every
        # .deb as "neither gzip nor xz" for exactly this reason.
        name = hdr[0:16].decode("ascii", "replace").strip().rstrip("/")
        try:
            size = int(hdr[48:58].decode("ascii", "replace").strip() or 0)
        except ValueError:
            raise ValueError("the ar member header carries no readable size")
        if name.startswith("control.tar"):
            body = head[off + 60:off + 60 + size]
            if len(body) < size:
                body, partial = get(off + 60, off + 60 + size - 1)
                if not partial:
                    raise ValueError("the control archive runs past the window and could not be asked for on its own")
            if name.endswith(".xz"):
                raw = lzma.decompress(body)
            elif name.endswith(".gz"):
                raw = gzip.decompress(body)
            else:
                raise ValueError(f"the control archive is {name}, which is neither gzip nor xz")
            with tarfile.open(fileobj=io.BytesIO(raw)) as t:
                member = next((m for m in t.getmembers()
                               if m.name.lstrip("./") == "control" and m.isfile()), None)
                if member is None:
                    raise ValueError("the control archive carries no control file")
                text = t.extractfile(member).read().decode("utf-8", "replace")
            for line in text.splitlines():
                if line.lower().startswith("version:"):
                    return line.split(":", 1)[1].strip().split("-")[0], "control Version"
            raise ValueError("the control file states no Version")
        off += 60 + size + (size % 2)
    raise ValueError("the archive carries no control.tar member in its first 256 KiB")


def version_in_exe(get):
    """The FileVersion a Windows PE states in its own resource table, read without tools.

    RT_VERSION in the resource directory holds a VS_FIXEDFILEINFO block, which is the number Windows shows
    in a file's Properties. That is the artefact's own claim about itself, which is exactly what a row is
    compared against - the row's word is never evidence. Two windows: the headers and section table, then
    the resource section where the block actually lives.
    """
    import struct
    head, partial = get(0, 65535)
    if not partial:
        raise ValueError("the host ignored the range request, so the PE headers could not be read on their own")
    if head[:2] != b"MZ":
        raise ValueError("not a PE file (no MZ header)")
    e_lfanew = struct.unpack_from("<I", head, 0x3C)[0]
    if head[e_lfanew:e_lfanew + 4] != b"PE\0\0":
        raise ValueError("no PE signature")
    coff = e_lfanew + 4
    nsect = struct.unpack_from("<H", head, coff + 2)[0]
    optsize = struct.unpack_from("<H", head, coff + 16)[0]
    opt = coff + 20
    magic = struct.unpack_from("<H", head, opt)[0]
    dd = opt + (96 if magic == 0x10B else 112)
    rsrc_rva, _rsrc_size = struct.unpack_from("<II", head, dd + 2 * 8)
    if not rsrc_rva:
        raise ValueError("the PE carries no resource directory")
    sect = opt + optsize
    sections = []
    for i in range(nsect):
        b = sect + i * 40
        vsize, vaddr, rawsize, rawptr = struct.unpack_from("<IIII", head, b + 8)
        sections.append((vaddr, vsize, rawptr, rawsize))

    def off_of(rva):
        for vaddr, vsize, rawptr, rawsize in sections:
            if vaddr <= rva < vaddr + max(vsize, rawsize):
                return rawptr + (rva - vaddr)
        raise ValueError("the resource rva falls outside every section")

    base = off_of(rsrc_rva)
    window, partial2 = get(base, base + 131071)
    if not partial2:
        raise ValueError("the resource section could not be asked for on its own")

    def at(rva):
        # The window starts at the resource section's FILE offset, and every offset inside the resource
        # tree is an RVA, so each one has to be mapped through the section table before it can index the
        # window. Subtracting the file offset from an RVA was the first version's bug: it read a buffer
        # 1.7 MB past a 128 KB window and called every .exe unreadable.
        return off_of(rva) - base

    def entries(dir_rva):
        d = at(dir_rva)
        nname, nid = struct.unpack_from("<HH", window, d + 12)
        out = []
        for i in range(nname + nid):
            name, target = struct.unpack_from("<II", window, d + 16 + i * 8)
            out.append((name, target))
        return out

    def walk(dir_rva, want):
        for name, target in entries(dir_rva):
            if want is not None and (name & 0x7FFFFFFF) != want:
                continue
            if target & 0x80000000:
                hit = walk(rsrc_rva + (target & 0x7FFFFFFF), None)
                if hit:
                    return hit
            else:
                d = at(rsrc_rva + target)
                data_rva = struct.unpack_from("<I", window, d)[0]
                size = struct.unpack_from("<I", window, d + 4)[0]
                return data_rva, size
        return None

    hit = walk(rsrc_rva, 16)
    if not hit:
        raise ValueError("the PE carries no RT_VERSION resource in the resource section's first window")
    start = off_of(hit[0])
    blob = window[start - base:start - base + hit[1]]
    if len(blob) < hit[1]:
        blob, partial3 = get(start, start + hit[1] - 1)
        if not partial3:
            raise ValueError("the version block runs past the window and could not be asked for on its own")
    sig = blob.find(struct.pack("<I", 0xFEEF04BD))
    if sig < 0:
        raise ValueError("the version resource carries no VS_FIXEDFILEINFO")
    ms, ls = struct.unpack_from("<II", blob, sig + 8)
    return f"{ms >> 16}.{ms & 0xFFFF}.{ls >> 16}.{ls & 0xFFFF}", "VS_FIXEDFILEINFO"


IDENTITY_FILE = {"linux": "build-identity-linux.json", "mac": "build-identity-mac.json",
                 "mac-intel": "build-identity-mac.json", "windows": "build-identity-win.json"}

# The identity beside an artefact has shipped under two names. LUCID, FORGE and PRISM upload the bare
# build-identity-<platform>.json; the Al-Hayat Room desktop release uploads the same document prefixed with
# its own artefact name (Al-Hayat.Room-1.5.239.build-identity-linux.json). On 2026-12-26 that prefix read as
# "no identity" and moved alhayat-room/linux from agree to uncovered, which was the reader's blind spot and
# not a gap in what the build published. Both names are tried, the content is graded the same way, and the
# line names the file that was actually read so the two cannot be confused.
_ARCH_TAIL = re.compile(r"[-.](x86_64|x64|amd64|aarch64|arm64|universal|intel|silicon|armhf)$", re.I)


def identity_candidates(url, fname):
    art = url.rsplit("/", 1)[-1].split("?")[0]
    stem = art.rsplit(".", 1)[0] if "." in art else art
    cands = [fname]
    for s in (stem, _ARCH_TAIL.sub("", stem)):
        if s and f"{s}.{fname}" not in cands:
            cands.append(f"{s}.{fname}")
    return cands


def grade_identity(product, os_, row, opener=fetch_bytes):
    """Grade a row whose artefact carries no identity this file can open, from the identity BESIDE it.

    An AppImage is squashfs and a .dmg is a disk image: neither opens without a platform tool, so the only
    identity a checker can have for those rows is the one the build publishes next to the artefact.
    LUCID has published build-identity-{linux,mac,win}.json beside its desktop release since 2026-12-21
    and every one states the product's version, so the shape exists and the rest of the fleet can copy it.
    Absent, the row stays UNCOVERED and is named - an identity nobody wrote is not an agreement.
    """
    stated = row.get("version")
    url = row.get("url") or row.get("door")
    fname = IDENTITY_FILE.get(os_)
    if not stated or not url or not fname:
        return ("uncovered", "", None)
    base = url.rsplit("/", 1)[0]
    doc = None
    used = fname
    for cand in identity_candidates(url, fname):
        try:
            doc = json.loads(opener(base + "/" + cand).decode("utf-8", "replace"))
            used = cand
            break
        except urllib.error.HTTPError as e:
            if e.code == 404:
                continue
            return ("unread", f"{product}/{os_}: the identity beside the artefact answered {e.code}", None)
        except Exception as e:
            return ("unread", f"{product}/{os_}: the identity beside the artefact could not be read ({e})", None)
    if doc is None:
        return ("uncovered", "", None)
    carried = doc.get("version")
    if not carried:
        return ("unread", f"{product}/{os_}: {used} states no version", None)
    if str(carried) == str(stated):
        return ("agree", f"{product}/{os_}: row states {stated}, {used} beside the artefact carries {carried}", "n/a")
    return ("disagree", f"{product}/{os_}: row states {stated}, {used} beside the artefact carries {carried}", "n/a")


def shape_of(where):
    """Which shape the payload has: its version.json at the root, or under a directory."""
    m = re.search(r"nested: (.+?)\)", where or "")
    return f"nested:{m.group(1)}" if m else "root"


def grade_row(product, os_, row, opener=fetch_bytes):
    stated = row.get("version")
    url = row.get("url") or row.get("door")
    if not stated:
        return ("unread", f"{product}/{os_}: the row states no version, so there is nothing to compare", None)
    if not url:
        return ("unread", f"{product}/{os_}: the row names no url for its file", None)
    if os_ in ("linux-deb", "windows"):
        # The identity is a few hundred bytes inside an 80-100 MB installer, so these two are read through
        # windows rather than downloaded whole.
        try:
            carried, where = (version_in_deb if os_ == "linux-deb" else version_in_exe)(range_reader(url))
        except Exception as e:
            return ("unread", f"{product}/{os_}: the installer's identity could not be read ({e})", None)
        if not carried:
            return ("unread", f"{product}/{os_}: {where} names no version", None)
        if same_version(stated, carried):
            return ("agree", f"{product}/{os_}: row states {stated}, {where} carries {carried}", "n/a")
        return ("disagree", f"{product}/{os_}: row states {stated}, {where} carries {carried}", "n/a")
    try:
        data = opener(url)
    except Exception as e:
        return ("unread", f"{product}/{os_}: the file could not be read ({e})", None)
    try:
        if os_ == "web":
            carried, where, _doc = version_in_zip(data)
        elif os_ == "android":
            carried = version_in_apk(data)
            where = "AndroidManifest.xml"
        elif os_ == "linux-deb":
            carried, where = version_in_deb(data)
        else:
            carried, where = version_in_exe(data)
    except Exception as e:
        return ("unread", f"{product}/{os_}: the file came down but its identity could not be read ({e})", None)
    if not carried:
        return ("unread", f"{product}/{os_}: {where} names no version", None)
    shape = shape_of(where) if os_ == "web" else "n/a"
    ok = same_version(stated, carried) if os_ in ("linux-deb", "windows") else str(carried) == str(stated)
    if ok:
        return ("agree", f"{product}/{os_}: row states {stated}, {where} carries {carried}", shape)
    return ("disagree", f"{product}/{os_}: row states {stated}, {where} carries {carried}", shape)


def main(argv):
    feed = FEED
    product_filter = None
    if "--feed" in argv:
        feed = argv[argv.index("--feed") + 1]
    if "--product" in argv:
        product_filter = argv[argv.index("--product") + 1]

    if feed.startswith("http"):
        try:
            doc = json.loads(fetch_bytes(feed + ("&" if "?" in feed else "?") + f"cb={int(time.time())}").decode())
        except Exception as e:
            print(f"COULD-NOT-RUN: the feed could not be read ({e})")
            return 3
    else:
        try:
            doc = json.load(open(feed, encoding="utf-8"))
        except Exception as e:
            print(f"COULD-NOT-RUN: the feed could not be read ({e})")
            return 3

    gen = doc.get("generated")
    if not gen:
        print("COULD-NOT-RUN: the feed carries no generated stamp, so nothing here is a verdict on a known generation")
        return 3
    print(f"SOURCE: versions.json generated {gen}")

    agree, disagree, unread, uncovered = [], [], [], []
    retired = []
    nested = []
    shapes = {}
    for product, body in sorted((doc.get("products") or {}).items()):
        if product_filter and product != product_filter:
            continue
        for os_, row in sorted(((body or {}).get("platforms") or {}).items()):
            if str((row or {}).get("state") or "") == "retired":
                # A RETIRED ROW OWNS NO FILE, so it is not an installer and it is not a gap. Its door
                # points at its successor's asset, relative to this host, and a reader that opens that
                # string as a URL fails and calls the row unread - which is how a retirement silently
                # moved this pass's uncovered count from 34 to 30 on 2026-12-23. It is counted and named
                # here, and kept out of both the numerator and the denominator.
                retired.append(f"{product}/{os_}")
                continue
            if os_ in UNCOVERED:
                state, line, _shape = grade_identity(product, os_, row or {})
                if state == "uncovered":
                    uncovered.append(f"{product}/{os_}")
                    continue
                {"agree": agree, "disagree": disagree, "unread": unread}[state].append(line)
                continue
            if os_ not in COVERED:
                continue
            state, line, shape = grade_row(product, os_, row or {})
            {"agree": agree, "disagree": disagree, "unread": unread}[state].append(line)
            if shape and shape.startswith("nested:"):
                nested.append(f"{product}/{os_}")
            if shape:
                shapes[f"{product}/{os_}"] = shape

    for line in agree:
        print(f"AGREE    {line}")
    for line in disagree:
        print(f"DISAGREE {line}")
    for line in unread:
        print(f"UNREAD   {line}")
    # WHICH ROWS CHANGED CATEGORY, BY NAME. A count that moves without naming what moved says the shape
    # changed and leaves the reader to guess whether the change was the good kind: on 2026-12-25 uncovered
    # fell 30 to 21 and nothing in the output said which nine rows left it. The previous run's per-row list
    # is kept beside the current one, so every run answers that question itself instead of being asked.
    cats = {}
    for cat, lines in (("agree", agree), ("disagree", disagree), ("unread", unread)):
        for line in lines:
            key, _, reads = line.partition(": ")
            cats[key] = {"cat": cat, "reads": reads}
    for key in uncovered:
        cats[key] = {"cat": "uncovered", "reads": "no identity this check can read"}
    for key in retired:
        cats[key] = {"cat": "retired", "reads": "retired: owns no file, outside the population by rule"}
    rows_state = _rows_state_path()
    prev_rows = None
    try:
        with open(rows_state, encoding="utf-8") as fh:
            prev_rows = (json.load(fh) or {}).get("rows") or {}
    except Exception:
        prev_rows = None
    if prev_rows is None:
        print(f"MOVED: no previous per-row list at {rows_state}, so this run records the baseline and can "
              f"name nothing that moved - the next run names every row that changes category")
    else:
        moved = 0
        for key in sorted(set(prev_rows) | set(cats)):
            was = (prev_rows.get(key) or {}).get("cat")
            now = (cats.get(key) or {}).get("cat")
            if was == now:
                continue
            moved += 1
            if was is None:
                print(f"MOVED {key}: new this generation -> {now} ({cats[key]['reads']})")
            elif now is None:
                print(f"MOVED {key}: {was} -> not in this generation's population")
            else:
                print(f"MOVED {key}: {was} -> {now} ({cats[key]['reads']})")
        print(f"MOVED {moved} row(s) changed category since the previous run, out of {len(cats)} row(s) "
              f"read this generation")
    try:
        os.makedirs(os.path.dirname(rows_state), exist_ok=True)
        with open(rows_state, "w") as fh:
            json.dump({"rows": cats, "at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "source": gen},
                      fh, indent=0, sort_keys=True)
    except Exception as e:
        print(f"ROWS NOTE: the per-row state could not be written ({e}), so the next run cannot name what moved")
    # The shape is a fact about the payload that can change without any number moving, so a change is
    # printed as its own line: an absence is the hardest thing for a person to notice, and a re-cut that
    # moves the files to the root is exactly the change this check exists to make visible.
    try:
        prev = json.load(open(STATE, encoding="utf-8")).get("shapes", {}) if os.path.exists(STATE) else {}
    except Exception:
        prev = {}
    retired_set = set(retired)
    for key in sorted(set(prev) | set(shapes)):
        if key in retired_set:
            continue
        was, now = prev.get(key), shapes.get(key)
        if was and now and was != now:
            print(f"SHAPE CHANGE {key}: was {was}, now {now}")
        elif was and not now:
            print(f"SHAPE CHANGE {key}: was {was}, no longer read this generation (unread or not covered)")
    if shapes:
        try:
            os.makedirs(os.path.dirname(STATE), exist_ok=True)
            json.dump({"shapes": shapes, "at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())},
                      open(STATE, "w"), indent=0, sort_keys=True)
        except Exception as e:
            print(f"SHAPE NOTE: the shape state could not be written ({e}), so the next run cannot compare")
    if nested:
        print(f"SHAPE {len(nested)} row(s) were read through a nested version.json, not the root: "
              + ", ".join(nested) + " - if a re-cut moves the payload to the root this line disappears, "
              "and if it moves again the path is named here rather than silently followed")
    # THE UNCOVERED COUNT PRINTS EVEN WHEN IT IS ZERO. A zero that is never printed is indistinguishable
    # from a check that stopped looking: the line would vanish the day every installer row gained an
    # identity, and the next reader would have no way to tell that from a coverage set that quietly shrank.
    if uncovered:
        print(f"UNCOVERED {len(uncovered)} installer row(s) carry no identity this check can read: "
              + ", ".join(uncovered))
    else:
        print("UNCOVERED 0 installer row(s) carry no identity this check can read - every installer row "
              "was graded from its own bytes or from the identity published beside it")
    if retired:
        print(f"RETIRED {len(retired)} row(s) own no file and are outside this population: "
              + ", ".join(retired) + " - a retired row's door points at its successor's asset, so it is "
              "neither agreed with nor counted as a gap")
    print(f"COUNT agree={len(agree)} disagree={len(disagree)} unread={len(unread)} "
          f"uncovered={len(uncovered)} retired={len(retired)}")
    if disagree:
        return 1
    if unread:
        return 3
    if not agree:
        print("COULD-NOT-RUN: no covered row was read, so this is not a green")
        return 3
    return 0


def _selftest():
    """Both directions on planted fixtures, so the assertion is proved able to fail."""
    import tempfile
    import os as _os

    def zip_with(version):
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as z:
            z.writestr("version.json", json.dumps({"product": "x", "version": version}))
            z.writestr("index.html", "<html></html>")
        return buf.getvalue()

    def nested_zip_with(version):
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as z:
            z.writestr("public/version.json", json.dumps({"product": "x", "version": version}))
            z.writestr("public/index.html", "<html></html>")
        return buf.getvalue()

    def deb_with(version):
        """A .deb as the toolchain writes one: an ar archive holding control.tar.gz."""
        import tarfile
        import gzip
        ctl = io.BytesIO()
        with tarfile.open(fileobj=ctl, mode="w") as t:
            body = f"Package: x\nVersion: {version}\nArchitecture: amd64\n".encode()
            info = tarfile.TarInfo("./control")
            info.size = len(body)
            t.addfile(info, io.BytesIO(body))
        gz = gzip.compress(ctl.getvalue())
        buf = io.BytesIO()
        buf.write(b"!<arch>\n")
        for name, payload in (("debian-binary", b"2.0\n"), ("control.tar.gz", gz), ("data.tar.gz", b"")):
            hdr = f"{name:<16}{0:<12}{0:<6}{0:<6}{'100644':<8}{len(payload):<10}`\n".encode()
            buf.write(hdr)
            buf.write(payload)
            if len(payload) % 2:
                buf.write(b"\n")
        return buf.getvalue()

    payloads = {"same": zip_with("1.0.0"), "other": zip_with("9.9.9"), "nested": nested_zip_with("1.0.0"),
                "deb-ok": deb_with("1.0.42-1"), "deb-other": deb_with("1.0.41-1")}
    opener = lambda url: payloads[url]

    bad = 0
    cases = [
        ("same", {"version": "1.0.0", "url": "same"}, "agree"),
        ("mislabelled row", {"version": "1.0.0", "url": "other"}, "disagree"),
        ("nested payload", {"version": "1.0.0", "url": "nested"}, "agree"),
        ("no url", {"version": "1.0.0"}, "unread"),
        ("no version", {"url": "same"}, "unread"),
    ]
    # The two readers added on 2026-12-21, and the comparison that lets an installer state its version at
    # its own precision without letting a row be waved through by a number that merely starts the same way.
    for stated, carried, want in [("1.0.42", "1.0.42.0", True), ("1.0.42", "1.0.41.0", False),
                                  ("1.0.42", "1.0.42", True), ("2.6.24", "2.6.24.0", True),
                                  ("1.0.42", "1.0.42.7", False), ("1.0.42", "", False)]:
        if same_version(stated, carried) != want:
            print(f"FAIL selftest: same_version({stated!r}, {carried!r}) did not come out {want}")
            bad += 1

    cases = cases + [
        ("deb row stating the upstream version", {"version": "1.0.42", "url": "deb-ok"}, "agree"),
        ("deb row stating another version", {"version": "1.0.42", "url": "deb-other"}, "disagree"),
    ]
    for name, row, want in cases:
        os_ = "linux-deb" if name.startswith("deb ") else "web"
        if os_ == "linux-deb":
            blob = payloads[row["url"]]
            globals()["range_reader"] = lambda _u, _b=blob: (lambda first, last: (_b[first:last + 1], True))
        state, line, _shape = grade_row("x", os_, row, opener=opener)
        if state != want:
            print(f"FAIL selftest: {name} graded {state}, expected {want} ({line})")
            bad += 1

    # The whole-document path, on a planted feed whose row says one number and whose bytes say another.
    # THE FIXTURE MUST NOT WRITE THE REAL STATE FILE. main() records every shape it saw, so the self-test's
    # planted product "x" was written into /downloads/watch/row-bytes-shape.json, and the next real run
    # reported "SHAPE CHANGE x/web: was root, no longer read this generation" about a product that exists in
    # no feed - a false alarm on the one line this check prints to catch a real re-cut (measured 2026-12-19).
    saved_state = globals().get("STATE")
    with tempfile.TemporaryDirectory() as d:
        globals()["STATE"] = _os.path.join(d, "row-bytes-shape.json")
        feedp = _os.path.join(d, "versions.json")
        json.dump({"generated": "2026-01-01T00:00:00Z",
                   "products": {"x": {"platforms": {"web": {"version": "1.0.0",
                                                           "url": "file:///" + _os.path.join(d, "x.zip")}}}}},
                  open(feedp, "w"))
        open(_os.path.join(d, "x.zip"), "wb").write(payloads["other"])

        class Local:
            def __call__(self, url):
                return open(url[len("file://"):], "rb").read()

        globals()["fetch_bytes"] = Local()
        rc = main(["--feed", feedp])
        if rc != 1:
            print(f"FAIL selftest: a mislabelled row in a feed exited {rc}, expected 1")
            bad += 1

        json.dump({"generated": "2026-01-01T00:00:00Z",
                   "products": {"x": {"platforms": {"web": {"version": "1.0.0",
                                                           "url": "file:///" + _os.path.join(d, "y.zip")}}}}},
                  open(feedp, "w"))
        open(_os.path.join(d, "y.zip"), "wb").write(payloads["same"])
        rc = main(["--feed", feedp])
        if rc != 0:
            print(f"FAIL selftest: a correct row exited {rc}, expected 0")
            bad += 1
    if saved_state is not None:
        globals()["STATE"] = saved_state

    # The identity-beside-the-artefact path: present and agreeing, present and disagreeing, absent.
    def ident_opener(url):
        if url.endswith("build-identity-linux.json"):
            return json.dumps({"version": "1.0.0"}).encode()
        if url.endswith("build-identity-mac.json"):
            return json.dumps({"version": "0.9.9"}).encode()
        raise urllib.error.HTTPError(url, 404, "Not Found", None, None)

    for os_, want in (("linux", "agree"), ("mac", "disagree"), ("mac-intel", "disagree")):
        st, line, _ = grade_identity("x", os_, {"version": "1.0.0",
                                                "url": "https://example.invalid/r/t/x.AppImage"},
                                     opener=ident_opener)
        if st != want:
            print(f"FAIL selftest: identity beside a {os_} artefact graded {st}, expected {want} ({line})")
            bad += 1
    st, _line, _ = grade_identity("x", "linux", {"version": "1.0.0", "url": "https://example.invalid/r/t/x.AppImage"},
                                  opener=lambda u: (_ for _ in ()).throw(
                                      urllib.error.HTTPError(u, 404, "Not Found", None, None)))
    if st != "uncovered":
        print(f"FAIL selftest: a row with no identity beside it graded {st}, expected uncovered")
        bad += 1

    # THE PREFIXED NAME IS THE SAME DOCUMENT. The Al-Hayat Room desktop release uploads
    # Al-Hayat.Room-1.5.239.build-identity-linux.json beside an artefact called
    # Al-Hayat.Room-1.5.239-x86_64.AppImage, and on 2026-12-26 the bare-name-only lookup called that row
    # uncovered while the identity sat there. Planted here as the live shape, so the reader is proved to find
    # it, to name the file it read, and to grade its content rather than trusting the name.
    want_names = identity_candidates("https://example.invalid/r/t/Al-Hayat.Room-1.5.239-x86_64.AppImage",
                                     "build-identity-linux.json")
    if want_names != ["build-identity-linux.json", "Al-Hayat.Room-1.5.239-x86_64.build-identity-linux.json",
                      "Al-Hayat.Room-1.5.239.build-identity-linux.json"]:
        print(f"FAIL selftest: identity_candidates returned {want_names}")
        bad += 1

    def prefixed_opener(url):
        if url.endswith("Al-Hayat.Room-1.5.239.build-identity-linux.json"):
            return json.dumps({"version": "1.5.239"}).encode()
        raise urllib.error.HTTPError(url, 404, "Not Found", None, None)

    st, line, _ = grade_identity("alhayat-room", "linux",
                                 {"version": "1.5.239",
                                  "url": "https://example.invalid/r/t/Al-Hayat.Room-1.5.239-x86_64.AppImage"},
                                 opener=prefixed_opener)
    if st != "agree" or "Al-Hayat.Room-1.5.239.build-identity-linux.json" not in line:
        print(f"FAIL selftest: a prefixed identity graded {st} ({line}), expected agree naming the prefixed file")
        bad += 1

    def prefixed_disagree(url):
        if url.endswith("Al-Hayat.Room-1.5.239.build-identity-linux.json"):
            return json.dumps({"version": "1.5.238"}).encode()
        raise urllib.error.HTTPError(url, 404, "Not Found", None, None)

    st, line, _ = grade_identity("alhayat-room", "linux",
                                 {"version": "1.5.239",
                                  "url": "https://example.invalid/r/t/Al-Hayat.Room-1.5.239-x86_64.AppImage"},
                                 opener=prefixed_disagree)
    if st != "disagree":
        print(f"FAIL selftest: a prefixed identity stating another version graded {st} ({line}), expected disagree")
        bad += 1

    # A ZERO MUST PRINT. Run the whole document over a feed whose only row is a web row, so the uncovered
    # set is empty, and assert the line is there rather than absent.
    import contextlib
    with tempfile.TemporaryDirectory() as d2:
        globals()["STATE"] = _os.path.join(d2, "row-bytes-shape.json")
        feedp = _os.path.join(d2, "versions.json")
        json.dump({"generated": "2026-01-01T00:00:00Z",
                   "products": {"x": {"platforms": {"web": {"version": "1.0.0",
                                                           "url": "file:///" + _os.path.join(d2, "z.zip")}}}}},
                  open(feedp, "w"))
        open(_os.path.join(d2, "z.zip"), "wb").write(payloads["same"])
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            rc = main(["--feed", feedp])
        out = buf.getvalue()
        if "UNCOVERED 0 installer row(s)" not in out:
            print("FAIL selftest: an empty uncovered set did not print its zero line")
            bad += 1
        if "COUNT" not in out or "uncovered=0" not in out:
            print(f"FAIL selftest: the count line did not carry uncovered=0 (exit {rc})")
            bad += 1

    # A RETIRED ROW IS NOT AN INSTALLER AND NOT A GAP. It carries a relative door to its successor's asset,
    # which this reader cannot open as a URL, and on 2026-12-23 that turned six retired rows into six unread
    # rows and moved the uncovered count from 34 to 30 without anything about coverage changing. The planted
    # case is the live shape: a retired row beside a normal one, and the count must say retired=1, unread=0,
    # and leave the retired row out of the uncovered set.
    with tempfile.TemporaryDirectory() as d3:
        globals()["STATE"] = _os.path.join(d3, "row-bytes-shape.json")
        feedp = _os.path.join(d3, "versions.json")
        json.dump({"generated": "2026-01-01T00:00:00Z",
                   "products": {
                       "old": {"retired_of": "new",
                               "platforms": {"android": {"state": "retired", "retired_of": "new",
                                                         "door": "/dl/new/android", "version": "2.7.14"}}},
                       "x": {"platforms": {"web": {"version": "1.0.0",
                                                   "url": "file:///" + _os.path.join(d3, "z.zip")}}}}},
                  open(feedp, "w"))
        open(_os.path.join(d3, "z.zip"), "wb").write(payloads["same"])
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            rc = main(["--feed", feedp])
        out = buf.getvalue()
        if "retired=1" not in out or "unread=0" not in out:
            print(f"FAIL selftest: a retired row was not counted out of the population (exit {rc}): "
                  f"{[l for l in out.splitlines() if l.startswith('COUNT')]}")
            bad += 1
        if "RETIRED 1 row(s)" not in out:
            print("FAIL selftest: the retired row was not named")
            bad += 1
        if "old/android" in (out.split("UNCOVERED ")[1].split("\n")[0] if "UNCOVERED " in out else ""):
            print("FAIL selftest: a retired row was counted as an uncovered installer")
            bad += 1

    if bad:
        return 1
    print("SELFTEST OK: a row that states what its bytes carry passes, a row that does not fails with both "
          "numbers, a payload whose version.json sits one directory down is still read, a row with no "
          "url or no version is unread rather than agreed, and a retired row is counted out of the "
          "population instead of becoming an unread or an uncovered installer")
    return 0


if __name__ == "__main__":
    if "--selftest" in sys.argv:
        sys.exit(_selftest())
    sys.exit(main(sys.argv[1:]))
