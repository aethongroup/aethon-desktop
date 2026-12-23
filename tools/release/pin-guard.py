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


def feed_predates_build(ver, feed):
    """Is the feed's own generation older than the build the route serves?

    Measured 2026-12-22 19:21: this guard compared a route answer read at ~16:58 (alhayat-room 1.5.77,
    published 16:54:42Z) against a feed body from the shared sweep generated 16:35:59.312Z, and reported
    "the sidecar names AlHayat-Room-1.5.77.apk, the feed row names AlHayat-Room-1.5.76.apk" - a drift
    between two sources of different vintages, not between the route and the feed. A feed generated before a
    build published cannot have a row for it, so that comparison is not evidence either way.
    """
    pub = str((ver or {}).get("published") or "")
    gen = str((feed or {}).get("generated") or "")
    return bool(pub and gen and pub > gen)


def route_predates_feed(ver, vintage, feed):
    """Did this route answer come from before the feed generation it is being judged against?

    Measured 2026-12-23 04:26, on main's question about this guard: it passed at 03:24 EET and failed at
    04:24 EET while the route document carried the same generation stamp in both reads. The 03:24 pass was
    real - it compared a route answer read at ~00:57Z, and the alhayat/android row was still correct then -
    but it had been handed that answer by the shared sweep, which keeps a route for up to 45 minutes, and a
    worker deploy inside that window changes the route without this guard looking. That is a blind window,
    not an intermittent check, and the fix is the same vintage rule in the other direction: if the route
    answer's own stamp is older than the feed's generation, it was read before this generation existed, so
    read it again rather than judging a row with it.
    """
    stamp = str((vintage or {}).get("stamp") or "")
    gen = str((feed or {}).get("generated") or "")
    return bool(stamp and gen and stamp < gen)


def get(url, as_json=True, fresh=False, vintage_out=None):
    # THE ROUTES THIS GUARD READS ARE ALSO READ BY page-version-check AND route-freshness. route-freshness
    # owns the sweep; a fresh answer here is read from it and its age travels with the verdict, so the same
    # route is asked once a window rather than once per check. A 429 or a timeout is never recorded.
    cached, age, vintage = (None, None, None) if fresh else SWEEP.read(url)
    if cached is not None:
        ANSWERS.note_reuse(age, vintage)
        if vintage_out is not None:
            vintage_out.update(vintage or {})
        if as_json:
            try:
                return json.loads(cached) if isinstance(cached, str) else cached
            except Exception:
                return None
        return cached
    body = _read_url(url)
    ANSWERS.note_fetch()
    SWEEP.record(url, body)
    if as_json:
        try:
            return json.loads(body)
        except Exception:
            return None
    return body


def _read_url(url, bust=True):
    """One text read, and a cache-buster that is not allowed to change the answer.

    A CACHE-BUSTER MUST NOT TURN A DOCUMENT INTO NOTHING. Measured 2026-12-23 on the live host:
    /sha256/alhayat/android answers 200 with the digest, and the same path with any query string answers 404.
    A reader that always appends ?cb= therefore saw nothing for a document that was there - and on a retired
    row "nothing" is the answer the rule wants, so the check passed while the digest was still being served.
    A 404 on the busted URL is retried once without the query, and that answer is the answer.
    """
    headers = {"User-Agent": "aethon-pin-guard", "Cache-Control": "no-cache"}
    busted = "%s?cb=%d" % (url, int(time.time())) if (bust and "?" not in url) else url
    try:
        with urllib.request.urlopen(urllib.request.Request(busted, headers=headers), timeout=45) as r:
            return r.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        if e.code != 404 or busted == url:
            raise
        with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=45) as r:
            return r.read().decode("utf-8", "replace")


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


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def door_target(url):
    """/dl/<product>/<platform> must answer 302 to the successor, so read the status and the Location.

    A retired product keeps its click path - that is the user's own retirement instruction of 2026-12-19 -
    so the door is the one document that still points at a file, and it must point at the SUCCESSOR's file.
    """
    opener = urllib.request.build_opener(_NoRedirect)
    req = urllib.request.Request(url, headers={"User-Agent": "aethon-pin-guard", "Cache-Control": "no-cache"})
    try:
        with opener.open(req, timeout=30) as r:
            return r.status, r.headers.get("Location") or ""
    except urllib.error.HTTPError as e:
        return e.code, e.headers.get("Location") or "" if e.headers else ""
    except Exception as e:
        return None, str(e)


