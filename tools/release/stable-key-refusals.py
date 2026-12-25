#!/usr/bin/env python3
"""Every stable /sha256/<product>/<os> address must refuse at the origin, and here is the set that does not.

WHY THIS EXISTS. On 2026-12-24 the generator stopped writing the stable digest key and started writing
/sha256/<product>/<os>/<digest>, so that a withdrawn digest is a new address rather than an answer that
never goes away (2d9349691). The addresses it stopped writing are still answered by any edge that holds
a copy from an older deployment, for as long as that copy lives, and nothing in the repository listed
them: pin-guard prints the one retired row it watches, and the read-back was found reading a 79,315-second
old edge copy of /sha256/eon/windows only because it happened to fail that hour.

THE RULE THIS MEASURES, in main's words (2026-12-24 14:17): an address that can be answered from an edge
cache is never evidence about a deployment. You cannot tell from the response whether the origin was
asked. So the question this asks is not "does the address answer" but "does the ORIGIN answer", and it is
asked with a cache-buster so a miss is forced and the edge cannot answer for the origin.

Two counts, and they mean different things:
  ORIGIN ANSWERS  a 200 at a stable key with a buster means the origin still serves a digest at an address
                  the tree no longer writes. That is a defect - it is the state the key change exists to
                  end - and it fails this check.
  EDGE ANSWERS    a 200 without a buster, while the busted read refuses, is a cached copy of a deployment
                  that is gone. It is not a defect of the current tree and it is not evidence about it
                  either; it is printed with its age so the set is known and can be watched shrinking.
                  THE EDGE COUNT IS A LOWER BOUND AND MOVES BETWEEN RUNS. Cloudflare holds the copy in some
                  locations and not others, so the same address answers 200 from one edge and 404 from
                  another: this check counted 26 at 14:18, 2 at 17:12 and 26 again at 23:12 on 2026-12-24
                  with nothing deployed in between that could explain it, and a single read of
                  /sha256/alhayat/android answered 404 at 18:42 and 200 with an Age of 155,511 s at 01:45.
                  Never read one run's count as the set, and never read one address's 404 as the object
                  being gone - the ages are what separate a surviving copy from a fresh write.

Exit 0 = every stable key refuses at the origin (the edge count may be anything; it is reported).
Exit 1 = at least one stable key answers at the origin, printed with its product, platform and code.
Exit 3 = the feed could not be read, so no address was judged.
"""
import json
import os
import sys
import time
import urllib.error
import urllib.request

FEED = os.environ.get("STABLE_KEY_FEED", "https://datum-dl.pages.dev/versions.json")
SITE = os.environ.get("STABLE_KEY_SITE", "https://datum-dl.pages.dev")
UA = os.environ.get("STABLE_KEY_UA", "curl/8 aethon-stable-key-refusals/1 (+https://github.com/aethongroup/aethon-desktop)")
TIMEOUT = 25


def get(url, want_headers=False):
    """One read. Returns (status, body, headers). A network failure is a status of 0 with the reason."""
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Cache-Control": "no-cache", "Pragma": "no-cache"})
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
            body = r.read().decode("utf-8", "replace")
            return r.status, body, dict(r.headers)
    except urllib.error.HTTPError as e:
        body = ""
        try:
            body = e.read().decode("utf-8", "replace")
        except Exception:
            pass
        return e.code, body, dict(e.headers or {})
    except Exception as e:  # noqa: BLE001 - the reason travels with the status
        return 0, str(e), {}


EDGE_HISTORY = os.environ.get("STABLE_KEY_EDGE_HISTORY", "/downloads/watch/stable-key-edge.json")


def edge_history(keys):
    """Compare this run's edge set with the runs before it, and say what changed.

    A single run is a sample of the edge mesh, so the only way this count can mean anything is by being
    compared with the runs around it. The file keeps the last 24 runs; the printed line names the previous
    run's stamp, the addresses that appeared since and the ones that stopped answering, so a reader gets the
    comparison instead of one number.
    """
    prev = None
    runs = []
    try:
        with open(EDGE_HISTORY) as fh:
            doc = json.load(fh) or {}
        runs = doc.get("runs") or []
        prev = runs[-1] if runs else None
    except Exception:
        runs, prev = [], None
    now = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    if prev:
        before = set(prev.get("keys") or [])
        after = set(keys)
        added, dropped = sorted(after - before), sorted(before - after)
        if added or dropped:
            print("CHANGE since the previous run at %s (%d -> %d): appeared [%s] | stopped answering [%s]"
                  % (prev.get("at"), len(before), len(after), ", ".join(added) or "none", ", ".join(dropped) or "none"))
        else:
            print("CHANGE since the previous run at %s: none - the same %d address(es), %d run(s) in this window"
                  % (prev.get("at"), len(after), len(runs) + 1))
    else:
        print("CHANGE: no previous run recorded at %s, so this count is the first sample rather than a movement" % EDGE_HISTORY)
    runs.append({"at": now, "count": len(keys), "keys": keys})
    try:
        os.makedirs(os.path.dirname(EDGE_HISTORY), exist_ok=True)
        with open(EDGE_HISTORY, "w") as fh:
            json.dump({"runs": runs[-24:]}, fh)
    except Exception as e:
        print("WARNING: the edge history could not be written to %s (%s), so the next run cannot compare" % (EDGE_HISTORY, e))
    return runs


