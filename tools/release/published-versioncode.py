#!/usr/bin/env python3
"""Refuse to publish an Android build whose versionCode is not above what is already published.

The defect this closes, measured 2026-12-15: STASH shipped 1.1.3 with versionCode 10013 while 1.1.2 was
10102, so every phone holding 1.1.2 refused the update with INSTALL_FAILED_VERSION_DOWNGRADE. The number was
carried forward by habit. tools/published-versioncode.txt is the recorded floor, but it is a file somebody has
to remember to write: it has no STASH line at all, which is exactly how that build got through.

So this reads the fact from the place that cannot forget it - the releases that are published - and compares
the build about to go out against the highest of them. It is the same shape as the signer check: an instrument
that compares the artifact against a recorded fact instead of trusting the artifact's own claim.

Three outcomes, and they are not the same news:
  exit 0  the build's versionCode is above the highest published one for this product
  exit 1  it is not: the release that holds the higher number is named, with both numbers - or the
          build's own versionCode is not a number at all, which is a red naming the file and the value
  exit 3  the published releases could not be read: COULD-NOT-RUN naming the instrument, never a pass

Usage:
  published-versioncode.py --repo aethongroup/aethon-desktop --family stash-android-v --apk stash.apk
  published-versioncode.py --repo ... --family ident-android-v --code 20255 --scheme minor1000
  published-versioncode.py --self-test

The versionCode a tag derives to comes from check-versioncode.py's own table, imported from that file, so
there is one derivation in this repository and not two.
"""
import argparse
import importlib.util
import json
import os
import re
import subprocess
import sys
import time
import urllib.request

# THE WALL IS A MEASUREMENT, NOT A MAGIC PAGE NUMBER. Measured 2026-12-24: this repo passed 2000 releases and
# the guard's old ceiling of 20 pages became a wall every build hit, refusing correctly and uselessly. The
# listing now runs to a wall-clock deadline with a page ceiling only as a backstop against a loop that never
# ends, and when it stops early it says how far it got and how much was left, so the sentence is a measurement
# rather than a shrug. It never falls back to the recorded floor: a fallback that only fires when the read
# fails is the floor wearing a disguise, and the floor is the thing this guard exists to stop trusting.
PAGE_DEADLINE_SECONDS = 90
PAGE_CEILING = 60
PER_PAGE = 100

HERE = os.path.dirname(os.path.abspath(__file__))
CHECKER = os.path.join(os.path.dirname(HERE), "check-versioncode.py")


def load_checker():
    """check-versioncode.py's derivation and APK reader, imported rather than copied."""
    spec = importlib.util.spec_from_file_location("check_versioncode", CHECKER)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def version_from_tag(tag, family):
    """The versionName a tag carries, or None when the tag is not this family's build tag."""
    if not tag.startswith(family):
        return None
    rest = tag[len(family):]
    return rest if re.fullmatch(r"\d+\.\d+\.\d+", rest) else None


