#!/usr/bin/env python3
"""Guard the Android route a person actually gets.

Rebuilt 2026-12-16 after the sandbox reset took the /downloads copy with it. The pins it read lived
only in /downloads/watch/pins.json and are gone; this file is the durable home from now on.

Two kinds of pin, and they mean different things:

  mode "capture"  the pin is the build a screenshot set was taken from. A newer published build is a
                  NOTICE, printed once and then remembered in the state file. An ERROR is the route no
                  longer serving the pinned build while claiming to, the same tag serving different
                  bytes, or an unreadable sidecar.
  mode "newest"   the pin means "the newest published Android build" and is read from the feed every
                  run. An ERROR is the route and the feed disagreeing in tag or in bytes, or a feed
                  that cannot be read.

The route is read because that is what a person gets; the feed is the second opinion.

Exit 0 quiet, 0 with a one-line notice not reported before, 1 an error, 3 the source was unreadable.
A 429 or a 1027 is a quota answer, not a moved build.
"""
import json
import os
import sys
import time
import urllib.error
import urllib.request

HOST = "https://datum-dl.pages.dev"
PINS = os.environ.get("PIN_GUARD_PINS", os.path.join(os.path.dirname(os.path.abspath(__file__)), "android-pins.json"))
STATE = os.environ.get("PIN_GUARD_STATE", "/downloads/watch/pin-guard.state.json")


