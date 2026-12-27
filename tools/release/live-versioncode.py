#!/usr/bin/env python3
"""Compare the RECORDED versionCode floor with the code the newest published APK actually carries.

WHY THIS EXISTS. tools/published-versioncode.txt is the floor a cut is checked against, and on 2026-12-27
it said app.ferry's floor was 1018 while the newest published FERRY APK, ferry-android-v0.1.26, carried
versionCode 1026 - read out of the package's own manifest. Eight codes of slack: every FERRY cut from 1019
to 1026 would have passed the recorded check and then been refused by a phone already running 0.1.26 with
"App not installed". A floor that cannot fail is a check that has not tested anything, and it reads exactly
like a green.

So the recorded line is a BACKSTOP, not the authority. This reads the artifact:

    live-versioncode.py --product ferry --package app.ferry        exit 0 the record matches the artifact
                                                                  exit 1 the record and the artifact disagree
                                                                  exit 3 neither could be read

The disagreement is reported BY NAME with both numbers - the recorded floor, the tag it was measured
against, the code the APK carries, and how many codes of slack that leaves - and it never quietly takes the
larger. Taking the larger would be the same defect one layer down: the check would then pass on a number
nobody chose, and nobody would know the record had gone stale.

    live-versioncode.py --product ferry --package app.ferry --record   raise the line from the artifact

--record writes the code the APK carries, which is the only number this file trusts: the file's own rule is
that each number was read out of a published APK's manifest, never from a workflow's claim.
"""
import argparse
import json
import os
import sys
import tempfile
import urllib.request

_TOOLS = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# tools/check-versioncode.py is a script with a hyphen in its name, so it is loaded by path rather than
# imported: the reader and the recorder must be the same code a cut is checked by, not a second copy.
import importlib.util  # noqa: E402
_spec = importlib.util.spec_from_file_location("check_versioncode",
                                               os.path.join(_TOOLS, "check-versioncode.py"))
_cvc = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_cvc)
read_apk, read_floors, floor_for, record = _cvc.read_apk, _cvc.read_floors, _cvc.floor_for, _cvc.record

API = "https://api.github.com"


def token():
    return os.environ.get("GH_TOKEN") or os.environ.get("GITHUB_TOKEN") or ""


def get(url, raw=False):
    req = urllib.request.Request(url, headers={"Authorization": "Bearer " + token(),
                                               "Accept": "application/vnd.github+json"})
    with urllib.request.urlopen(req, timeout=30) as r:
        body = r.read()
    return body if raw else json.loads(body)


def newest_published(releases, prefix):
    """The newest release whose tag starts with prefix. A draft or prerelease is not published, so it is
    not evidence about what a phone carries."""
    picked = None
    for rel in releases:
        tag = str(rel.get("tag_name") or "")
        if not tag.startswith(prefix):
            continue
        if rel.get("draft") or rel.get("prerelease"):
            continue
        if picked is None or str(rel.get("published_at") or "") > str(picked.get("published_at") or ""):
            picked = rel
    return picked


def compare(recorded, live, tag, package):
    """The verdict, as a pure function so it can be tested without an APK.

    Returns (exit_code, message). The recorded floor may be LOWER than the artifact (slack, the defect this
    file exists for) or HIGHER (a line raised ahead of a publish). Both are disagreements and both are named.
    """
    if recorded is None:
        return 3, ("COULD-NOT-RUN: %s has no line in the recorded floors, so there is nothing to compare "
                   "against %s's %s" % (package, tag, live))
    if recorded == live:
        return 0, ("LIVE: %s's newest published APK (%s) carries %s and the recorded floor is %s - the record "
                   "and the artifact agree" % (package, tag, live, recorded))
    if recorded < live:
        return 1, ("STALE FLOOR: the recorded floor for %s is %s and the newest published APK (%s) carries %s "
                   "- the record is %d code(s) behind the artifact, so a cut between %s and %s would pass the "
                   "recorded check and be refused by a phone already running %s"
                   % (package, recorded, tag, live, live - recorded, recorded + 1, live, live))
    return 1, ("FLOOR AHEAD OF THE ARTIFACT: the recorded floor for %s is %s and the newest published APK (%s) "
               "carries %s - the record claims a release the artifact does not show. Either the line was "
               "raised without a publish or the newest APK is not the one that went out; both need a person."
               % (package, recorded, tag, live))


