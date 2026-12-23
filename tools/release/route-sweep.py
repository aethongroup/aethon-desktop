"""One pass over the download routes an hour, shared by the three checks that used to each take their own.

WHY THIS EXISTS. page-version-check, pin-guard and route-freshness all ask the same host about the same
/version routes, on their own clocks - two of them every thirty minutes, one every hour. Measured
2026-12-22 16:02 EET: a page pass got 85 answers of 429 with a non-JSON body, and the honest verdict was
"unmeasured", not "the page is stale". Whether that was this box or the edge, three passes an hour over
every route is the same question asked three times for no extra information.

SO: page-version-check owns the sweep - it is the one that walks every advertised product's version
document - and pin-guard, which asks the same host about the same products, reads its answers instead of
asking again. (route-freshness reads no /version routes at all: its sources are the feed and the release
lists, so it is not the owner here.) Every tool that reads a /version path records what it read here, and
every tool reads a fresh answer from here before it asks the network. The first tool to run in a window
pays for the routes; the others get the same answers and SAY SO - the age of the answers is printed with
each verdict, because a check that quietly grades a 40-minute-old answer as if it had just looked is the
failure this file would otherwise introduce.

A FAILED read is never recorded. A 429, a 404 or a timeout is a fact about the moment it happened, and
serving it to the next tool as though it were an answer would turn one bad minute into three red checks.

The file is deliberately plain JSON at a fixed path, readable with `cat`, so anyone can see what the
sweep holds and when it was taken.
"""
import hashlib
import json
import os
import time

SWEEP_PATH = os.environ.get("ROUTE_SWEEP", "/downloads/watch/route-sweep.json")
TTL_SECONDS = int(os.environ.get("ROUTE_SWEEP_TTL_SECONDS", str(45 * 60)))


def _load():
    try:
        with open(SWEEP_PATH, encoding="utf-8") as fh:
            doc = json.load(fh)
        return doc if isinstance(doc, dict) and isinstance(doc.get("answers"), dict) else {"answers": {}}
    except Exception:
        return {"answers": {}}


def _save(doc):
    try:
        os.makedirs(os.path.dirname(SWEEP_PATH), exist_ok=True)
        tmp = SWEEP_PATH + ".tmp"
        with open(tmp, "w", encoding="utf-8") as fh:
            json.dump(doc, fh)
        os.replace(tmp, SWEEP_PATH)
    except Exception:
        pass


def _key(url):
    """The path is the question; the query is not.

    Two of the three checks add a `?cb=<timestamp>` cache-buster so the edge cannot serve them a stale
    object, and keying the sweep on the full URL made every run a miss - the file grew an entry per run
    and nothing was ever reused. Measured 2026-12-22: three answers stored, three fetches, zero hits.
    The key is the URL without its query string, so a cache-buster changes nothing and a different path
    is still a different answer.
    """
    return url.split("#", 1)[0].split("?", 1)[0]


STAMP_FIELDS = ("generated", "published", "checkedAt", "built_at")


def _vintage(payload):
    """What the document itself says about when it is from: (stamp, field name) or (None, None).

    THE SWEEP HANDS OUT A VINTAGE WITH EVERY ANSWER. On 2026-12-22 19:21 pin-guard read a route answer from
    this file (alhayat-room 1.5.77, published 16:54:42Z) and the feed body from the same file (generated
    16:35:59.312Z) and reported drift between two sources of different vintages. The guard was fixed to
    notice; this is the source of the problem - an answer handed out with no date on it invites exactly that
    comparison, and every consumer was one line away from it.
    """
    if not isinstance(payload, str):
        return None, None
    try:
        doc = json.loads(payload)
    except Exception:
        return None, None
    if not isinstance(doc, dict):
        return None, None
    for field in STAMP_FIELDS:
        v = doc.get(field)
        if isinstance(v, str) and v:
            return v, field
    return None, None


def body_digest(payload):
    return hashlib.sha256(str(payload).encode("utf-8", "replace")).hexdigest()