def _sweep():
    """tools/release/route-sweep.py, loaded by path (the file name carries a hyphen)."""
    import importlib.util
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "route-sweep.py")
    spec = importlib.util.spec_from_file_location("route_sweep", path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


SWEEP = _sweep()
ANSWERS = SWEEP.Counter()


def get(url, as_json=True):
    # THE ROUTES THIS GUARD READS ARE ALSO READ BY page-version-check AND route-freshness. route-freshness
    # owns the sweep; a fresh answer here is read from it and its age travels with the verdict, so the same
    # route is asked once a window rather than once per check. A 429 or a timeout is never recorded.
    cached, age = SWEEP.read(url)
    if cached is not None:
        ANSWERS.note_reuse(age)
        if as_json:
            try:
                return json.loads(cached) if isinstance(cached, str) else cached
            except Exception:
                return None
        return cached
    req = urllib.request.Request("%s?cb=%d" % (url, int(time.time())) if "?" not in url else url,
                                 headers={"User-Agent": "aethon-pin-guard", "Cache-Control": "no-cache"})
    with urllib.request.urlopen(req, timeout=45) as r:
        body = r.read().decode("utf-8", "replace")
    ANSWERS.note_fetch()
    SWEEP.record(url, body)
    if as_json:
        try:
            return json.loads(body)
        except Exception:
            return None
    return body


def load_state():
    try:
        with open(STATE) as fh:
            return json.load(fh) or {}
    except Exception:
        return {}


def save_state(state):
    try:
        os.makedirs(os.path.dirname(STATE), exist_ok=True)
        with open(STATE, "w") as fh:
            json.dump(state, fh, indent=2)
    except Exception:
        pass


def judge(product, pin, row, ver, side, state):
    """One product's verdict: (error or None, notice or None, state key set or None).

    Extracted from main() so the rules can be driven by planted cases - a guard whose only ever-green run
    is the one nobody can re-run is not a guard. The order of the checks is the order of the messages, so a
    report still names the first thing that is wrong rather than the last.
    """
    if not row:
        return "%s/android: the feed names no Android build" % product, None, None
    if ver is None:
        return "%s/android: /version did not answer with a document" % product, None, None
    if side is None:
        return "%s/android: the sidecar could not be read" % product, None, None
    r_tag = (ver or {}).get("tag") or ""
    r_sha = ((ver or {}).get("sha256") or "").lower()
    f_tag = row.get("tag") or ""
    f_sha = (row.get("sha256") or "").lower()
    mode = (pin or {}).get("mode") or "newest"
    p_tag = (pin or {}).get("tag") or ""
    side_digest, side_file = "", ""
    parts = side.split()
    if parts:
        side_digest = parts[0].lower()
        side_file = parts[1].lstrip("*") if len(parts) > 1 else ""
    if side_file and row.get("file") and side_file != row.get("file"):
        return ("%s/android: the sidecar names %s, the feed row names %s"
                % (product, side_file, row.get("file"))), None, None
    if not r_tag or not r_sha:
        return ("%s/android: the route did not name a tag and a digest (version=%r sha=%r)"
                % (product, r_tag, r_sha)), None, None
    if side_digest and f_sha and side_digest != f_sha:
        return ("%s/android: the sidecar says %s, the feed row says %s"
                % (product, side_digest[:16], f_sha[:16])), None, None
    if mode == "capture":
        if not p_tag:
            return ("%s/android: a capture pin with no tag recorded - it cannot say what it guards"
                    % product), None, None
        if r_tag != p_tag:
            return ("%s/android: the route serves %s, the pin is %s - the build the capture was taken"
                    " from is no longer what a person gets" % (product, r_tag, p_tag)), None, None
        if pin.get("sha256") and r_sha != (pin.get("sha256") or "").lower():
            return ("%s/android: %s serves different bytes than the pin (%s vs %s)"
                    % (product, r_tag, r_sha[:16], (pin.get("sha256") or "")[:16])), None, None
        if f_tag and f_tag != p_tag:
            key = "%s@%s" % (product, f_tag)
            if not state.get(key):
                return None, ("%s/android: the capture pin is %s and %s is published (route still serves"
                              " the pin)" % (product, p_tag, f_tag)), key
    else:
        if r_tag != f_tag:
            return ("%s/android: the route serves %s, the feed names %s"
                    % (product, r_tag, f_tag)), None, None
        if r_sha != f_sha:
            return ("%s/android: %s serves different bytes than the feed row (%s vs %s)"
                    % (product, r_tag, r_sha[:16], f_sha[:16])), None, None
    return None, None, None


def selftest():
    """Every rule driven by a planted case, including the two that are silent when right."""
    row = {"tag": "p-v1.0.0", "sha256": "a" * 64, "file": "P-1.0.0.apk"}
    ver = {"tag": "p-v1.0.0", "sha256": "a" * 64}
    side = "%s  P-1.0.0.apk" % ("a" * 64)
    bad = 0

    def expect(name, want_err, want_notice, got):
        nonlocal bad
        err, notice, key = got
        if (bool(err) != want_err) or (bool(notice) != want_notice):
            print("FAIL selftest: %s -> err=%r notice=%r" % (name, err, notice))
            bad += 1
        return key

    expect("newest, route and feed agree", False, False, judge("p", {"mode": "newest"}, row, ver, side, {}))
    expect("newest, route serves another tag", True, False,
           judge("p", {"mode": "newest"}, row, {"tag": "p-v0.9.0", "sha256": "a" * 64}, side, {}))
    expect("newest, same tag different bytes", True, False,
           judge("p", {"mode": "newest"}, row, {"tag": "p-v1.0.0", "sha256": "b" * 64}, side, {}))
    expect("sidecar names another file", True, False,
           judge("p", {"mode": "newest"}, row, ver, "%s  OTHER.apk" % ("a" * 64), {}))
    expect("sidecar disagrees with the feed digest", True, False,
           judge("p", {"mode": "newest"}, row, ver, "%s  P-1.0.0.apk" % ("b" * 64), {}))
    expect("route names no tag", True, False,
           judge("p", {"mode": "newest"}, row, {"tag": "", "sha256": "a" * 64}, side, {}))
    expect("no android row in the feed", True, False, judge("p", {"mode": "newest"}, {}, ver, side, {}))
    expect("/version did not answer", True, False, judge("p", {"mode": "newest"}, row, None, side, {}))
    expect("capture pin, route moved off the pin", True, False,
           judge("p", {"mode": "capture", "tag": "p-v1.0.0"}, row,
                 {"tag": "p-v1.1.0", "sha256": "a" * 64}, side, {}))
    expect("capture pin, same tag different bytes", True, False,
           judge("p", {"mode": "capture", "tag": "p-v1.0.0", "sha256": "c" * 64}, row, ver, side, {}))
    expect("capture pin with no tag recorded", True, False,
           judge("p", {"mode": "capture"}, row, ver, side, {}))
    key = expect("capture pin, a newer build published", False, True,
                 judge("p", {"mode": "capture", "tag": "p-v0.9.0"}, row,
                       {"tag": "p-v0.9.0", "sha256": "a" * 64}, "%s  P-1.0.0.apk" % ("a" * 64), {}))
    expect("capture pin, the same newer build on the next run", False, False,
           judge("p", {"mode": "capture", "tag": "p-v0.9.0"}, row,
                 {"tag": "p-v0.9.0", "sha256": "a" * 64}, "%s  P-1.0.0.apk" % ("a" * 64), {key: True}))
    if bad:
        return 1
    print("SELFTEST OK: 13 planted cases - the clean case stays quiet; a moved tag, a same-tag byte change, a"
          " sidecar naming another file, a sidecar disagreeing with the feed, a route with no tag, a missing"
          " feed row, a silent /version and all three capture-pin failures each fire; and a capture notice"
          " prints once and not again")
    return 0


def main():
    if "--selftest" in sys.argv[1:]:
        return selftest()
    try:
        with open(PINS) as fh:
            doc = json.load(fh) or {}
    except Exception as e:
        print("COULD-NOT-RUN: no pins file at %s (%s)" % (PINS, e))
        return 3
    pins = doc.get("pins") or {}
    if not pins:
        print("COULD-NOT-RUN: %s lists no pins" % PINS)
        return 3
    try:
        feed = get(HOST + "/versions.json")
    except Exception as e:
        print("COULD-NOT-RUN: the feed could not be read: %s" % e)
        return 3
    if not isinstance(feed, dict) or not feed.get("generated"):
        print("COULD-NOT-RUN: the feed answered without a stamp")
        return 3
    print("SOURCE: versions.json generated %s" % feed["generated"])
    answers_line = ANSWERS.line()
    if answers_line:
        print(answers_line)

    state = load_state()
    errors, notices = [], []
    for product, pin in sorted(pins.items()):
        row = ((feed.get("products") or {}).get(product) or {}).get("platforms", {}).get("android") or {}
        if not row:
            errors.append("%s/android: the feed names no Android build" % product)
            continue
        try:
            ver = get("%s/version/%s/android" % (HOST, product))
        except Exception as e:
            errors.append("%s/android: /version could not be read: %s" % (product, e))
            continue
        try:
            side = get("%s/sha256/%s/android" % (HOST, product), as_json=False).strip()
        except Exception as e:
            errors.append("%s/android: the sidecar could not be read: %s" % (product, e))
            continue
        err, notice, key = judge(product, pin, row, ver, side, state)
        if err:
            errors.append(err)
            continue
        if notice:
            notices.append(notice)
            if key:
                state[key] = True
    save_state(state)
    for n in notices:
        print("NOTICE: " + n)
    for e in errors:
        print("FAIL: " + e)
    if errors:
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