def self_test():
    ok = total = 0

    def case(name, want, got):
        nonlocal ok, total
        total += 1
        if got == want:
            ok += 1
            print("PASS self-test: %s" % name)
        else:
            print("FAIL self-test: %s: got %r, wanted %r" % (name, got, want))

    case("a record that matches the artifact passes", 0, compare(1026, 1026, "ferry-android-v0.1.26", "app.ferry")[0])
    rc, msg = compare(1018, 1026, "ferry-android-v0.1.26", "app.ferry")
    case("the measured defect (record 1018, artifact 1026) fails", 1, rc)
    case("and it names the recorded floor", True, "is 1018" in msg)
    case("and it names the code the artifact carries", True, "carries 1026" in msg)
    case("and it says how much slack there was", True, "8 code(s) behind" in msg)
    case("and it does not take the larger and call it green", False, "LIVE:" in msg)
    case("a record ahead of the artifact fails too", 1, compare(1100, 1026, "ferry-android-v0.1.26", "app.ferry")[0])
    case("a package with no recorded line is could-not-measure", 3, compare(None, 1026, "x-android-v1", "app.x")[0])

    releases = [
        {"tag_name": "ferry-android-v0.1.25", "published_at": "2026-12-20T00:00:00Z"},
        {"tag_name": "ferry-android-v0.1.26", "published_at": "2026-12-26T07:32:20Z"},
        {"tag_name": "ferry-android-v0.1.27", "published_at": "2026-12-27T19:00:00Z", "draft": True},
        {"tag_name": "ferry-android-v0.1.28", "published_at": "2026-12-28T00:00:00Z", "prerelease": True},
        {"tag_name": "eon-android-v9.9.9", "published_at": "2026-12-29T00:00:00Z"},
    ]
    case("the newest PUBLISHED release wins, skipping drafts and prereleases",
         "ferry-android-v0.1.26", newest_published(releases, "ferry-android-v")["tag_name"])
    case("another product's tag is not picked up", False,
         newest_published(releases, "ferry-android-v")["tag_name"].startswith("eon-"))

    print("self-test: %d/%d" % (ok, total))
    return 0 if ok == total else 1


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--product", required=False,
                    help="the product whose android releases to read; omit to resolve it from --map")
    ap.add_argument("--map", default=os.path.join(os.path.dirname(os.path.abspath(__file__)),
                                                  "package-products.json"),
                    help="package-to-product map used when --product is not given")
    ap.add_argument("--package", required=False, help="the applicationId whose floor to compare, e.g. app.ferry")
    ap.add_argument("--repo", default="aethongroup/aethon-desktop")
    ap.add_argument("--floors", default=os.path.join(os.path.dirname(os.path.abspath(__file__)),
                                                     "..", "published-versioncode.txt"))
    ap.add_argument("--tag-prefix", default=None, help="defaults to <product>-android-v")
    ap.add_argument("--record", action="store_true", help="raise the recorded line to the artifact's code")
    ap.add_argument("--self-test", action="store_true")
    a = ap.parse_args(argv)

    if a.self_test:
        return self_test()
    if not a.package:
        print("usage: live-versioncode.py --package app.ferry [--product ferry] [--record] | --self-test",
              file=sys.stderr)
        return 2
    if not a.product:
        # THE PRODUCT COMES FROM THE MAP, not from a person remembering it. package-products.json joins the
        # floors file's packages to the release tags' products, and every entry there was measured from the
        # published APK's own manifest. A package the map does not carry is a red, not a skip: a row that
        # silently drops a package is a row that reports a product nobody checked.
        _pp_spec = importlib.util.spec_from_file_location(
            "package_product", os.path.join(os.path.dirname(os.path.abspath(__file__)), "package-product.py"))
        _pp = importlib.util.module_from_spec(_pp_spec)
        _pp_spec.loader.exec_module(_pp)
        try:
            _doc, _pkgs = _pp.load(a.map)
        except (OSError, ValueError) as e:
            print("COULD-NOT-RUN: %s could not be read as a package-to-product map (%s), so %s was not joined"
                  % (a.map, e, a.package))
            return 3
        try:
            a.product, _entry = _pp.lookup(_pkgs, a.package)
        except KeyError:
            print("FAIL: %s is not in %s, so which product it belongs to is unknown and no artifact was read"
                  % (a.package, a.map))
            return 1
        if not a.product:
            print("COULD-NOT-RUN: %s belongs to no product: %s"
                  % (a.package, (_entry or {}).get("reason") or "no reason given"))
            return 3
    if not token():
        print("COULD-NOT-RUN: no GH_TOKEN or GITHUB_TOKEN, so the published releases were not read and "
              "nothing about the floor was established. A missing token is not an artifact that agrees.")
        return 3

    prefix = a.tag_prefix or ("%s-android-v" % a.product)
    # PAGED, because this repository publishes more than a hundred releases a day and the newest page is
    # not the page a given product's newest release is on. Measured 2026-12-27: the first page of
    # /releases held no ferry-android-v tag at all, and the check said "no published release" - which
    # would have been a could-not-measure wearing a product's clothes if it had been read as one.
    releases = []
    try:
        for page in range(1, 11):
            chunk = get("%s/repos/%s/releases?per_page=100&page=%d" % (API, a.repo, page))
            if not isinstance(chunk, list):
                raise ValueError("page %d is not a list" % page)
            releases.extend(chunk)
            if len(chunk) < 100 or newest_published(chunk, prefix):
                break
    except Exception as e:  # noqa: BLE001 - any failure here is the same fact: the list was not read
        print("COULD-NOT-RUN: the release list for %s could not be read (%s), so which artifact is newest was "
              "not established" % (a.repo, e))
        return 3
    rel = newest_published(releases, prefix)
    if not rel:
        print("COULD-NOT-RUN: no published release of %s starts with %s, so there is no artifact to read the "
              "floor from" % (a.repo, prefix))
        return 3
    apk = None
    for asset in rel.get("assets") or []:
        if str(asset.get("name") or "").endswith(".apk"):
            apk = asset
            break
    if not apk:
        print("COULD-NOT-RUN: %s carries no .apk asset, so the floor cannot be read from the artifact"
              % rel.get("tag_name"))
        return 3

    tmp = tempfile.mkdtemp()
    path = os.path.join(tmp, apk["name"])
    try:
        with open(path, "wb") as f:
            f.write(get(apk["browser_download_url"], raw=True))
        # read_apk returns (package, versionCode, versionName), in that order - the docstring says so, and
        # naming the third value code is how this file compared a versionName against a floor for a minute.
        pkg, code, version_name = read_apk(path)
        code = int(str(code).strip())
    except Exception as e:  # noqa: BLE001
        print("COULD-NOT-RUN: %s could not be downloaded or read (%s), so the floor was not established"
              % (rel.get("tag_name"), e))
        return 3
    finally:
        try:
            os.unlink(path)
        except OSError:
            pass

    if pkg and pkg != a.package:
        print("COULD-NOT-RUN: %s carries package %s, not %s, so it is not evidence about %s's floor"
              % (rel.get("tag_name"), pkg, a.package, a.package))
        return 3

    floors, _schemes, general = read_floors(a.floors)
    code_recorded, why, is_recorded = floor_for(floors, general, a.package)
    # A package with no line of its own is not a package with the general floor: floor_for says so with its
    # third value, and answering with the general number is how EON shipped an APK the previous one refused.
    recorded = code_recorded if is_recorded else None
    print("artifact: %s carries package %s, versionName %s, versionCode %s"
          % (rel.get("tag_name"), pkg, version_name, code))
    rc, msg = compare(recorded, code, rel.get("tag_name"), a.package)
    print(msg)
    if a.record and recorded != code:
        record(a.floors, a.package, code)
        print("recorded %s %s in %s" % (a.package, code, a.floors))
        return 0
    return rc


if __name__ == "__main__":
    sys.exit(main())
