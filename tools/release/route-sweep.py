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


def record(url, payload):
    """Remember a successful answer. Called only with a body that was actually read."""
    doc = _load()
    doc["answers"][_key(url)] = {"at": int(time.time()), "payload": payload}
    doc["written"] = int(time.time())
    _save(doc)


def read(url, ttl=TTL_SECONDS):
    """(payload, age_seconds) for a fresh answer, or (None, None) when there is nothing fresh to reuse."""
    entry = (_load().get("answers") or {}).get(_key(url))
    if not isinstance(entry, dict):
        return None, None
    age = int(time.time()) - int(entry.get("at") or 0)
    if age < 0 or age > ttl:
        return None, None
    return entry.get("payload"), age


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

    def note_reuse(self, age):
        self.reused += 1
        if age is not None:
            self.ages.append(age)

    def note_fetch(self):
        self.fetched += 1

    def line(self):
        if not self.reused and not self.fetched:
            return None
        oldest = max(self.ages) // 60 if self.ages else 0
        if self.reused and not self.fetched:
            return ("ROUTE ANSWERS: %d read from the shared sweep (oldest %d min), none fetched again - "
                    "page-version-check owns the sweep" % (self.reused, oldest))
        if self.fetched and not self.reused:
            return ("ROUTE ANSWERS: %d fetched this run, none reused from the sweep - this run is the one "
                    "that paid for the routes" % self.fetched)
        return ("ROUTE ANSWERS: %d fetched this run, %d read from the shared sweep (oldest %d min)"
                % (self.fetched, self.reused, oldest))