def judge(product, pin, row, ver, side, state, retired_of=None, door=None):
    """One product's verdict: (error or None, notice or None, state key set or None).

    Extracted from main() so the rules can be driven by planted cases - a guard whose only ever-green run
    is the one nobody can re-run is not a guard. The order of the checks is the order of the messages, so a
    report still names the first thing that is wrong rather than the last.
    """
    # A RETIRED PRODUCT'S THREE DOCUMENTS MUST BE UNABLE TO DISAGREE. main's decision, 2026-12-23 04:28:
    # /dl keeps its 302 to the successor (that is the user's retirement instruction, and the thing a person
    # clicks); /version answers retired, names the successor, and carries no file, size, digest or url; and
    # /sha256 answers nothing, because a retired product owns no file. The row that produced this rule carried
    # version 2.7.14 with the successor's 1.5.141 file and digest, while the sidecar still answered the old
    # 2.7.14 digest - a hybrid that cannot be read without an exception.
    if retired_of:
        if ver is None:
            return "%s/android: /version did not answer with a document" % product, None, None
        if side is None:
            # A REFUSAL IS NOT AN EMPTY ANSWER. On 2026-12-23 this check passed a retired row whose /sha256
            # still served the old 2.7.14 digest, because the read that would have seen it was refused and
            # the refusal was read as "answers nothing" - which is exactly what the rule asks for. The
            # unreadable state has to travel as unmeasured, or the one document that cannot disagree with
            # itself is the one nobody looked at.
            return ("UNMEASURED: %s/android: retired of %s, and /sha256 could not be read, so whether it"
                    " answers nothing was not measured" % (product, retired_of)), None, None
        state_v = str((ver or {}).get("state") or "")
        carried = [f for f in ("file", "size", "sha256", "url") if (ver or {}).get(f)]
        named = str((ver or {}).get("retired_of") or (ver or {}).get("successor") or "")
        problems = []
        if state_v != "retired":
            problems.append("/version answers state %r, not retired" % state_v)
        if carried:
            problems.append("/version still carries %s" % ", ".join(
                "%s %r" % (f, (ver or {}).get(f)) for f in carried))
        if named != retired_of:
            problems.append("/version names the successor %r, not %r" % (named or "", retired_of))
        if side and side.strip():
            problems.append("/sha256 still answers %r for a product that owns no file" % side.split()[0])
        if door is not None:
            d_status, d_loc = door
            if d_status != 302:
                problems.append("/dl answered %r instead of a 302 to the successor" % (d_status,))
            elif retired_of and retired_of not in (d_loc or ""):
                problems.append("/dl answers 302 to %r, which does not name the successor %r"
                                % ((d_loc or "")[:80], retired_of))
        if problems:
            return "%s/android: retired of %s, but %s" % (product, retired_of, "; ".join(problems)), None, None
        return None, None, None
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
    # THE FALSE RED OF 2026-12-22 19:21, on its own stamps: a route answer from after the build published
    # against a feed generated before it. The rule must fire, and it must not fire on the ordinary case.
    if not feed_predates_build({"published": "2026-12-22T16:54:42Z"}, {"generated": "2026-12-22T16:35:59.312Z"}):
        print("FAIL selftest: a feed generated before the build published was not recognised as too old")
        bad += 1
    if feed_predates_build({"published": "2026-12-22T16:54:42Z"}, {"generated": "2026-12-22T16:57:59.344Z"}):
        print("FAIL selftest: a feed generated after the build published was called too old")
        bad += 1
    if feed_predates_build({"tag": "p-v1.0.0"}, {"generated": "2026-12-22T16:57:59.344Z"}):
        print("FAIL selftest: a route answer with no published stamp was called older than the feed")
        bad += 1
    # THE BLIND WINDOW OF 2026-12-23, on its own stamps: a route answer carrying the 01:22:38.735Z generation
    # judged against a feed generated at 02:16:33.165Z must be read again; the same answer against its own
    # generation must not, and an answer with no stamp at all is not evidence of being older.
    if not route_predates_feed({}, {"stamp": "2026-12-23T01:22:38.735Z"}, {"generated": "2026-12-23T02:16:33.165Z"}):
        print("FAIL selftest: a route answer older than the feed generation was not recognised")
        bad += 1
    if route_predates_feed({}, {"stamp": "2026-12-23T02:16:33.165Z"}, {"generated": "2026-12-23T02:16:33.165Z"}):
        print("FAIL selftest: a route answer from this generation was called older")
        bad += 1
    if route_predates_feed({}, {}, {"generated": "2026-12-23T02:16:33.165Z"}):
        print("FAIL selftest: a route answer with no stamp was called older than the feed")
        bad += 1
    # THE RETIRED SHAPE, both ways: the correct three documents pass, and a retired row that carries a file
    # again fails - that is the object this rule exists to make impossible.
    good_ver = {"state": "retired", "retired_of": "room"}
    ok_retired = judge("p", {"mode": "newest"}, {}, good_ver, "", {}, retired_of="room",
                       door=(302, "https://x/releases/download/room-android-v9/Room.apk"))
    if ok_retired[0]:
        print("FAIL selftest: the correct retired shape was refused: %r" % (ok_retired[0],))
        bad += 1
    hybrid = {"state": "build", "retired_of": "room", "version": "2.7.14", "tag": "p-android-v2.7.14",
              "file": "Room-1.5.141.apk", "size": 3219069, "sha256": "b" * 64}
    bad_retired = judge("p", {"mode": "newest"}, {}, hybrid, "a" * 64 + " Old.apk", {}, retired_of="room",
                        door=(302, "https://x/releases/download/room-android-v9/Room.apk"))
    if not bad_retired[0] or "retired of room" not in bad_retired[0]:
        print("FAIL selftest: a retired row carrying a file and a sidecar digest was not refused: %r"
              % (bad_retired[0],))
        bad += 1
    door_bad = judge("p", {"mode": "newest"}, {}, good_ver, "", {}, retired_of="room", door=(200, ""))
    if not door_bad[0]:
        print("FAIL selftest: a retired product whose door did not 302 to the successor was not refused")
        bad += 1
    # A SIDECAR THAT COULD NOT BE READ IS NOT A SIDECAR THAT ANSWERS NOTHING. Measured on 2026-12-23: the
    # retired alhayat row passed this guard while /sha256 still served the old 2.7.14 digest, because the
    # read was refused (the cache-buster 404s on that path) and the refusal was recorded as an empty answer,
    # which is the shape the rule asks for. The three states have to stay three.
    unread_side = judge("p", {"mode": "newest"}, {}, good_ver, None, {}, retired_of="room",
                        door=(302, "https://x/releases/download/room-android-v9/Room.apk"))
    if not unread_side[0] or not unread_side[0].startswith("UNMEASURED: "):
        print("FAIL selftest: an unreadable sidecar on a retired row was not unmeasured: %r" % (unread_side[0],))
        bad += 1
    served_side = judge("p", {"mode": "newest"}, {}, good_ver, "%s  Old.apk" % ("a" * 64), {},
                        retired_of="room", door=(302, "https://x/releases/download/room-android-v9/Room.apk"))
    if not served_side[0] or "/sha256 still answers" not in served_side[0]:
        print("FAIL selftest: a retired row whose /sha256 still answers was not refused: %r" % (served_side[0],))
        bad += 1
    # THE CACHE-BUSTER, on a host that refuses a query string: the same 404 the live /sha256 path answers to
    # any ?cb= must not become "nothing" - the bare URL is asked again and its answer stands.
    import http.server
    import socketserver
    import threading

    class Q(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            if "?" in self.path:
                self.send_response(404)
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
            body = b"%s  Room.apk\n" % (b"a" * 64)
            self.send_response(200)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *a):
            pass

    srv = socketserver.TCPServer(("127.0.0.1", 0), Q)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    try:
        got = _read_url("http://127.0.0.1:%d/sha256/p/android" % srv.server_address[1])
        if not got.startswith("a" * 64):
            print("FAIL selftest: a query-refusing host read as %r instead of the bare answer" % (got[:40],))
            bad += 1
    finally:
        srv.shutdown()
    if bad:
        return 1
    print("SELFTEST OK: 16 planted cases - the clean case stays quiet; a moved tag, a same-tag byte change, a"
          " sidecar naming another file, a sidecar disagreeing with the feed, a route with no tag, a missing"
          " feed row, a silent /version and all three capture-pin failures each fire; a capture notice"
          " prints once and not again; a feed generated before the build published is not read as drift; and a"
          " route answer older than the feed generation is read again rather than judged; and a retired row"
          " passes only when its three documents cannot disagree")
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
    errors, notices, unmeasured = [], [], []
    for product, pin in sorted(pins.items()):
        prod_doc = (feed.get("products") or {}).get(product) or {}
        retired_of = prod_doc.get("retired_of") or ""
        row = (prod_doc.get("platforms") or {}).get("android") or {}
        if retired_of:
            # A retired row is judged by its own shape, and the door is read because it is the one document
            # that still points at a file.
            vintage = {}
            try:
                ver = get("%s/version/%s/android" % (HOST, product), vintage_out=vintage)
            except Exception as e:
                ver = None
                print("COULD-NOT-MEASURE: %s/android: /version could not be read (%s)" % (product, e))
            side = None
            try:
                side = get("%s/sha256/%s/android" % (HOST, product), as_json=False).strip()
            except Exception:
                side = None
            door = door_target("%s/dl/%s/android" % (HOST, product))
            err, notice, key = judge(product, pin, row, ver, side, state, retired_of=retired_of, door=door)
            if err and err.startswith("UNMEASURED: "):
                unmeasured.append(err[len("UNMEASURED: "):])
            elif err:
                errors.append(err)
            continue
        if not row:
            errors.append("%s/android: the feed names no Android build" % product)
            continue
        vintage = {}
        try:
            ver = get("%s/version/%s/android" % (HOST, product), vintage_out=vintage)
        except Exception as e:
            errors.append("%s/android: /version could not be read: %s" % (product, e))
            continue
        try:
            side = get("%s/sha256/%s/android" % (HOST, product), as_json=False).strip()
        except Exception as e:
            errors.append("%s/android: the sidecar could not be read: %s" % (product, e))
            continue
        # A ROUTE ANSWER READ BEFORE THIS GENERATION EXISTED IS NOT THIS GENERATION'S ROUTE. The sweep keeps
        # one for up to 45 minutes so three checks share a read; a worker deploy inside that window changes
        # the route and this guard would judge the old one. Read it again when the stamp says so.
        if route_predates_feed(ver, vintage, feed):
            print("%s/android: the route answer in hand carries %s, older than the feed's generation %s, so it"
                  " was read before this generation - reading the route again"
                  % (product, (vintage or {}).get("stamp"), feed.get("generated")))
            try:
                vintage = {}
                ver = get("%s/version/%s/android" % (HOST, product), fresh=True, vintage_out=vintage)
            except Exception as e:
                print("COULD-NOT-MEASURE: %s/android: the route could not be read again (%s)" % (product, e))
        if feed_predates_build(ver, feed):
            print("%s/android: the feed this run read was generated %s, before this build published %s, so its"
                  " row cannot speak about it - reading the feed again" % (product, feed.get("generated"),
                                                                           ver.get("published")))
            try:
                again = get(HOST + "/versions.json", fresh=True)
                if isinstance(again, dict) and again.get("generated"):
                    feed = again
                    row = ((feed.get("products") or {}).get(product) or {}).get("platforms", {}).get("android") or {}
                    print("SOURCE (re-read): versions.json generated %s" % feed["generated"])
            except Exception as e:
                print("COULD-NOT-MEASURE: %s/android: the feed could not be read again (%s)" % (product, e))
            if feed_predates_build(ver, feed):
                unmeasured.append("%s/android: the route serves a build published %s, after the feed's"
                                  " generation %s, so the feed row cannot speak about it - this run does not"
                                  " call it drift" % (product, ver.get("published"), feed.get("generated")))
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
    for u in unmeasured:
        print("COULD-NOT-MEASURE: " + u)
    for e in errors:
        print("FAIL: " + e)
    if errors:
        return 1
    if unmeasured:
        return 3
    return 0


if __name__ == "__main__":
    sys.exit(main())