def published(repo, family, token=None):
    """[(versionName, tag)] for every published release in this family.

    Raises RuntimeError when the releases cannot be read - the caller turns that into COULD-NOT-RUN, because
    a feed that could not be read is not a feed with nothing in it.
    """
    token = token or os.environ.get("GH_TOKEN") or os.environ.get("GITHUB_TOKEN")
    if not token:
        raise RuntimeError("no GH_TOKEN or GITHUB_TOKEN in the environment, so the releases cannot be read")
    out = []
    page = 1
    read = 0
    total = None
    started = time.monotonic()
    while True:
        url = "https://api.github.com/repos/%s/releases?per_page=%d&page=%d" % (repo, PER_PAGE, page)
        req = urllib.request.Request(url, headers={
            "Authorization": "Bearer " + token,
            "Accept": "application/vnd.github+json",
            "User-Agent": "published-versioncode",
        })
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                body = r.read().decode("utf-8")
                link = r.headers.get("Link") or ""
                rows = json.loads(body)
        except Exception as e:  # noqa: BLE001 - every failure here is the instrument, not the product
            raise RuntimeError("the releases API answered nothing usable on page %d after %d release(s) were "
                               "read: %s" % (page, read, e))
        # How many releases this repo has, from the pagination itself rather than a second call: the last
        # page number times the page size, minus what the last page does not fill.
        m = re.search(r'[?&]page=(\d+)>;\s*rel="last"', link)
        if m:
            total = (int(m.group(1)) - 1) * PER_PAGE + min(len(rows), PER_PAGE) if len(rows) < PER_PAGE else int(m.group(1)) * PER_PAGE
        if not rows:
            total = read
            break
        read += len(rows)
        for rel in rows:
            if rel.get("draft"):
                continue
            v = version_from_tag(rel.get("tag_name") or "", family)
            if v:
                out.append((v, rel.get("tag_name")))
        if len(rows) < PER_PAGE:
            total = read
            break
        page += 1
        elapsed = time.monotonic() - started
        if elapsed > PAGE_DEADLINE_SECONDS:
            left = "an unknown number" if total is None else str(max(0, total - read))
            raise RuntimeError("the listing was stopped by the %d s deadline after %d release(s) were read, "
                               "with %s still unread, so the highest published versionCode is not established"
                               % (PAGE_DEADLINE_SECONDS, read, left))
        if page > PAGE_CEILING:
            left = "an unknown number" if total is None else str(max(0, total - read))
            raise RuntimeError("the listing was stopped at the hard ceiling of %d pages (%d releases) after %d "
                               "release(s) were read, with %s still unread, so the highest published "
                               "versionCode is not established" % (PAGE_CEILING, PAGE_CEILING * PER_PAGE, read, left))
    if total is not None:
        print("note: this repo lists %d release(s); %d were read and %d belong to %s"
              % (total, read, len(out), family))
    else:
        print("note: %d release(s) were read; the repo's total count could not be read" % read)
    return out


def judge(code, published_list, scheme, checker, where="the version code given"):
    """(ok, message). published_list is [(versionName, tag)].

    Both sides are read as numbers here. The APK's side used to arrive as a string - the binary-manifest
    walk printed every non-string attribute with str() - so the comparison raised TypeError on 2026-12-15
    and the IDENT 2.2.56 publish failed with no subject. A version code that is not a number now raises
    the named ValueError check-versioncode.as_version_code builds, so the caller can print which file and
    which value, and a numeric string is simply read as the number it is.
    """
    code = checker.as_version_code(code, where)
    if not published_list:
        return True, "nothing is published in this family yet, so there is no floor to rise above"
    best = None
    for version, tag in published_list:
        try:
            c = checker.as_version_code(checker.derive(version, scheme),
                                        "the code %s derives to from %s" % (version, tag))
        except ValueError:
            continue
        if best is None or c > best[0]:
            best = (c, version, tag)
    if best is None:
        return True, "no published tag in this family carries a major.minor.patch version, so no floor could be derived"
    top, version, tag = best
    if code > top:
        return True, ("versionCode %d is above the highest published one, %d (%s at %s)"
                      % (code, top, version, tag))
    return False, ("versionCode %d is not above the highest published one, %d - %s carries %s, and a phone "
                   "holding that build refuses this one with INSTALL_FAILED_VERSION_DOWNGRADE"
                   % (code, top, tag, version))


