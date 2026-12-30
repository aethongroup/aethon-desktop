#!/usr/bin/env python3
"""The channel file an installed app reads must name the newest published build of its product.

Measured 2026-12-29 on STASH. stash-android-v1.1.6 was published at 10:03:58Z with three APKs and their
digests, and stash-channel still carried update.json naming 1.1.5 (versionCode 10105, the 12-15 build).
Nothing was red anywhere: the release job failed at a step BEFORE the pointer step, so the pointer step was
SKIPPED, and a skipped step reports nothing at all. Every phone on 1.1.5 checked, was told it was current,
and never saw the release. That is the failure this file exists for - not a wrong value, but a value that
stopped moving with no signal.

It reads the two facts a phone compares, from the API: the newest published release of the product, and the
update.json on the channel release. It refuses when they disagree, when the channel names a file the release
does not carry, or when it cannot look.

usage: channel-names-newest.py [--repo owner/name] [--product stash] [--self-test]
exit:  0 the channel names the newest published build / 1 it does not (both values printed)
       3 could not look (an unreadable answer is not a pass)
"""
import json
import os
import sys
import urllib.request

API = "https://api.github.com"


def get(url, token=None):
    req = urllib.request.Request(url, headers={"Accept": "application/vnd.github+json",
                                               "User-Agent": "channel-names-newest"})
    if token:
        req.add_header("Authorization", "Bearer " + token)
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode("utf-8"))


def version_tuple(tag):
    """1.1.10 sorts after 1.1.9. A tag that is not a version sorts below everything, so it can never win."""
    tail = tag.rsplit("-v", 1)[-1]
    out = []
    for part in tail.split("."):
        digits = "".join(c for c in part if c.isdigit())
        if not digits:
            return (0,)
        out.append(int(digits))
    return tuple(out)


def pick_newest(releases, product):
    prefix = product + "-android-v"
    live = [r for r in releases
            if r.get("tag_name", "").startswith(prefix) and not r.get("draft") and not r.get("prerelease")]
    if not live:
        return None
    return max(live, key=lambda r: (version_tuple(r["tag_name"]), r.get("published_at") or ""))


def pick_channel(repo, product, token):
    """Read the channel BY TAG, not off the newest page. It is an old release that never moves its date, so a
    list scan finds it only while it is still recent - and a check that cannot find the pointer it is checking
    answers COULD-NOT-RUN forever, which is the same silence this file exists to break."""
    want = product + "-channel"
    try:
        return get("%s/repos/%s/releases/tags/%s" % (API, repo, want), token)
    except Exception:
        return None


def verdict(newest, channel, feed):
    """The decision, with both values named. Returns (exit code, sentence)."""
    if newest is None:
        return 3, "COULD-NOT-RUN: no published <product>-android-v release was readable, so there is no newest build to compare against"
    if channel is None:
        return 3, "COULD-NOT-RUN: no %s release exists, so the file a phone reads was not found" % channel_tag(newest)
    if feed is None:
        return 3, "COULD-NOT-RUN: the channel release carries no readable update.json, so what a phone is told was not measured"
    ntag, ncode = newest["tag_name"], newest.get("versionCode")
    ctag, ccode = feed.get("tag_name"), feed.get("versionCode")
    if ncode is None:
        ncode = newest.get("_versionCode")
    if str(ctag) != str(ntag) or str(ccode) != str(ncode):
        return 1, ("FAIL: the newest published build is %s (versionCode %s) and the channel names %s (versionCode %s). "
                   "A phone reading the channel is told it is current and never offered %s."
                   % (ntag, ncode, ctag, ccode, ntag))
    url = feed.get("url") or ""
    assets = {a.get("name"): a.get("size") for a in newest.get("assets", [])}
    name = url.rsplit("/", 1)[-1]
    if not name or name not in assets:
        return 1, ("FAIL: the channel names %s, and the release %s does not carry a file by that name. "
                   "A phone would download a 404." % (name or "<no url>", ntag))
    if feed.get("size") is not None and int(feed["size"]) != int(assets[name]):
        return 1, ("FAIL: the channel says %s is %s bytes and the release carries %s bytes."
                   % (name, feed["size"], assets[name]))
    return 0, ("PASS: the channel names %s (versionCode %s), which is the newest published build, and the file it names is on that release at %s bytes"
               % (ntag, ncode, assets[name]))


