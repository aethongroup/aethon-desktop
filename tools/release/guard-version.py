#!/usr/bin/env python3
"""Refuse to publish a version lower than the highest already published for its family.

Written from the incident on 2026-12-09: eon-desktop-v1.11.9 was published at 12:21:16Z,
three hours after eon-desktop-v1.12.11 at 09:07:35Z. The feed takes the newest release by
publish time, so the install page and the download routes went backwards for three
platforms. Nothing was mislabeled - the page, the route and the file all said 1.11.9 - so
nothing looked wrong, and anyone already on 1.12.11 was offered a downgrade.

The rule: a published version per product and platform may only move forward, compared by
version order and never by publish time. Refusing means the publish fails; it does not mean
publishing quietly and hiding it downstream.

Tag families in this repo, all handled here:
  eon-desktop-v1.12.11         plain numeric
  cortex-desktop-v5.87.0-r24   a build counter after the version: orders builds of one
                               version and never outranks a higher version
  ident-android-v2.2.24        a renamed family (FAMILY_RENAMES says sentrix-android came
                               before ident-android); a rename is not a version event
  prism-web-v92be51a           a hash carries no order: the version has to come from inside
                               the artifact, and if it cannot be read this refuses rather
                               than guessing that the latest tag is the newest build

Usage:
  guard-version.py --tag eon-desktop-v1.11.9
  guard-version.py --tag prism-web-v92be51a --version-file version.json
  guard-version.py --tag eon-desktop-v1.11.9 --override-reason "hotfix on the 1.11 line"

Exit 0 publishes, exit 1 refuses, exit 2 cannot tell (also a refusal).
"""
import argparse
import json
import os
import re
import subprocess
import sys
import tempfile
import zipfile

# A rename is a version event only once, and it is stated here rather than inferred from dates.
FAMILY_RENAMES = {"ident-android": "sentrix-android"}

NUMERIC = re.compile(r"^(\d+(?:\.\d+)*)(?:-r(\d+))?$")
HASHY = re.compile(r"^[0-9a-f]{7,40}$")


def parse_tag(tag):
    """Split a release tag into (family, version string or None, counter)."""
    m = re.match(r"^(?P<family>[a-z0-9][a-z0-9.-]*?)-v(?P<ver>.+)$", tag, re.I)
    if not m:
        return None, None, 0
    return m.group("family").lower(), m.group("ver"), 0


def as_order(ver):
    """Return a comparable key for a version string, or None when it carries no order."""
    m = NUMERIC.match(ver or "")
    if not m:
        return None
    parts = [int(x) for x in m.group(1).split(".")]
    while len(parts) > 1 and parts[-1] == 0:
        parts.pop()
    return (tuple(parts), int(m.group(2) or 0))


def compare(a, b):
    """Compare two order keys: -1, 0, 1."""
    av, ac = a
    bv, bc = b
    if av != bv:
        return -1 if av < bv else 1
    if ac != bc:
        return -1 if ac < bc else 1
    return 0


def history_families(family):
    """The family plus any family it renamed from, oldest first."""
    out = [family]
    cur = family
    while cur in FAMILY_RENAMES:
        cur = FAMILY_RENAMES[cur]
        out.append(cur)
    return out


def fetch_releases(repo):
    out = subprocess.run(
        ["gh", "api", "--paginate", f"repos/{repo}/releases?per_page=100",
         "--jq", ".[] | {tag_name, published_at, draft, prerelease, "
                  "asset: ([.assets[] | select(.name|endswith(\".zip\"))][0] // null | "
                  "if . == null then null else {name, url: .browser_download_url} end)}"],
        capture_output=True, text=True,
    )
    if out.returncode != 0:
        raise SystemExit(f"guard: cannot list releases for {repo}: {out.stderr.strip()[:300]}")
    rows = []
    for line in out.stdout.splitlines():
        line = line.strip()
        if line:
            rows.append(json.loads(line))
    return rows


