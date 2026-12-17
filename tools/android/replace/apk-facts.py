#!/usr/bin/env python3
"""What an APK carries, read out of the file itself.

Four facts decide what a package replacement can do, and all four are in the artifact rather than in a
source tree, a tag name or a manifest that was edited after the build:

  my-package-replaced-receiver   is there a receiver declared for android.intent.action.MY_PACKAGE_REPLACED?
                                 Without one the system has nowhere to deliver the broadcast, and no build
                                 can come back however its code is written.
  installer-in-dex               can this build install a package at all (PackageInstaller, an APK mime
                                 type)? That is the self-updater. A build without it is out of scope for a
                                 reopen check: it never replaces itself, so nothing is expected to come back.
  POST_NOTIFICATIONS             may it put a notice in the shade (Android 13+ asks at runtime)
  USE_FULL_SCREEN_INTENT         may it ask the system for a full-screen launch from that notice

Read without the Android SDK: the manifest is Android binary XML, so this walks the chunk stream and the
string pool itself. It runs on a runner, on a laptop and inside a gate, with nothing installed but python3.
"""
import sys, json, zipfile

AXML_MAGIC = 0x0003
CHUNK_STRING_POOL = 0x0001
CHUNK_RESOURCE_MAP = 0x0180
CHUNK_START_ELEMENT = 0x0102
CHUNK_END_ELEMENT = 0x0103
UTF8_FLAG = 0x100

ANDROID_NS = "http://schemas.android.com/apk/res/android"


def _read_string_pool(data, off, header_size):
    (string_count, style_count, flags, strings_start, styles_start) = (
        int.from_bytes(data[off + 8:off + 12], "little"),
        int.from_bytes(data[off + 12:off + 16], "little"),
        int.from_bytes(data[off + 16:off + 20], "little"),
        int.from_bytes(data[off + 20:off + 24], "little"),
        int.from_bytes(data[off + 24:off + 28], "little"),
    )
    utf8 = bool(flags & UTF8_FLAG)
    base = off + strings_start
    offsets = [int.from_bytes(data[off + header_size + 4 * i:off + header_size + 4 * i + 4], "little")
               for i in range(string_count)]
    out = []
    for o in offsets:
        p = base + o
        try:
            if utf8:
                # utf16 length (1 or 2 bytes), then utf8 length (1 or 2 bytes), then the bytes
                n = data[p]
                p += 2 if n & 0x80 else 1
                n = data[p]
                if n & 0x80:
                    n = ((n & 0x7F) << 8) | data[p + 1]
                    p += 2
                else:
                    p += 1
                out.append(data[p:p + n].decode("utf-8", "replace"))
            else:
                n = int.from_bytes(data[p:p + 2], "little")
                p += 2
                if n & 0x8000:
                    n = ((n & 0x7FFF) << 16) | int.from_bytes(data[p:p + 2], "little")
                    p += 2
                out.append(data[p:p + 2 * n].decode("utf-16-le", "replace"))
        except Exception:
            out.append("")
    return out


def read_manifest(blob):
    """-> dict with package, versionName, versionCode, targetSdk, minSdk, permissions[], receivers[], actions[]"""
    facts = {"package": "", "versionName": "", "versionCode": "", "targetSdk": "", "minSdk": "",
             "label": "", "permissions": [], "receivers": [], "actions": []}
    if len(blob) < 8 or int.from_bytes(blob[0:2], "little") != AXML_MAGIC:
        raise ValueError("not Android binary XML")
    strings = []
    off = int.from_bytes(blob[2:4], "little")  # header size
    total = len(blob)
    stack = []
    while off + 8 <= total:
        ctype = int.from_bytes(blob[off:off + 2], "little")
        chsize = int.from_bytes(blob[off + 2:off + 4], "little")
        csize = int.from_bytes(blob[off + 4:off + 8], "little")
        if csize <= 0:
            break
        if ctype == CHUNK_STRING_POOL:
            strings = _read_string_pool(blob, off, chsize)
        elif ctype == CHUNK_START_ELEMENT:
            p = off + chsize
            name_idx = int.from_bytes(blob[p + 4:p + 8], "little")
            attr_start = int.from_bytes(blob[p + 8:p + 10], "little")
            attr_size = int.from_bytes(blob[p + 10:p + 12], "little") or 20
            attr_count = int.from_bytes(blob[p + 12:p + 14], "little")
            el = strings[name_idx] if name_idx < len(strings) else ""
            stack.append(el)
            attrs = {}
            a = p + attr_start
            for _ in range(attr_count):
                nidx = int.from_bytes(blob[a + 4:a + 8], "little")
                raw = int.from_bytes(blob[a + 8:a + 12], "little")
                dtype = blob[a + 15] if a + 15 < total else 0
                dval = int.from_bytes(blob[a + 16:a + 20], "little")
                aname = strings[nidx] if nidx < len(strings) else ""
                if raw != 0xFFFFFFFF and raw < len(strings):
                    val = strings[raw]
                elif dtype == 0x03:  # TYPE_STRING
                    val = strings[dval] if dval < len(strings) else ""
                elif dtype in (0x10, 0x11):  # int / hex
                    val = str(dval)
                elif dtype == 0x12:  # boolean
                    val = "true" if dval else "false"
                else:
                    val = ""
                attrs[aname] = val
                a += attr_size
            if el == "manifest":
                facts["package"] = attrs.get("package", "")
                facts["versionName"] = attrs.get("versionName", "")
                facts["versionCode"] = attrs.get("versionCode", "")
            elif el == "uses-sdk":
                facts["targetSdk"] = attrs.get("targetSdkVersion", "")
                facts["minSdk"] = attrs.get("minSdkVersion", "")
            elif el in ("uses-permission", "uses-permission-sdk-23"):
                n = attrs.get("name", "")
                if n:
                    facts["permissions"].append(n)
            elif el == "application":
                facts["label"] = attrs.get("label", "")
            elif el == "receiver":
                facts["receivers"].append({"name": attrs.get("name", ""),
                                           "exported": attrs.get("exported", "")})
                facts["_current_receiver"] = len(facts["receivers"]) - 1
            elif el == "action":
                n = attrs.get("name", "")
                if n:
                    facts["actions"].append(n)
                    if n == "android.intent.action.MY_PACKAGE_REPLACED" and "_current_receiver" in facts:
                        facts["receivers"][facts["_current_receiver"]]["my_package_replaced"] = True
        elif ctype == CHUNK_END_ELEMENT:
            if stack:
                stack.pop()
        off += csize
    facts.pop("_current_receiver", None)
    return facts