def channel_tag(newest):
    return newest["tag_name"].split("-android-v")[0] + "-channel"


def version_code_of(releases, tag):
    """The versionCode a release states, read from its tag's own notes body when the API does not carry it."""
    for r in releases:
        if r.get("tag_name") == tag:
            body = r.get("body") or ""
            for line in body.splitlines():
                if "versionCode" in line:
                    digits = "".join(c for c in line.split("versionCode", 1)[1] if c.isdigit())
                    if digits:
                        return int(digits)
    return None


def self_test():
    ok = True

    def case(name, newest, channel, feed, want):
        nonlocal ok
        code, why = verdict(newest, channel, feed)
        good = code == want
        ok = ok and good
        print(("  ok   " if good else "  FAIL ") + name + " -> " + str(code) + " (wanted " + str(want) + ")")
        print("        " + why)

    rel = lambda tag, code, names: {"tag_name": tag, "draft": False, "prerelease": False,
                                    "published_at": "2026-12-29T10:00:00Z", "_versionCode": code,
                                    "assets": [{"name": n, "size": 100} for n in names]}
    chan = {"tag_name": "stash-channel"}
    newest = rel("stash-android-v1.1.7", 10107, ["STASH-1.1.7.apk"])
    case("channel names the newest build",
         newest, chan, {"tag_name": "stash-android-v1.1.7", "versionCode": 10107,
                        "url": "https://x/STASH-1.1.7.apk", "size": 100}, 0)
    case("THE 2026-12-29 CASE: 1.1.6 published, channel still names 1.1.5",
         rel("stash-android-v1.1.6", 10106, ["STASH-1.1.6.apk"]), chan,
         {"tag_name": "stash-android-v1.1.5", "versionCode": 10105,
          "url": "https://x/stash.apk", "size": 100}, 1)
    case("channel names a file the release does not carry",
         newest, chan, {"tag_name": "stash-android-v1.1.7", "versionCode": 10107,
                        "url": "https://x/stash.apk", "size": 100}, 1)
    case("channel names the right tag at the wrong size",
         newest, chan, {"tag_name": "stash-android-v1.1.7", "versionCode": 10107,
                        "url": "https://x/STASH-1.1.7.apk", "size": 99}, 1)
    case("no channel release at all", newest, None, None, 3)
    case("nothing published", None, chan, None, 3)
    print("self-test:", "passed" if ok else "FAILED")
    return 0 if ok else 1


def main(argv):
    repo, product, selftest = "aethongroup/aethon-desktop", "stash", False
    i = 0
    while i < len(argv):
        a = argv[i]
        if a == "--repo":
            repo = argv[i + 1]; i += 2
        elif a == "--product":
            product = argv[i + 1]; i += 2
        elif a == "--self-test":
            selftest = True; i += 1
        else:
            print("unknown argument: " + a, file=sys.stderr)
            return 3
    if selftest:
        return self_test()

    token = os.environ.get("GH_TOKEN") or os.environ.get("GITHUB_TOKEN")
    releases = []
    try:
        page = 1
        while page <= 4:
            chunk = get("%s/repos/%s/releases?per_page=100&page=%d" % (API, repo, page), token)
            if not chunk:
                break
            releases.extend(chunk)
            if len(chunk) < 100:
                break
            page += 1
    except Exception as e:
        print("COULD-NOT-RUN: the release list could not be read (%s), so nothing was compared" % e)
        return 3

    newest = pick_newest(releases, product)
    channel = pick_channel(repo, product, token)
    feed = None
    if channel is not None:
        asset = next((a for a in channel.get("assets", []) if a.get("name") == "update.json"), None)
        if asset is not None:
            try:
                feed = get(asset["browser_download_url"], None)
            except Exception as e:
                print("COULD-NOT-RUN: the channel's update.json could not be read (%s)" % e)
                return 3
    if newest is not None and newest.get("_versionCode") is None:
        newest["_versionCode"] = version_code_of(releases, newest["tag_name"])
        if newest["_versionCode"] is not None:
            newest["versionCode"] = newest["_versionCode"]
    code, why = verdict(newest, channel, feed)
    print(why)
    return code


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