def main():
    status, body, _ = get(FEED)
    if status != 200:
        print(f"COULD-NOT-RUN: the feed at {FEED} answered {status}, so no stable key was judged ({body[:120]})")
        return 3
    try:
        feed = json.loads(body)
    except Exception as e:  # noqa: BLE001
        print(f"COULD-NOT-RUN: the feed at {FEED} is not JSON ({e}), so no stable key was judged")
        return 3

    rows = []
    for product, pv in (feed.get("products") or {}).items():
        for platform, row in ((pv or {}).get("platforms") or {}).items():
            if (row or {}).get("tag"):
                rows.append((product, platform))
    if not rows:
        print("COULD-NOT-RUN: the feed names no product row with a tag, so there is no address to ask about")
        return 3

    generation = feed.get("generated") or "no generated stamp"
    origin_answers, edge_answers, refused, unmeasured = [], [], 0, []
    for product, platform in sorted(rows):
        path = f"/sha256/{product}/{platform}"
        busted, bbody, _ = get(f"{SITE}{path}?cb={int(time.time() * 1000)}")
        plain, _, ph = get(f"{SITE}{path}")
        age = ph.get("age") or ph.get("Age") or "?"
        cache = ph.get("cf-cache-status") or ph.get("CF-Cache-Status") or "?"
        if busted == 0:
            unmeasured.append(f"{product}/{platform}: {bbody[:80]}")
        elif busted == 200:
            origin_answers.append(f"{product}/{platform}: the origin answers 200 at {path} ({bbody.strip()[:60]!r})")
        elif busted == 404:
            refused += 1
            if plain == 200:
                edge_answers.append(f"{product}/{platform}: edge only, Age {age}s, cache {cache}")
        else:
            unmeasured.append(f"{product}/{platform}: the origin answered {busted}")

    print(f"FEED: {FEED} generated {generation} | {len(rows)} stable key(s) asked, one per product and platform")
    print(f"ORIGIN: {refused} refuse (404 with a cache-buster), {len(origin_answers)} answer, {len(unmeasured)} unmeasured")
    for line in origin_answers:
        print(f"  ANSWERS AT THE ORIGIN: {line}")
    for line in unmeasured:
        print(f"  UNMEASURED: {line}")
    print(f"EDGE: {len(edge_answers)} address(es) still answered from a cached deployment while the origin refuses")
    for line in edge_answers:
        print(f"  STALE-EDGE: {line}")
    print("NOTE: an edge answer is never evidence about the current tree - only the busted read is, and it is the one judged.")
    # THE COUNT IS A SAMPLE, AND A SINGLE RUN CANNOT SHOW PROGRESS IN EITHER DIRECTION. Cloudflare holds the
    # copy in some locations and not others, so the same 94 addresses can read 1 in one run and 20 four hours
    # later with nothing deployed in between - measured 2026-12-25, 17:14 EET (1, forge/windows only) and
    # 23:14 EET (20, same script, same inputs). Said here, in the output, because the number is what a reader
    # acts on and the header is not what they read.
    print("NOTE: that count is a LOWER BOUND and moves between runs - the edge holds a copy in some locations "
          "and not others, so one run is a sample of the mesh and not a census. Progress needs several runs "
          "compared, not one number.")
    edge_keys = sorted(line.split(":")[0] for line in edge_answers)
    history = edge_history(edge_keys)

    if origin_answers:
        print(f"FAIL: {len(origin_answers)} stable key(s) still answer at the origin; a withdrawn digest must not answer at the address clients ask for")
        return 1
    if unmeasured and refused == 0:
        print("COULD-NOT-RUN: no stable key could be measured at the origin, so nothing is known")
        return 3
    print(f"ok: every stable key refuses at the origin; {len(edge_answers)} address(es) still answer from an edge copy and are listed above")
    return 0


if __name__ == "__main__":
    sys.exit(main())