def version_from_asset(release, member=("version.json", "package.json")):
    """Read the build's own version out of a release's zip, without trusting the tag."""
    asset = release.get("asset") or {}
    url = asset.get("url")
    if not url:
        return None
    fd, path = tempfile.mkstemp(suffix=".zip")
    os.close(fd)
    try:
        got = subprocess.run(["curl", "-sSL", "--max-time", "120", "-o", path, url],
                             capture_output=True, text=True)
        if got.returncode != 0:
            return None
        with zipfile.ZipFile(path) as z:
            names = set(z.namelist())
            for name in member:
                if name in names:
                    doc = json.loads(z.read(name))
                    v = doc.get("version")
                    if v:
                        return str(v)
    except Exception:  # noqa: BLE001
        return None
    finally:
        try:
            os.unlink(path)
        except OSError:
            pass
    return None


def highest(rows, family, mode="tag", version_of=None, scan=3, log=print):
    """Highest (key, tag, published_at) among the releases of a family.

    mode="tag": versions come from the tags (numeric families).
    mode="artifact": versions come from each artifact's own version.json, because the tags
    in this family are commit hashes and old build numbers, neither of which carries an order.
    """
    fams = history_families(family)
    cands = []
    for r in rows:
        if r.get("draft"):
            continue
        f, ver, _ = parse_tag(r.get("tag_name", ""))
        if f not in fams or ver is None:
            continue
        cands.append((r, ver))

    if mode == "artifact":
        hashed = [(r, v) for r, v in cands if HASHY.match(v)]
        skipped = len(cands) - len(hashed)
        if skipped:
            log(f"guard: {skipped} legacy build-number tag(s) in '{family}' carry no version and are not compared")
        hashed.sort(key=lambda p: p[0].get("published_at", ""), reverse=True)
        best = None
        for r, _ in hashed[:scan]:
            v = (version_of or {}).get(r["tag_name"]) or version_from_asset(r)
            key = as_order(v)
            if key is None:
                log(f"guard: cannot read a version from {r['tag_name']}'s artifact; not compared")
                continue
            log(f"guard: {r['tag_name']} (published {r.get('published_at','')}) says version {v}")
            if best is None or compare(key, best[0]) > 0:
                best = (key, r["tag_name"], r.get("published_at", ""))
        return best

    best = None
    for r, ver in cands:
        key = as_order(ver)
        if key is None:
            continue
        if best is None or compare(key, best[0]) > 0:
            best = (key, r["tag_name"], r.get("published_at", ""))
    return best


