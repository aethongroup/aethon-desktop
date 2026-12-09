#!/usr/bin/env python3
"""Build gate: refuse to sign an APK that would fail at runtime.

Why this exists: a jar can be dropped from a build and javac still succeeds,
because the reference only resolves when the app runs. That is how 1.0.0
shipped without youtubedl-android's `common` classes (SharedPrefsHelper,
ZipUtils) and could not start its engine on a phone.

The check: every class a bundled jar references must exist either in the
packaged dex or in the platform android.jar. Anything else is a class that
would throw NoClassDefFoundError the moment that code path runs.

Also checks the engine's payloads are packaged: res/raw/ytdlp and native libs
for both ABIs.

Usage: check_links.py <apk> <jar> [jar...]
Exit 0 = safe to sign, 1 = refuse.
"""
import os
import re
import subprocess
import sys
import zipfile

HOME = os.path.expanduser("~")


def _sdk_root():
    for key in ("ANDROID_SDK_ROOT", "ANDROID_HOME"):
        v = os.environ.get(key)
        if v and os.path.isdir(v):
            return v
    return os.path.join(HOME, "sdk/android-sdk")


def _dexdump(sdk):
    bt = os.path.join(sdk, "build-tools")
    if os.path.isdir(bt):
        for name in sorted(os.listdir(bt), reverse=True):
            cand = os.path.join(bt, name, "dexdump")
            if os.path.isfile(cand):
                return cand
    return os.path.join(sdk, "build-tools/34.0.0/dexdump")


SDK = _sdk_root()
DEXDUMP = os.environ.get("DEXDUMP") or _dexdump(SDK)
ANDROID_JAR = os.environ.get("ANDROID_JAR") or os.path.join(SDK, "platforms/android-34/android.jar")
PLATFORM_PREFIXES = ("java.", "javax.", "android.", "dalvik.", "kotlin.",
                     "org.jetbrains.", "org.w3c.", "org.xml.", "sun.", "jdk.")

# Optional dependencies of bundled libraries: referenced only from code paths
# for formats and features this app never uses (pack200, xz, zstd, brotli).
# They are skipped by namespace and the count is printed, never silently, so a
# dropped jar still shows up as a new unresolved name and fails the build.
OPTIONAL_PREFIXES = {
    "org.tukaani.xz.": "commons-compress xz codec, only for .xz archives",
    "com.github.luben.zstd.": "commons-compress zstd codec, only for .zst archives",
    "org.brotli.": "commons-compress brotli codec, only for brotli streams",
    "org.objectweb.asm.": "commons-compress pack200 reader, unused",
}


def dotted(desc: str) -> str:
    return desc.replace("/", ".")


def dex_classes(apk):
    raw = subprocess.run([DEXDUMP, apk], capture_output=True).stdout
    out = raw.decode("utf-8", "replace")
    names = set()
    for line in out.splitlines():
        if "Class descriptor" in line:
            d = line.split("'")[1]
            if d.startswith("L") and d.endswith(";"):
                names.add(dotted(d[1:-1]))
    return names


def cp_class_refs(blob):
    """Class names referenced by one .class file, read from its constant pool.

    Parsing the pool beats grepping the bytes: a regex over raw bytes can start
    a match one byte early (a printable length prefix) and invent names like
    "LLcom/...", which is the kind of false alarm that makes a gate ignored.
    """
    if blob[:4] != b"\xca\xfe\xba\xbe":
        return set()
    n = int.from_bytes(blob[8:10], "big")
    i, utf8, class_idx = 10, {}, []
    k = 1
    while k < n:
        tag = blob[i]
        if tag == 1:
            ln = int.from_bytes(blob[i + 1:i + 3], "big")
            utf8[k] = blob[i + 3:i + 3 + ln]
            i += 3 + ln
        elif tag == 7:
            class_idx.append(int.from_bytes(blob[i + 1:i + 3], "big"))
            i += 3
        elif tag in (8, 16, 19, 20):
            i += 3
        elif tag == 15:
            i += 4
        elif tag in (3, 4, 9, 10, 11, 12, 17, 18):
            i += 5
        elif tag in (5, 6):
            i += 9
            k += 1
        else:
            return set()
        k += 1
    out = set()
    for idx in class_idx:
        raw = utf8.get(idx)
        if not raw:
            continue
        name = raw.decode("utf-8", "replace")
        if name.startswith("L") and name.endswith(";"):
            name = name[1:-1]
        elif name.startswith("["):
            continue
        out.add(name.replace("/", "."))
    return out


def jar_classes(paths):
    names, refs = set(), set()
    for p in paths:
        try:
            with zipfile.ZipFile(p) as z:
                for entry in z.namelist():
                    if not entry.endswith(".class"):
                        continue
                    names.add(dotted(entry[:-6]))
                    refs |= cp_class_refs(z.read(entry))
        except zipfile.BadZipFile:
            print("GATE FAILED: %s is not a readable jar" % p)
            sys.exit(1)
    return names, refs


def main():
    if len(sys.argv) < 2:
        print("usage: check_links.py <apk> <jar> [jar...]")
        return 1
    apk, jars = sys.argv[1], sys.argv[2:]
    if not os.path.isfile(apk):
        print("GATE FAILED: no apk at %s" % apk)
        return 1

    have = dex_classes(apk)
    if not have:
        print("GATE FAILED: no classes found in %s" % apk)
        return 1
    have |= jar_classes([ANDROID_JAR])[0] if os.path.isfile(ANDROID_JAR) else set()
    _, refs = jar_classes(jars)

    missing, skipped = [], 0
    for r in sorted(refs):
        if r in have or r.startswith(PLATFORM_PREFIXES) or r == "module-info":
            continue
        if any(r.startswith(p) for p in OPTIONAL_PREFIXES):
            skipped += 1
            continue
        missing.append(r)

    fail = False
    if missing:
        print("GATE FAILED: bundled jars reference classes that are in neither the dex nor android.jar:")
        for m in missing:
            print("  " + m)
        fail = True

    with zipfile.ZipFile(apk) as z:
        names = z.namelist()
    if "res/raw/ytdlp" not in names:
        print("GATE FAILED: res/raw/ytdlp missing - the engine cannot start without it")
        fail = True
    for abi in os.environ.get("GATE_ABIS", "arm64-v8a armeabi-v7a").split():
        if not any(n.startswith("lib/%s/" % abi) and n.endswith(".so") for n in names):
            print("GATE FAILED: no native libraries for %s" % abi)
            fail = True

    if skipped:
        print("note: %d references skipped as optional codecs (%s)"
              % (skipped, ", ".join(sorted(OPTIONAL_PREFIXES))))
    if not fail:
        print("GATE OK: %d dex classes, %d jar references, no unresolved classes, payloads present"
              % (len(have), len(refs)))
    return 1 if fail else 0


if __name__ == "__main__":
    sys.exit(main())