def dex_markers(z):
    """Which installer markers the dex carries. A string in the dex is what a class the build actually
    contains would reference; a name in the manifest alone proves nothing about the code."""
    found = set()
    markers = {
        "PackageInstaller": b"PackageInstaller",
        "packageinstaller": b"packageinstaller",
        "apk-mime": b"application/vnd.android.package-archive",
        "REQUEST_INSTALL_PACKAGES": b"REQUEST_INSTALL_PACKAGES",
    }
    for name in z.namelist():
        if not name.endswith(".dex"):
            continue
        try:
            blob = z.read(name)
        except Exception:
            continue
        for label, needle in markers.items():
            if needle in blob:
                found.add(label)
    return sorted(found)


def main(argv):
    if len(argv) < 2:
        print("COULD-NOT-RUN: no APK given", file=sys.stderr)
        return 3
    # The path is the first argument that is not a flag, so `--json <apk>` and `<apk> --json` both work.
    rest = [a for a in argv[1:] if not a.startswith("--")]
    if not rest:
        print("COULD-NOT-RUN: no APK given", file=sys.stderr)
        return 3
    path = rest[0]
    want_json = "--json" in argv
    try:
        z = zipfile.ZipFile(path)
        blob = z.read("AndroidManifest.xml")
    except Exception as e:
        print("COULD-NOT-RUN: could not read %s - %s" % (path, e.__class__.__name__))
        return 3
    try:
        f = read_manifest(blob)
    except Exception as e:
        print("COULD-NOT-RUN: %s carries a manifest this reader could not parse (%s)" % (path, e))
        return 3
    dex = dex_markers(z)
    recv = [r for r in f["receivers"] if r.get("my_package_replaced")]
    out = {
        "apk": path,
        "package": f["package"],
        "versionName": f["versionName"],
        "versionCode": f["versionCode"],
        "targetSdk": f["targetSdk"],
        "minSdk": f["minSdk"],
        "label": f["label"],
        "permissions": sorted(set(f["permissions"])),
        "my_package_replaced_receiver": recv[0]["name"] if recv else "",
        "receiver_count": len(f["receivers"]),
        "installer_in_dex": dex,
    }
    if want_json:
        print(json.dumps(out, indent=2))
        return 0
    print("apk: %s" % path)
    print("package: %s" % (out["package"] or "<unread>"))
    print("versionName: %s" % (out["versionName"] or "<unread>"))
    print("versionCode: %s" % (out["versionCode"] or "<unread>"))
    print("targetSdk: %s minSdk: %s" % (out["targetSdk"] or "?", out["minSdk"] or "?"))
    print("permissions: %s" % (" ".join(p.replace("android.permission.", "") for p in out["permissions"]) or "<none>"))
    if recv:
        print("my-package-replaced-receiver: yes (%s)" % recv[0]["name"])
    else:
        print("my-package-replaced-receiver: NO - %d receiver(s) declared and none for MY_PACKAGE_REPLACED"
              % out["receiver_count"])
    print("installer-in-dex: %s" % (", ".join(dex) if dex else "none - this build cannot install a package"))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