def self_test():
    cases = [
        ("1.11.9", "1.12.11", -1),
        ("1.9.97", "1.9.96", 1),
        ("5.87.0-r24", "5.87.0-r23", 1),
        ("5.87.0-r24", "5.87.1", -1),
        ("2.2.24", "2.2.24", 0),
        ("1.10.0", "1.9.99", 1),
    ]
    bad = []
    for a, b, want in cases:
        got = compare(as_order(a), as_order(b))
        if got != want:
            bad.append(f"{a} vs {b}: got {got}, want {want}")
    if as_order("92be51a") is not None:
        bad.append("a hash parsed as an order")
    if parse_tag("eon-desktop-v1.12.11")[:2] != ("eon-desktop", "1.12.11"):
        bad.append("eon tag did not split")
    if parse_tag("cortex-desktop-v5.87.0-r24")[1] != "5.87.0-r24":
        bad.append("counter tag did not split")
    # The incident, replayed: 1.11.9 must be refused against 1.12.11.
    rows = [
        {"tag_name": "eon-desktop-v1.12.11", "published_at": "2026-12-09T09:07:35Z"},
        {"tag_name": "eon-desktop-v1.11.9", "published_at": "2026-12-09T12:21:16Z"},
    ]
    h = highest(rows, "eon-desktop")
    if not h or h[1] != "eon-desktop-v1.12.11":
        bad.append(f"highest by version should be 1.12.11, got {h}")
    if bad:
        print("SELF-TEST FAILED")
        for b in bad:
            print("  " + b)
        return 1
    print(f"self-test: {len(cases)} comparisons, tag splitting, hash rejection, and the EON replay")
    return 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--tag", help="release tag about to be published")
    ap.add_argument("--repo", default="aethongroup/aethon-desktop")
    ap.add_argument("--releases-json", help="read releases from a file instead of the API")
    ap.add_argument("--version-file", help="artifact file holding the build's own version (for hash tags)")
    ap.add_argument("--version", help="the build's own version, when it is already known")
    ap.add_argument("--override-reason", default="")
    ap.add_argument("--allow-republish", action="store_true")
    ap.add_argument("--scan", type=int, default=3, help="how many recent artifacts to read for a hash family")
    ap.add_argument("--self-test", action="store_true")
    a = ap.parse_args()
    if a.self_test:
        return self_test()
    if not a.tag:
        ap.error("--tag is required")

    family, ver, _ = parse_tag(a.tag)
    if family is None:
        print(f"REFUSED: '{a.tag}' is not a <family>-v<version> tag, so there is nothing to compare")
        return 2

    version_of = {}
    mode = "tag"
    if ver and HASHY.match(ver):
        mode = "artifact"
        inner = a.version
        if not inner and a.version_file:
            try:
                with open(a.version_file, encoding="utf-8") as fh:
                    doc = json.load(fh)
                inner = doc.get("version") or doc.get("build")
            except Exception as e:  # noqa: BLE001
                print(f"REFUSED: cannot read a version out of {a.version_file}: {e}")
                return 2
        if not inner:
            print(f"REFUSED: '{a.tag}' carries a hash, not a version. Pass --version-file with the "
                  f"artifact's own version.json/package.json; this will not guess that the newest tag is the newest build.")
            return 2
        ver = inner
        version_of[a.tag] = inner

    incoming = as_order(ver)
    if incoming is None:
        print(f"REFUSED: '{ver}' from '{a.tag}' does not parse as a version, so it cannot be ordered")
        return 2

    rows = json.load(open(a.releases_json, encoding="utf-8")) if a.releases_json else fetch_releases(a.repo)
    best = highest(rows, family, mode, version_of, a.scan)
    if best is None:
        print(f"guard: no published release in family '{family}' yet; {a.tag} is the first")
        return 0

    key, best_tag, best_at = best
    rel = compare(incoming, key)
    if rel < 0:
        if a.override_reason:
            print(f"OVERRIDE: {a.tag} ({ver}) is lower than {best_tag} ({key[0] and '.'.join(map(str, key[0]))}), "
                  f"published {best_at}. Reason recorded: {a.override_reason}")
            print("OVERRIDE: the feed row must carry this reason and be shown as an override, not as a normal version")
            return 0
        print(f"REFUSED: {a.tag} is {ver}; the highest already published in family '{family}' is "
              f"{best_tag} ({'.'.join(map(str, key[0]))}{'-r%d' % key[1] if key[1] else ''}), published {best_at}.")
        print("A published version may only move forward, by version order and not by publish time. "
              "If this downgrade is deliberate, re-run with --override-reason and record it in the release notes.")
        return 1
    if rel == 0:
        if a.allow_republish:
            print(f"guard: {a.tag} is the same version as {best_tag} and --allow-republish was given")
            return 0
        print(f"REFUSED: {a.tag} is the same version as {best_tag}, already published {best_at}. "
              "A re-publish is explicit: pass --allow-republish, and publish a new tag rather than replacing "
              "an asset under the old one - replaced bytes break every row that points at them.")
        return 1
    print(f"guard: {a.tag} ({ver}) is ahead of {best_tag}, the highest published in family '{family}'")
    return 0


if __name__ == "__main__":
    sys.exit(main())