def moved_under_stamp(url):
    """The last time this URL answered with the SAME document stamp but DIFFERENT bytes, or None.

    Measured 2026-12-23 04:24-04:26: the feed answered sha256 29a5040ab4a31f13... at generation
    2026-12-23T02:16:33.165Z, and two minutes later the same generation stamp carried be02a7ed0921b1a4...
    A document that changes without changing its stamp makes every vintage comparison against it unanchored -
    the stamp is what a consumer uses to decide whether two reads are the same read. Nothing in the fleet
    looked for that, so nothing could have said it out loud.
    """
    doc = _load()
    moved = (doc.get("moved_under_stamp") or {}).get(_key(url))
    return moved if isinstance(moved, dict) else None


def record(url, payload):
    """Remember a successful answer, with the vintage of what was read.

    An entry carries three times: `at` (when this box read it), `stamp` (what the document says about
    itself) and `stamp_field` (which field said it). A payload with no stamp of its own is still stamped
    with the read time, and `stamped` marks that this metadata was written - so an entry from before this
    change, which has none of it, is never handed out.
    """
    doc = _load()
    stamp, field = _vintage(payload)
    now = int(time.time())
    digest = body_digest(payload)
    key = _key(url)
    prev = (doc.get("answers") or {}).get(key)
    # THE SAME STAMP MUST MEAN THE SAME DOCUMENT. When it does not, the fact is recorded rather than
    # overwritten silently, so a consumer can say "this document changed under its own stamp" instead of
    # comparing two reads that its stamp says are one.
    if isinstance(prev, dict) and prev.get("stamped") and stamp and prev.get("stamp") == stamp \
            and prev.get("digest") and prev.get("digest") != digest:
        doc.setdefault("moved_under_stamp", {})[key] = {
            "stamp": stamp, "was": prev["digest"], "now": digest, "at": now,
            "first_read_at": prev.get("read_at"), "this_read_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(now))}
    doc["answers"][key] = {"at": now, "payload": payload, "stamped": True, "digest": digest,
                                 "stamp": stamp, "stamp_field": field,
                                 "read_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(now))}
    doc["written"] = now
    _save(doc)


def read(url, ttl=TTL_SECONDS):
    """(payload, age_seconds, vintage) for a fresh, stamped answer; (None, None, None) otherwise.

    AN UNSTAMPED BODY IS NEVER HANDED OUT. An entry without the vintage metadata is treated as a miss, so
    the next consumer fetches the answer again and records it properly - which costs one read, once, and
    means no check can be handed a number with no date on it.
    """
    entry = (_load().get("answers") or {}).get(_key(url))
    if not isinstance(entry, dict):
        return None, None, None
    if not entry.get("stamped"):
        return None, None, None
    age = int(time.time()) - int(entry.get("at") or 0)
    if age < 0 or age > ttl:
        return None, None, None
    vintage = {"read_at": entry.get("read_at"), "stamp": entry.get("stamp"),
               "stamp_field": entry.get("stamp_field"), "age_seconds": age}
    return entry.get("payload"), age, vintage


def sweep_age(ttl=TTL_SECONDS):
    """The age of the newest answer in the sweep, for a line that says where the answers came from."""
    answers = _load().get("answers") or {}
    if not answers:
        return None
    newest = max(int(a.get("at") or 0) for a in answers.values() if isinstance(a, dict))
    return int(time.time()) - newest if newest else None


class Counter:
    """How many answers this run took from the sweep and how many it had to fetch, printed with the verdict."""

    def __init__(self):
        self.reused = 0
        self.fetched = 0
        self.ages = []
        self.stamps = []

    def note_reuse(self, age, vintage=None):
        self.reused += 1
        if age is not None:
            self.ages.append(age)
        if isinstance(vintage, dict) and vintage.get("stamp"):
            self.stamps.append(vintage["stamp"])

    def note_fetch(self):
        self.fetched += 1

    def line(self):
        if not self.reused and not self.fetched:
            return None
        oldest = max(self.ages) // 60 if self.ages else 0
        # THE OLDEST DOCUMENT STAMP IS PRINTED WITH THE OLDEST AGE. The age says when this box looked; the
        # stamp says how old the thing it looked at was, and on 2026-12-22 those were 24 minutes and 43
        # minutes apart on the same answer - which is the whole reason the vintage travels with it.
        stamp_note = ""
        if self.stamps:
            stamp_note = ", oldest document stamp %s" % min(self.stamps)
        if self.reused and not self.fetched:
            return ("ROUTE ANSWERS: %d read from the shared sweep (oldest %d min%s), none fetched again - "
                    "page-version-check owns the sweep" % (self.reused, oldest, stamp_note))
        if self.fetched and not self.reused:
            return ("ROUTE ANSWERS: %d fetched this run, none reused from the sweep - this run is the one "
                    "that paid for the routes" % self.fetched)
        return ("ROUTE ANSWERS: %d fetched this run, %d read from the shared sweep (oldest %d min%s)"
                % (self.fetched, self.reused, oldest, stamp_note))


def self_test():
    """The vintage rules, on a sweep file of its own, before any check trusts one.

    What is held here: an answer is handed out with the document's own stamp, a legacy entry with no vintage
    metadata is a miss (so no check can be handed a number with no date on it), and an expired entry is a miss.
    """
    import tempfile
    global SWEEP_PATH
    bad = []
    with tempfile.TemporaryDirectory() as d:
        saved = SWEEP_PATH
        SWEEP_PATH = os.path.join(d, "sweep.json")
        try:
            record("https://example.test/versions.json",
                   '{"generated": "2026-12-22T16:35:59.312Z", "products": {}}')
            payload, age, vintage = read("https://example.test/versions.json?cb=1")
            if payload is None:
                bad.append("a freshly recorded answer was not handed back (the key strips the cache-buster)")
            elif not vintage or vintage.get("stamp") != "2026-12-22T16:35:59.312Z":
                bad.append(f"the answer came back without its document stamp: {vintage!r}")
            elif vintage.get("stamp_field") != "generated":
                bad.append(f"the stamp did not say which field carried it: {vintage!r}")

            # A legacy entry - what every entry looked like before this change - is never handed out.
            doc = _load()
            doc["answers"][_key("https://example.test/version/p/android")] = {
                "at": int(time.time()), "payload": '{"tag": "p-v1.0.0", "published": "2026-12-22T16:54:42Z"}'}
            _save(doc)
            p2, a2, v2 = read("https://example.test/version/p/android")
            if p2 is not None or v2 is not None:
                bad.append("an entry with no vintage metadata was handed out, so a consumer could read a number with no date on it")

            # An expired entry is a miss, however well stamped.
            doc = _load()
            doc["answers"][_key("https://example.test/old")] = {
                "at": int(time.time()) - 7200, "payload": "{}", "stamped": True, "stamp": None,
                "stamp_field": None, "read_at": "2026-12-22T15:00:00Z"}
            _save(doc)
            p3, a3, v3 = read("https://example.test/old", ttl=60)
            if p3 is not None:
                bad.append("an expired answer was handed out")

            # THE SAME STAMP, DIFFERENT BYTES: recorded, and readable back.
            record("https://example.test/versions.json",
                   '{"generated": "2026-12-22T16:35:59.312Z", "products": {}, "note": "changed"}')
            moved = moved_under_stamp("https://example.test/versions.json")
            if not moved or moved.get("stamp") != "2026-12-22T16:35:59.312Z" or moved.get("was") == moved.get("now"):
                bad.append(f"a document that changed under its own stamp was not recorded: {moved!r}")
            # A NEW stamp is an ordinary new generation, not a move under a stamp.
            record("https://example.test/versions.json",
                   '{"generated": "2026-12-22T17:00:00.000Z", "products": {}}')
            moved2 = moved_under_stamp("https://example.test/versions.json")
            if moved2 and moved2.get("stamp") == "2026-12-22T17:00:00.000Z":
                bad.append("a new generation was recorded as a move under the old stamp")

            # A body with no stamp of its own is still stamped with the read time, and says so.
            record("https://example.test/sha256/p/android", "deadbeef  P-1.0.0.apk")
            p4, a4, v4 = read("https://example.test/sha256/p/android")
            if not v4 or not v4.get("read_at") or v4.get("stamp") is not None:
                bad.append(f"a plain-text answer was not stamped with its read time: {v4!r}")
        finally:
            SWEEP_PATH = saved
    for line in bad:
        print(f"SELFTEST FAIL: {line}")
    if bad:
        return 1
    print("SELFTEST OK: an answer carries the document's own stamp and the field that carried it, an entry with "
          "no vintage metadata is never handed out, an expired answer is a miss, and a plain-text body is "
          "stamped with the read time, and a document that changes under its own stamp is recorded")
    return 0


if __name__ == "__main__":
    import sys
    sys.exit(self_test() if "--self-test" in sys.argv[1:] else 0)