def self_test():
    checker = load_checker()
    bad = 0
    cases = [
        ("the defect itself: 10013 over 10102", 10013, [("1.1.2", "stash-android-v1.1.2")], "minor100", False),
        ("one above the published build", 10103, [("1.1.2", "stash-android-v1.1.2")], "minor100", True),
        ("nothing published yet", 10001, [], "minor100", True),
        ("the highest of several wins", 10999, [("1.9.9", "x-v1.9.9"), ("1.10.0", "x-v1.10.0")], "minor100", False),
        ("a thousand-scheme product rises", 19096, [("1.9.95", "x-v1.9.95")], "minor1000", True),
        ("a thousand-scheme product falls", 10995, [("1.9.95", "x-v1.9.95")], "minor1000", False),
        # The defect of 2026-12-15: the APK's versionCode arrived as the string "20256" and the comparison
        # raised TypeError, so the publish failed on a type instead of on a number. A numeric string is a
        # number, and reading it as one is what makes the floor check able to say anything at all.
        ("a version code that arrives as a string", "20256", [("2.2.55", "ident-android-v2.2.55")],
         "minor100", True),
    ]
    for name, code, pubs, scheme, want in cases:
        ok, why = judge(code, pubs, scheme, checker)
        print("  %-42s %-5s %s" % (name, "pass" if ok else "refuse", "ok" if ok == want else "FAILED (wanted %s)" % want))
        if ok != want:
            bad += 1
            print("     %s" % why)
    # A value that is not a number at all must produce the named error, not a traceback: the message has to
    # say which field and which value, because the run log is the only place a reader finds out why a
    # publish stopped. A TypeError here is the 2026-12-15 defect again.
    for junk in ("twenty thousand", None, True, "20256x"):
        try:
            judge(junk, [("2.2.55", "ident-android-v2.2.55")], "minor100", checker,
                  where="apk/IDENT-Android-2.2.56-store.apk")
        except ValueError as e:
            msg = str(e)
            ok = "is not an integer" in msg and "apk/IDENT-Android-2.2.56-store.apk" in msg
            print("  %-42s %-5s %s" % ("%r is named, not a traceback" % (junk,), "pass" if ok else "FAILED",
                                       "ok" if ok else msg))
            if not ok:
                bad += 1
        except TypeError as e:
            print("  %-42s %-5s FAILED (%r is still a traceback: %s)" % (junk, "pass", junk, e))
            bad += 1
        else:
            print("  %-42s %-5s FAILED (accepted %r as a version code)" % (junk, "pass", junk))
            bad += 1

    # a tag that is not this family's build tag is not a floor
    if version_from_tag("stash-android-v1.1.2", "stash-android-v") == "1.1.2" and \
       version_from_tag("stash-channel", "stash-android-v") is None and \
       version_from_tag("stash-android-vnightly", "stash-android-v") is None:
        print("  %-42s %-5s ok" % ("only build tags count", "pass"))
    else:
        print("  %-42s %-5s FAILED" % ("only build tags count", "pass"))
        bad += 1
    if bad:
        print("self-test: FAILED on %d case(s)" % bad)
        return 1
    print("self-test: all cases behaved - the downgrade is refused, one above passes, an empty family has no floor")
    return 0


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--repo")
    ap.add_argument("--family", help="the tag prefix, e.g. stash-android-v")
    ap.add_argument("--apk", help="the APK about to be published")
    ap.add_argument("--code", type=int, help="its versionCode, when it is already known")
    ap.add_argument("--scheme", default="minor100", help="the derivation this package uses")
    ap.add_argument("--exclude-tag", default=None,
                    help="a tag this run is itself publishing: its own release is not the floor it must rise above")
    ap.add_argument("--self-test", action="store_true")
    args = ap.parse_args(argv)

    if args.self_test:
        return self_test()

    checker = load_checker()
    code = args.code
    if args.apk:
        try:
            _package, code, _version = checker.read_apk(args.apk)
        except ValueError as e:
            # The artifact is the thing that is wrong, not the instrument: its versionCode is not a
            # number, so it cannot be published. A red that names the file and the value, never a
            # traceback, and never COULD-NOT-RUN - the APK was read and it says something unusable.
            print("FAIL: %s, so this APK cannot be published" % e)
            return 1
        except Exception as e:  # noqa: BLE001
            print("COULD-NOT-RUN: the APK's versionCode could not be read (%s), so nothing was compared" % e)
            return 3
    if code is None:
        print("COULD-NOT-RUN: neither --apk nor --code was given, so there is no versionCode to compare")
        return 3
    if not args.repo or not args.family:
        print("COULD-NOT-RUN: --repo and --family are both required to read what is published")
        return 3

    try:
        pubs = published(args.repo, args.family)
    except RuntimeError as e:
        print("COULD-NOT-RUN: the published releases could not be read, so whether this build would install "
              "over the one on a phone is not known - %s" % e)
        return 3

    if args.exclude_tag:
        # A BUILD IS NOT THE BUILD IT MUST RISE ABOVE. Measured on the room's 1.5.165 cut: the guard read the
        # releases ninety seconds after this same run published one, found its own build at the same code, and
        # failed the cut with "versionCode 10665 is not above the highest published one, 10665" - a check that
        # can never pass twice. The release this run is publishing is named here and left out of the floor.
        kept = [row for row in pubs if row[1] != args.exclude_tag]
        if len(kept) != len(pubs):
            print("note: %s is this run's own release, so it is not the floor this build has to rise above"
                  % args.exclude_tag)
        pubs = kept
    try:
        ok, why = judge(code, pubs, args.scheme, checker, where=(args.apk or "the version code given"))
    except ValueError as e:
        print("FAIL: %s, so this build cannot be published" % e)
        return 1
    print(("PASS: " if ok else "FAIL: ") + why)
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
