#!/usr/bin/env python3
"""One assertion per generation: the page and the version documents must cover the feed.

This exists because of 2026-12-13 13:10 EET. A generation (build.json commit ba4ff85b, feed stamp
2026-12-13T11:00:29Z) published a page carrying nine product rows while the feed carried a build row
for the tenth, ALMAHDY, and a worker answering /version with 503 {"error":"incomplete"} for forge,
eon, cortex, alhayat and almahdy. Ten minutes later the next generation (6864277a, 11:10:30Z) had all
ten rows and clean version documents. The six-hourly link sweep happened to be running and caught it;
that was luck. A page that silently loses a product is the failure he would notice first, so it is
asserted here, every time a generation lands, and cheaply: one page, one feed, one build stamp and one
request per advertised product. The link and route sweep stays in datum-dl-check.py as the backstop.

Exit 0 when everything the feed carries is on the page and named by the worker.
Exit 1 with one line per fault.
Exit 3 when the source itself cannot be read, so a broken run is never a green.
"""
import json
import contextlib, io, os, re, sys, time, urllib.error, urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

# The host is a variable so a fixture can point this at a stub that answers a quota page. Measured
# 2026-12-22: 85 of the /version routes answered 429 and the check was right to call that unmeasured - but
# nothing proved it would, because there was no way to make the check meet a 429 without a real outage.
BASE = os.environ.get("PAGE_VERSION_BASE", "https://datum-dl.pages.dev").rstrip("/")
WORKER = "https://aethon-dl.aethongroup.workers.dev"
# WHAT THIS RUN ALREADY KNOWS, SO IT DOES NOT ASK AGAIN. Main's ruling 2026-12-23 21:01 EET: on an account
# that is out of requests, ninety worker requests a run is our own spend making the outage worse - cut the
# walk to the index documents and let it walk a row only when that row differs from the last row this check
# walked clean. The three index documents (page, build.json, versions.json) are the pages host and cost
# nothing against the worker. This file remembers the signature of each row it last saw served correctly;
# a row whose version, tag and sha256 are unchanged is not re-asked, and it is NOT counted as re-verified
# either - the run says how many rows it walked and how many it skipped, so a green cannot borrow agreement
# it did not measure. A row that was never walked clean, or whose walk failed, keeps no signature and is
# walked again next run.
SEEN = os.environ.get("PAGE_VERSION_SEEN", "/downloads/watch/page-version-seen.json")


def load_seen():
    try:
        with open(SEEN) as fh:
            doc = json.load(fh)
        return doc if isinstance(doc, dict) else {}
    except Exception:
        return {}


def save_seen(doc):
    try:
        os.makedirs(os.path.dirname(SEEN), exist_ok=True)
        tmp = SEEN + ".tmp"
        with open(tmp, "w") as fh:
            json.dump(doc, fh, indent=2, sort_keys=True)
        os.replace(tmp, SEEN)
    except Exception as e:
        print(f"INFO could not record what this run walked ({e}); the next run walks every row again")


# THE FEED'S OWN AGE IS A SEPARATE QUESTION FROM A ROW'S LAG, and it has to be bounded or a dead feed looks
# healthy: every row would read FEED LAG, the run would exit 0, and this check would have replaced a red that
# could not clear with a green that cannot fail (main, 2026-12-26 17:18).
#
# Where 360 comes from, measured rather than guessed. downloads-page.yml regenerates on a push, on a release
# and on its own cron, and its crons are '37 */4 * * *' and '37 10 * * *' - so four hours is the longest gap
# the design promises when nothing else happens, and the cron is what a quiet night relies on. Measured over
# 2026-12-26 while pushes were driving it, the gaps between successful generations were 12.7 minutes at the
# median and 20.4 at the longest (feed stamps 03:39, 05:19, 06:14, 07:04, 08:20, 08:56, 10:11, 11:14, 12:15,
# 13:26, 14:29; successful runs 51901973417 and 51939494074 among them), which is the busy case and not the
# one the bound has to survive. Four hours of cron plus half again covers a slow run and GitHub's scheduling
# drift, and it stays far below the 26-hour staleAfter, which is the routers' tolerance and a different
# number for a different question.
FEED_STALE_MINUTES = 360


def generation_cause(feed_stamp):
    """Why the feed is old: generations failing, a generation running, or unmeasured.

    A stale feed has two very different causes and two different owners - the generator is red, or nothing is
    running at all - and the check can tell them apart only by reading the workflow's runs, which needs a
    token. Where there is no token it says so and prints only what it can prove, rather than guessing at an
    owner from an age.
    """
    token = os.environ.get("GH_TOKEN") or os.environ.get("GITHUB_TOKEN") or ""
    repo = os.environ.get("GITHUB_REPOSITORY") or "aethongroup/aethon-desktop"
    if not token:
        return ("CAUSE: unmeasured. No GitHub token here, so this run cannot see whether generations are "
                "failing or simply not running; the feed's own stamp cannot tell those apart. CI holds "
                "GITHUB_TOKEN and this line will name the run there.")
    url = f"https://api.github.com/repos/{repo}/actions/workflows/downloads-page.yml/runs?per_page=5"
    try:
        req = urllib.request.Request(url, headers={"Authorization": f"Bearer {token}",
                                                   "Accept": "application/vnd.github+json"})
        with urllib.request.urlopen(req, timeout=25) as r:
            doc = json.loads(r.read().decode())
    except Exception as e:
        return f"CAUSE: unmeasured. The generation runs could not be read ({e}), so the owner is not known."
    return classify_generation(doc.get("workflow_runs") or [], feed_stamp,
                               page_ran=lambda rid: page_job_ran(rid, token, repo))


def page_job_ran(run_id, token, repo):
    """True when this run actually generated: its page job exists and ran.

    A MARK-ONLY RUN IS GREEN AND GENERATED NOTHING. Under the one-writer design every push, release and plain
    dispatch runs a `mark` job and returns, so the newest SUCCESSFUL run of downloads-page.yml is usually not a
    generation at all - measured 2026-12-28: run 52219050384 finished success at 03:44:35Z while the document
    was still 2026-12-28T02:24:48.997Z, and this check read that as "a generation succeeded, so the deploy did
    not publish what the run built". The conclusion of a run stopped meaning "a document was written" the day
    the workflow gained a job that ends without one. The job is the fact."""
    url = f"https://api.github.com/repos/{repo}/actions/runs/{run_id}/jobs"
    try:
        req = urllib.request.Request(url, headers={"Authorization": f"Bearer {token}",
                                                   "Accept": "application/vnd.github+json"})
        with urllib.request.urlopen(req, timeout=25) as r:
            doc = json.loads(r.read().decode())
    except Exception:
        return None   # unreadable is not "did not generate"
    for job in doc.get("jobs") or []:
        if (job.get("name") or "") == "page":
            return job.get("conclusion") not in (None, "skipped")
    return False


def classify_generation(runs, feed_stamp, page_ran=None):
    """Name the owner of a stale feed from the generation runs, or say the owner is unmeasured."""
    if not runs:
        return "CAUSE: no generation run is recorded at all, so nothing is generating this feed."
    if page_ran is not None:
        # ONLY A RUN WHOSE PAGE JOB RAN CAN HAVE WRITTEN THE DOCUMENT. A mark-only run is green and generated
        # nothing, so it must not be read as "a generation succeeded" - that sentence blames the deploy for a
        # document nobody tried to write. An unreadable job list (None) is kept as a candidate rather than
        # dropped, because dropping it would let an unread run read as "no generation at all".
        generated = [r for r in runs if page_ran(r.get("id")) is not False]
        if not generated:
            return ("CAUSE: no run of this workflow has generated since the feed's stamp - every run in the "
                    "list marked the feed and returned, which writes nothing. Nothing is wrong with the deploy: "
                    "no writer has run.")
        runs = generated
    newest = runs[0]
    state = newest.get("status")
    concl = newest.get("conclusion")
    when = newest.get("created_at")
    if state in ("in_progress", "queued", "pending", "requested", "waiting"):
        return (f"CAUSE: a generation is {state} - run {newest.get('id')} started {when} - and has not "
                f"deployed, so the feed is waiting on a run that has not finished.")
    if concl and concl != "success":
        return (f"CAUSE: generations are running and FAILING - the newest run {newest.get('id')} ended "
                f"{concl} at {when}. The generator is red; the feed cannot move until it is fixed.")
    if concl == "success":
        return (f"CAUSE: a generation SUCCEEDED - run {newest.get('id')} at {when} - after the feed's own "
                f"stamp of {feed_stamp}, so the deploy did not publish what the run built. That is a deploy "
                f"fault, not a generator fault.")
    return f"CAUSE: unmeasured. The newest generation run {newest.get('id')} is {state} with no conclusion."


def stamp_dt(value):
    """A generation or publication stamp as an aware datetime, or None when it cannot be read."""
    if not value:
        return None
    text = str(value).strip().replace("Z", "+0000")
    for fmt in ("%Y-%m-%dT%H:%M:%S.%f%z", "%Y-%m-%dT%H:%M:%S%z"):
        try:
            return datetime.strptime(text, fmt)
        except ValueError:
            continue
    return None


def feed_lag_between(published, generated):
    """(True, minutes) when a release published AFTER the feed this check read was generated.

    That is the feed's lag, not the route's fault: the router serves the newest published release and the
    feed has simply not been regenerated since. Measured 2026-12-26 17:16: alhayat-room-android-v1.5.257
    published 14:41:39Z against a feed generated 14:29:09.040Z, twelve minutes apart, which this check
    called a version fault - a red no action can clear, which is how readers learn to walk past reds.

    A feed that ALREADY carries the newer version was necessarily generated after that release, so this
    returns False for it and the mismatch stays a FAIL. The split only excuses what the timestamps prove.
    """
    pub, gen = stamp_dt(published), stamp_dt(generated)
    if not pub or not gen:
        return False, None
    if pub <= gen:
        return False, None
    return True, int((pub - gen).total_seconds() // 60)


def row_sig(row):
    return json.dumps({k: row.get(k) for k in ("version", "tag", "sha256")}, sort_keys=True)
# The expected set is DERIVED from the feed, not a fixed list. A fixed list of ten names could not notice
# an eleventh product: it went green by construction, which is the instrument defining the truth instead of
# measuring it (measured 2026-12-15: the feed went from 14 to 15 products and this check did not move).
# Every product that carries build rows must either have a page row or be listed here with the reason it
# does not; anything else fails, so a person decides rather than a list deciding for them. The reasons
# below are main's, given 2026-12-15 23:02 EET, not mine.
# THE LIST IS A FILE, AND ALL THREE READERS USE IT. This check kept its own copy, the page generator kept
# another and check-version-docs.mjs kept a third; on 2026-12-20 the generator removed the retired Al-Hayat
# row while this file still excluded it by name and that gate still required it by name, so one of them
# went red on a product that had been taken off the page on purpose. Each entry in
# tools/release/unlisted-products.json carries a product, a reason and the date the decision was made.
UNLISTED_FILE = Path(__file__).resolve().parent / 'unlisted-products.json'


def load_expected_line():
    """tools/release/expected-line.py, loaded by path.

    The file name carries a hyphen, so it cannot be imported by name. It is loaded here rather than
    copied: on 2026-12-21 this line was written twice and both copies got the same sum wrong, and the
    second was only found by going looking after the first was fixed.
    """
    import importlib.util, pathlib
    path = pathlib.Path(__file__).resolve().parent / 'expected-line.py'
    try:
        spec = importlib.util.spec_from_file_location('expected_line', path)
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        return mod.expected_line
    except Exception as e:
        raise RuntimeError(f'{path} could not be loaded ({e})')


def load_unlisted(path):
    """product -> reason. Refuses an entry that is only a name: a decision without a reason is a silence."""
    doc = json.loads(path.read_text(encoding='utf-8'))
    entries = doc.get('products')
    if not isinstance(entries, list):
        raise ValueError('unlisted-products.json carries no products array')
    missing = [e for e in entries if not (isinstance(e, dict) and e.get('product') and e.get('reason') and e.get('since'))]
    if missing:
        raise ValueError(f'{len(missing)} unlisted entry(ies) carry no product, reason and since: {missing[0]!r}')
    return {str(e['product']): str(e['reason']) for e in entries}


EXPECTED = []
SLUG = {}   # filled from the feed: the page label is the product key, upper-cased


def _sweep():
    """tools/release/route-sweep.py, loaded by path (the file name carries a hyphen)."""
    import importlib.util, pathlib
    path = pathlib.Path(__file__).resolve().parent / 'route-sweep.py'
    spec = importlib.util.spec_from_file_location('route_sweep', path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


SWEEP = _sweep()
ANSWERS = SWEEP.Counter()


def feed_is_this_generation(feed, stamp):
    """Did the feed body in hand come from the generation build.json describes?

    build.json and versions.json are written together by the same generator, so their stamps agree. A feed
    body with an older stamp came from the shared sweep, which serves an answer for up to 45 minutes - and
    judging this generation's routes against it produces failures about releases that published before the
    generation it was reading. A function so the self-test can plant the case.
    """
    return str((feed or {}).get("generated") or "") == str((stamp or {}).get("generated") or "")


def fetch(url, timeout=30, fresh=False):
    # THE SAME ROUTES ARE ASKED BY THREE CHECKS. route-freshness owns the sweep and this reads its last
    # answer when it is fresh, so a route is asked once a window instead of once per check; the age of the
    # answer travels with the verdict. A failed read is never recorded, so nothing here can turn one 429
    # into three red checks.
    cached, age, vintage = (None, None, None) if fresh else SWEEP.read(url)
    if cached is not None and isinstance(cached, str):
        ANSWERS.note_reuse(age, vintage)
        return 200, cached
    req = urllib.request.Request(url, headers={"User-Agent": "page-version-check", "Cache-Control": "no-cache"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        body = r.read().decode("utf-8", "replace")
    ANSWERS.note_fetch()
    SWEEP.record(url, body)
    return r.status, body


def fetch_retry(url, timeout=25, tries=2):
    """A read timeout is not an answer, so give the endpoint one more try before calling it unmeasurable.

    Measured 2026-12-17 19:53 EET: one pass took 114 s and /version/eon/windows hit its 25 s timeout while
    three direct probes of the same endpoint answered 200 in 0.07-0.13 s a minute later. The pass was
    right to refuse to grade that row, and it was wrong to report a slow moment as a state of the world.
    An HTTPError is an answer and is never retried; only a failure to get an answer is. The verdict stays
    three-state: a second timeout is still COULD-NOT-MEASURE, never a pass, and the line says how many
    attempts it took to decide.
    """
    last = None
    for attempt in range(1, tries + 1):
        try:
            return fetch(url, timeout=timeout)
        except urllib.error.HTTPError:
            raise
        except Exception as e:
            last = e
            if attempt < tries:
                time.sleep(2)
    raise RuntimeError(f"{last} after {tries} attempt(s)")


def main():
    cb = int(time.time())
    fails, could_not_run, feed_lag = [], [], []

    try:
        _, html = fetch(f"{BASE}/?cb={cb}")
    except Exception as e:
        print(f"COULD-NOT-RUN: the page could not be read ({e})")
        return 3

    try:
        _, build = fetch(f"{BASE}/build.json?cb={cb}")
        stamp = json.loads(build)
        print(f"SOURCE: build.json commit {stamp.get('commit', 'unknown')[:8]} "
              f"generated {stamp.get('generated', 'unknown')} generator {stamp.get('generator', 'unknown')}")
    except Exception as e:
        print(f"COULD-NOT-RUN: build.json could not be read ({e}), so this run cannot say which generation it judged")
        return 3

    try:
        _, feed_raw = fetch(f"{BASE}/versions.json?cb={cb}")
        feed = json.loads(feed_raw)
    except Exception as e:
        print(f"COULD-NOT-RUN: the feed could not be read ({e})")
        return 3

    # THE FEED BODY MUST BE THIS GENERATION'S FEED. build.json and versions.json are written together by the
    # same generator, so a feed body whose own stamp is older than build.json's did not come from the
    # generation this run is judging - it came from the shared sweep, which serves an answer for up to 45
    # minutes. Measured 2026-12-23 02:55: the sweep handed back a versions.json generated 23:26:43.799Z while
    # build.json said 00:42:19.584Z, and this check failed five rows - alhayat-room/android at 1.5.141 against
    # a feed row of 1.5.138, and all four ferry platforms at 0.1.20 against 0.1.19 - for releases that
    # published at 23:45:06Z and 00:31:46Z, both BEFORE the generation it was judging. The live feed, read
    # fresh, carries both. A stale input wearing a verdict, the eighth of the night, one consumer on.
    if not feed_is_this_generation(feed, stamp):
        print(f"STALE FEED: versions.json in hand was generated {feed.get('generated') or 'unknown'} while "
              f"build.json says {stamp.get('generated') or 'unknown'}, so that body is not this generation's "
              f"feed - reading it again")
        try:
            _, feed_raw = fetch(f"{BASE}/versions.json?cb={cb}-fresh", fresh=True)
            feed = json.loads(feed_raw)
            print(f"FEED (re-read): generated {feed.get('generated', 'unknown')}")
        except Exception as e:
            print(f"COULD-NOT-RUN: the feed could not be read again ({e}), so no row was judged against a "
                  f"feed older than the page")
            return 3

    # A GENERATION THAT IS NOT STABLE CANNOT ANCHOR A COMPARISON. Measured 2026-12-23: the feed answered two
    # different bodies under the same generation stamp 02:16:33.165Z, two minutes apart - one with alhayat's
    # android row naming AlHayat-2.7.14.apk, one naming the Room's. The sweep records that when it happens, and
    # this is the check that says it out loud instead of judging rows against a stamp that does not mean one
    # document.
    moved = SWEEP.moved_under_stamp(f"{BASE}/versions.json")
    if moved:
        print(f"COULD-NOT-MEASURE: the feed changed under its own generation stamp - {moved.get('was', '')[:16]}... "
              f"at generation {moved.get('stamp')} (read {moved.get('first_read_at')}) and "
              f"{moved.get('now', '')[:16]}... at the same stamp (read {moved.get('this_read_at')}). A generation "
              f"that is not stable cannot anchor a comparison, so no row is judged against it this run.")
        return 3

    feed_rows = {}
    for prod, body in (feed.get("products") or {}).items():
        rows = {plat: row for plat, row in ((body or {}).get("platforms") or {}).items()
                if isinstance(row, dict) and row.get("state") == "build"}
        if rows:
            feed_rows[prod] = rows
    feed_stamp = feed.get("generated")
    stamp_when = stamp_dt(feed_stamp)
    feed_age = int((datetime.now(stamp_when.tzinfo) - stamp_when).total_seconds() // 60) if stamp_when else None
    # The feed's own date prints on EVERY run, not only when a rule fires: a reader who sees it going stale
    # notices it without waiting for a check to say so.
    print(f"FEED: generated {feed_stamp or 'unknown'}"
          + (f" ({feed_age} min old, bound {FEED_STALE_MINUTES} min)" if feed_age is not None
             else " (age unmeasured: no readable stamp, bound %d min)" % FEED_STALE_MINUTES)
          + f" | {sum(len(v) for v in feed_rows.values())} build row(s) over {len(feed_rows)} product(s)")
    if feed_age is None:
        fails.append(f"FAIL feed: the generation stamp is {feed_stamp or 'missing'}, which this check cannot "
                     f"read as a time - so the feed's age is unmeasured and no row below is judged against a "
                     f"document of unknown age")
    elif feed_age > FEED_STALE_MINUTES:
        fails.append(f"FAIL feed: generated {feed_stamp}, {feed_age} min old, past the {FEED_STALE_MINUTES} "
                     f"min bound for a feed that regenerates on every push, on every release and every four "
                     f"hours by cron. A feed this old has stopped being regenerated, and every row in it is "
                     f"stale whatever the version numbers say - FEED LAG cannot excuse it, because a lag "
                     f"measured against a dead feed is not a lag")
        print(generation_cause(feed_stamp))

    # A heading match is on letters and digits only. The page writes the product names as a person reads
    # them ("Al-Hayat", "LUCID AI") while this list holds the feed's slugs ("ALHAYAT", "LUCID"), and a
    # literal match called a row that is plainly on the page a missing row: measured 2026-12-15 17:28 EET,
    # "FAIL page: no row for ALHAYAT" against a page whose heading is Al-Hayat, repeated every generation
    # for an hour and a half. Normalising both sides is the fix; the direction of the error it removes is
    # "row present but spelled differently", never "row missing".
    def _norm(s):
        return re.sub(r"[^a-z0-9]", "", s.lower())
    headings = {_norm(h) for h in re.findall(r"<h[23][^>]*>(.*?)</h[23]>", html, re.I | re.S)}
    # Derived from the feed, so an eleventh product fails this check the first time it appears
    # instead of being invisible to a fixed list.
    try:
        NOT_ON_PAGE = load_unlisted(UNLISTED_FILE)
    except (OSError, ValueError) as e:
        print(f"COULD-NOT-RUN: tools/release/unlisted-products.json could not be read ({e}), so which products are deliberately off the page was not measured")
        return 3
    EXPECTED = [p.upper() for p in sorted(feed_rows) if p not in NOT_ON_PAGE]
    SLUG.clear(); SLUG.update({p: p for p in feed_rows})
    # The arithmetic has to close, and the line is built by tools/release/expected-line.py so that every
    # check counting these products builds it the same way. It was written twice and got the same sum
    # wrong in both copies on 2026-12-21: "12 of 16 ... | 5 excluded" sums to 17, because datum-tv was
    # still named as excluded after its only build row was withheld. One copy, one test, both callers.
    try:
        expected_line = load_expected_line()
    except RuntimeError as e:
        print(f"COULD-NOT-RUN: {e}, so the EXPECTED line this verdict rests on was not built")
        return 3
    print(expected_line(feed_rows, NOT_ON_PAGE))
    answers_line = ANSWERS.line()
    if answers_line:
        print(answers_line)
    # WHAT THIS CHECK DOES NOT COVER, SAID OUT LOUD. On 2026-12-20 it was green while the served page still
    # carried the retired Al-Hayat 2.7.14 APK and the 2.6.24 desktop set - because "alhayat" is one of the
    # excluded keys, so the page row it kept was never in the expected set and its absence was never in
    # question either. A green that a reader can mistake for coverage of the defect just found is worse than
    # no green at all, so the excluded products are named in the output and the verdict says what it is not.
    print(f"COVERAGE: this check is not evidence about the {len(NOT_ON_PAGE)} product(s) it excludes by design - "
          f"{', '.join(sorted(NOT_ON_PAGE))}. A page that still carries a retired entry for one of them, or "
          f"drops one of them, is outside this check either way.")

    # Equality, not containment, and nothing else. "alhayat" is inside "alhayatroom", so a substring
    # test lets the Al-Hayat Room row stand in for the Al-Hayat row: if the Al-Hayat row vanished this
    # check would stay green while a product he named went off the page. Measured 2026-12-16 03:55 EET
    # against the live page: the headings are exactly FORGE, EON, LUCID, IDENT, PRISM, CORTEX, REDLINE,
    # ALMAHDY, NUR, Al-Hayat, Al-Hayat Room, FERRY, ORION, STASH, so equality costs nothing today, and a
    # label that gains a suffix ("LUCID AI") fails here and is fixed by a person, which is the point.
    shown = {p for p in EXPECTED if _norm(p) in headings}
    for p in EXPECTED:
        if p in shown:
            continue
        slug = SLUG.get(p, p.lower())
        carried = len(feed_rows.get(slug, {}))
        fails.append(f"FAIL page: no row for {p}" +
                     (f", while the feed carries {carried} build row(s) for {slug}" if carried else ""))

    # The path that matters is the one the updaters use: /version/<product>/<os>, with the OS in the
    # path. Measured 2026-12-13 13:38 EET: all 27 product/platform pairs answer 200 on both
    # aethon-dl.aethongroup.workers.dev and datum-dl.pages.dev, with the version the feed carries. The
    # whole-product document /version/<product> answers 503 {"error":"incomplete"} on both hosts, and
    # nothing in the fleet reads it - an assertion on that path would have called a working updater
    # broken, which is what this probe did until it was corrected here.
    served_ok = {}
    seen = load_seen()
    walked, skipped = 0, 0
    walked_slugs = set()
    # A QUOTA ANSWER IS NOT RETRIED, AND IT STOPS THE WALK. Measured 2026-12-23 21:00 EET: the worker
    # answered 429 to everything and one pass spent about ninety requests learning the same fact ninety
    # times, on an account that had none left. Three refusals in a row is the host telling us it will not
    # answer tonight, so the walk stops there and says how far it got.
    quota_streak, stopped = 0, None
    for label in EXPECTED:
        if stopped:
            break
        slug = SLUG.get(label, label.lower())
        if slug not in feed_rows:
            continue
        for plat, row in sorted(feed_rows[slug].items()):
            if stopped:
                break
            key = f"{slug}/{plat}"
            if seen.get(key) == row_sig(row):
                skipped += 1
                continue
            walked += 1
            walked_slugs.add(slug)
            try:
                code, body = fetch_retry(f"{WORKER}/version/{slug}/{plat}?cb={cb}", timeout=25)
                doc = json.loads(body or "{}")
            except urllib.error.HTTPError as e:
                code = e.code
                try:
                    doc = json.loads(e.read().decode() or "{}")
                except Exception:
                    doc = {}
            except Exception as e:
                could_not_run.append(f"COULD-NOT-MEASURE: /version/{slug}/{plat} could not be read ({e})")
                continue
            if code != 200:
                # A 5xx IS NOT A PRODUCT FAULT. Measured 2026-12-18 18:35: one pass saw /version answer 503 for
                # ALHAYAT/linux, EON/android and EON/linux while the same three paths answered 200 seconds
                # later and the next pass was green - the worker, not the rows. A 429 or a 1027 is a quota
                # answer by the same logic. Those go in the could-not-measure bucket, so a transient upstream
                # answer is reported as unmeasured rather than as a product that broke.
                if code in (429, 1027):
                    quota_streak += 1
                    could_not_run.append(f"COULD-NOT-MEASURE: /version/{slug}/{plat} answered {code} while "
                                         f"the feed carries {row.get('tag')} - a quota answer from the host, not "
                                         f"a verdict on the row (error {doc.get('error') or 'unknown'})")
                    if quota_streak >= 3:
                        stopped = (f"STOPPED: the worker answered {code} three times in a row, so the walk "
                                   f"stopped after {walked} row(s) instead of spending a request on every row "
                                   f"to learn the same thing. The rows it did not reach are unmeasured, not "
                                   f"green.")
                    continue
                quota_streak = 0
                if code in (500, 502, 503, 504):
                    try:
                        code2, body2 = fetch_retry(f"{WORKER}/version/{slug}/{plat}?cb={cb}-retry", timeout=25)
                        if code2 == 200:
                            doc = json.loads(body2 or "{}")
                            code = 200
                    except urllib.error.HTTPError as e2:
                        code2 = e2.code
                    except Exception:
                        code2 = None
                if code != 200:
                    could_not_run.append(f"COULD-NOT-MEASURE: /version/{slug}/{plat} answered {code} while the "
                                         f"feed carries {row.get('tag')} - a server answer, not a verdict on the "
                                         f"row (error {doc.get('error') or 'unknown'})")
                    continue
            served_ok[(slug, plat)] = True
            quota_streak = 0
            served = doc.get("version") or doc.get("tag") or ""
            stated = row.get("version") or row.get("tag") or ""
            if served and stated and str(served) != str(stated):
                lagged, minutes = feed_lag_between(doc.get("published"), feed.get("generated"))
                if lagged:
                    feed_lag.append(f"FEED LAG {label}/{plat}: the route serves {served}, published "
                                    f"{doc.get('published')}, and the feed this check read was generated "
                                    f"{feed.get('generated')} - {minutes} minute(s) apart, so the route "
                                    f"serves the newest published release and the feed has not caught up. "
                                    f"Not a version fault, and not green either: this row is unmeasured "
                                    f"against this feed.")
                else:
                    fails.append(f"FAIL version {label}/{plat}: the updater is told {served} while the feed "
                                 f"carries {stated}")
            else:
                # Only a row that answered 200 and did not disagree is remembered as walked clean.
                seen[key] = row_sig(row)
    save_seen(seen)
    print(f"WALK: asked the worker about {walked} of {walked + skipped} advertised row(s); "
          f"{skipped} skipped as unchanged since the last run walked them clean "
          f"(signature in {SEEN}). Skipped rows were not re-measured this run.")
    if stopped:
        print(stopped)

    # The aggregate document is printed, and it stops being informational the moment its own claim
    # disagrees with what the per-platform paths serve: a document that calls a platform failed while
    # that platform answers 200 is telling a lie about itself. Measured 2026-12-13 before the worker
    # fix: /version/forge called all seven platforms failed while every /version/forge/<os> answered 200.
    for label in EXPECTED:
        slug = SLUG.get(label, label.lower())
        if slug not in feed_rows:
            continue
        # The aggregate document only earns its request when a row of this product was walked: with every
        # row unchanged it could only repeat what the per-platform answers already said, and the point of
        # this change is to stop paying for answers we already hold. A walk that stopped on a quota answer
        # earns nothing either: the host has already said it will not answer tonight.
        if slug not in walked_slugs or stopped:
            continue
        try:
            code, body = fetch(f"{WORKER}/version/{slug}?cb={cb}", timeout=25)
            doc = json.loads(body or "{}")
        except urllib.error.HTTPError as e:
            # A 503 is an answer, and its body is the claim to compare. Only a body that cannot be
            # parsed leaves this unmeasured.
            code = e.code
            try:
                doc = json.loads(e.read().decode() or "{}")
            except Exception:
                could_not_run.append(f"COULD-NOT-MEASURE: /version/{slug} answered {code} with a body that is not JSON")
                continue
        except Exception as e:
            could_not_run.append(f"COULD-NOT-MEASURE: /version/{slug} could not be read ({e})")
            continue
        claims = set(doc.get("failed") or []) | set(doc.get("absent") or [])
        for plat, entry in (doc.get("platforms") or {}).items():
            if isinstance(entry, dict) and entry.get("error"):
                claims.add(plat)
        wrong = [plat for plat in claims if served_ok.get((slug, plat))]
        if wrong:
            fails.append(f"FAIL aggregate /version/{slug} disagrees with its own per-platform answers: it "
                         f"calls {', '.join(sorted(wrong))} unavailable or failed while "
                         f"/version/{slug}/<os> serves each of them")
        elif code != 200:
            print(f"INFO whole-product /version/{slug} answers {code} ({doc.get('error') or 'unknown'}); "
                  f"no per-platform answer contradicts it")

    for line in feed_lag:
        print(line)
    for line in could_not_run:
        print(line)
    if fails:
        for line in fails:
            print(line)
        return 1
    if could_not_run:
        return 3
    print(f"OK {len(shown)} of {len(EXPECTED)} product rows present, {walked} row(s) walked clean and "
          f"{skipped} unchanged since their last clean walk, {len(feed_rows)} product(s) with build rows in "
          f"the feed")
    print(f"     this green covers the {len(EXPECTED)} advertised product(s) only; the {len(NOT_ON_PAGE)} named in "
          f"COVERAGE are not judged by it")
    return 0


def _selftest():
    """Prove the retry can fail and can succeed, on a server this file starts itself."""
    import http.server, socketserver, threading
    # The stubs below whose subject is not feed age carry a stamp from a few minutes ago: since 2026-12-26 a
    # feed past FEED_STALE_MINUTES fails the run by design, and a fixture stamped days ago would be testing
    # that rule instead of its own.
    FRESH_STAMP = (datetime.now(timezone.utc) - timedelta(minutes=5)).strftime("%Y-%m-%dT%H:%M:%S.000Z")

    hits = {"n": 0}

    class H(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            hits["n"] += 1
            if hits["n"] == 1:
                time.sleep(1.5)          # slower than the 1 s timeout the test gives it
            body = b'{"ok":true}'
            self.send_response(200)
            self.send_header("content-length", str(len(body)))
            self.end_headers()
            try:
                self.wfile.write(body)      # the first request is one this client already abandoned
            except BrokenPipeError:
                pass

        def log_message(self, *a):
            pass

    srv = socketserver.TCPServer(("127.0.0.1", 0), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{srv.server_address[1]}/version/x/y"

    one = "no-failure"
    try:
        fetch_retry(url, timeout=1, tries=1)
    except Exception as e:
        one = str(e)
    if "attempt(s)" not in one or "timed out" not in one:
        print(f"FAIL selftest: one attempt on a slow endpoint answered {one!r} instead of a named timeout")
        return 1

    hits["n"] = 0
    try:
        code, body = fetch_retry(url, timeout=1, tries=2)
    except Exception as e:
        print(f"FAIL selftest: two attempts on the same slow endpoint still failed ({e})")
        return 1
    if code != 200 or "ok" not in body:
        print(f"FAIL selftest: the second attempt answered {code} {body!r}")
        return 1
    srv.shutdown()

    # A QUOTA ANSWER ON EVERY VERSION ROUTE MUST COME OUT UNMEASURED. On 2026-12-22 the account spent its
    # daily Workers allowance at 14:05Z and 85 of the /version routes answered 429. The check was right to
    # call that unmeasured, and nothing proved it would: it had no way to meet a 429 without a real outage,
    # so the behaviour that saved that night was untested code. This runs the whole check against a stub
    # whose page, build.json and feed are healthy and whose every /version route answers a quota page, and
    # requires exit 3 with the rows named - not exit 1 (a product blamed) and not exit 0 (a green).
    qhits = {"version": 0}

    class Q(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            path = self.path.split("?")[0]
            if path.startswith("/version/"):
                qhits["version"] += 1
            if path == "/versions.json":
                # Six rows over two products: enough that a walk with no cap would spend six requests, so the
                # cap below is a measured number and not a claim about a feed this stub happens to be small.
                body = json.dumps({"generated": FRESH_STAMP, "products": {
                    "eon": {"platforms": {
                        "android": {"state": "build", "version": "1.12.35", "tag": "eon-android-v1.12.35"},
                        "windows": {"state": "build", "version": "1.12.35", "tag": "eon-desktop-v1.12.35"},
                        "linux": {"state": "build", "version": "1.12.35", "tag": "eon-desktop-v1.12.35"}}},
                    "alhayatroom": {"platforms": {
                        "windows": {"state": "build", "version": "1.5.75", "tag": "alhayat-room-desktop-v1.5.75"},
                        "linux": {"state": "build", "version": "1.5.75", "tag": "alhayat-room-desktop-v1.5.75"},
                        "android": {"state": "build", "version": "1.5.75", "tag": "alhayat-room-android-v1.5.75"}}}}},
                ).encode()
                ctype = "application/json"
                code = 200
            elif path == "/build.json":
                body = json.dumps({"commit": "da8034c5e" * 4, "generated": FRESH_STAMP,
                                   "generator": "derive-downloads"}).encode()
                ctype = "application/json"
                code = 200
            elif path in ("", "/"):
                body = b"<html><body><h2>EON</h2><h2>Al-Hayat Room</h2></body></html>"
                ctype = "text/html; charset=utf-8"
                code = 200
            else:
                body = b"<html><body>error 1027: you have exceeded your daily request quota</body></html>"
                ctype = "text/html; charset=utf-8"
                code = 429
            self.send_response(code)
            self.send_header("content-type", ctype)
            self.send_header("content-length", str(len(body)))
            self.end_headers()
            try:
                self.wfile.write(body)
            except BrokenPipeError:
                pass

        def log_message(self, *a):
            pass

    qsrv = socketserver.TCPServer(("127.0.0.1", 0), Q)
    threading.Thread(target=qsrv.serve_forever, daemon=True).start()
    stub = f"http://127.0.0.1:{qsrv.server_address[1]}"
    global BASE, WORKER, SEEN
    saved = (BASE, WORKER, SEEN)
    BASE = WORKER = stub
    SEEN = os.path.join("/tmp", f"page-version-seen-selftest-{os.getpid()}.json")
    try:
        os.unlink(SEEN)
    except OSError:
        pass
    out = io.StringIO()
    try:
        with contextlib.redirect_stdout(out):
            code = main()
    except SystemExit as e:
        code = e.code
    finally:
        BASE, WORKER, SEEN = saved
        qsrv.shutdown()
    text = out.getvalue()
    if os.environ.get("SELFTEST_DUMP"):
        # Evidence, not decoration: with this set, each fixture's own output is written out so a person can
        # read what it failed on rather than trusting a fixture that was adjusted until it passed.
        with open(os.environ["SELFTEST_DUMP"], "a", encoding="utf-8") as fh:
            fh.write("=== quota fixture ===\n" + text + "\n")
    if feed_is_this_generation({"generated": "2026-12-22T23:26:43.799Z"}, {"generated": "2026-12-23T00:42:19.584Z"}):
        print("FAIL selftest: a feed body older than build.json was accepted as this generation's feed")
        return 1
    if not feed_is_this_generation({"generated": "2026-12-23T00:42:19.584Z"}, {"generated": "2026-12-23T00:42:19.584Z"}):
        print("FAIL selftest: a feed body from this generation was called stale")
        return 1
    if code != 3:
        print(f"FAIL selftest: a quota answer on every /version route exited {code}, not 3 (unmeasured)")
        print(text[-1200:])
        return 1
    if "COULD-NOT-MEASURE" not in text or "429" not in text:
        print("FAIL selftest: exit 3 without a COULD-NOT-MEASURE line naming the 429")
        print(text[-1200:])
        return 1
    if "FAIL feed" in text:
        print("FAIL selftest: the quota fixture is now answering about the feed's age, so it no longer tests "
              "the quota path it is named for")
        print(text[-1200:])
        return 1
    if "FAIL" in text:
        print("FAIL selftest: a quota answer was also reported as a product fault")
        print(text[-1200:])
        return 1
    # THE CAP IS THE POINT OF THE CHANGE. Main's ruling 2026-12-23: ninety worker requests a run on an
    # account that is out of requests is our own spend making the outage worse. Six rows answer a quota
    # page here; the walk must stop after three and say so, not spend six (or twelve, with a retry each).
    if qhits["version"] > 3:
        print(f"FAIL selftest: the walk spent {qhits['version']} /version request(s) on a quota answer; the "
              f"cap is 3")
        print(text[-1200:])
        return 1
    if "STOPPED" not in text:
        print("FAIL selftest: the walk stopped on the quota answer without saying so")
        print(text[-1200:])
        return 1
    # A HEALTHY HOST, RUN TWICE: the second run must ask the worker nothing. This is the measurement behind
    # main's ruling - the back-off is only worth having if an unchanged row really costs no request, and a
    # green that still walks every row would be the same spend wearing a nicer name.
    hhits = {"version": 0}
    FEEDV = {("eon", "android"): "1.12.35", ("eon", "windows"): "1.12.35", ("eon", "linux"): "1.12.35",
             ("alhayatroom", "windows"): "1.5.75", ("alhayatroom", "linux"): "1.5.75",
             ("alhayatroom", "android"): "1.5.75"}

    class H2(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            path = self.path.split("?")[0]
            if path.startswith("/version/"):
                hhits["version"] += 1
            if path == "/versions.json":
                body = json.dumps({"generated": FRESH_STAMP, "products": {
                    "eon": {"platforms": {p: {"state": "build", "version": v, "tag": f"eon-{p}-v{v}"}
                                          for (sl, p), v in FEEDV.items() if sl == "eon"}},
                    "alhayatroom": {"platforms": {p: {"state": "build", "version": v,
                                                      "tag": f"alhayat-room-{p}-v{v}"}
                                                  for (sl, p), v in FEEDV.items() if sl == "alhayatroom"}}},
                }).encode()
                ctype, code = "application/json", 200
            elif path == "/build.json":
                body = json.dumps({"commit": "da8034c5e" * 4, "generated": FRESH_STAMP,
                                   "generator": "derive-downloads"}).encode()
                ctype, code = "application/json", 200
            elif path in ("", "/"):
                body = b"<html><body><h2>EON</h2><h2>Al-Hayat Room</h2></body></html>"
                ctype, code = "text/html; charset=utf-8", 200
            else:
                parts = path.strip("/").split("/")
                if len(parts) == 3 and (parts[1], parts[2]) in FEEDV:
                    v = FEEDV[(parts[1], parts[2])]
                    body = json.dumps({"version": v, "tag": f"{parts[1]}-{parts[2]}-v{v}"}).encode()
                    ctype, code = "application/json", 200
                elif len(parts) == 2:
                    body = json.dumps({"platforms": {}}).encode()
                    ctype, code = "application/json", 200
                else:
                    body = b"{}"
                    ctype, code = "application/json", 404
            self.send_response(code)
            self.send_header("content-type", ctype)
            self.send_header("content-length", str(len(body)))
            self.end_headers()
            try:
                self.wfile.write(body)
            except BrokenPipeError:
                pass

        def log_message(self, *a):
            pass

    hsrv = socketserver.TCPServer(("127.0.0.1", 0), H2)
    threading.Thread(target=hsrv.serve_forever, daemon=True).start()
    hstub = f"http://127.0.0.1:{hsrv.server_address[1]}"
    saved = (BASE, WORKER, SEEN)
    BASE = WORKER = hstub
    SEEN = os.path.join("/tmp", f"page-version-seen-selftest-healthy-{os.getpid()}.json")
    try:
        os.unlink(SEEN)
    except OSError:
        pass
    runs = []
    try:
        for _ in range(2):
            before = hhits["version"]
            out2 = io.StringIO()
            with contextlib.redirect_stdout(out2):
                code2 = main()
            runs.append((code2, hhits["version"] - before, out2.getvalue()))
    finally:
        BASE, WORKER, SEEN = saved
        hsrv.shutdown()
        try:
            os.unlink(SEEN)
        except OSError:
            pass
    if os.environ.get("SELFTEST_DUMP"):
        with open(os.environ["SELFTEST_DUMP"], "a", encoding="utf-8") as fh:
            fh.write("=== healthy fixture, run 1 ===\n" + runs[0][2])
            fh.write("=== healthy fixture, run 2 ===\n" + runs[1][2])
    if "FAIL feed" in runs[0][2] or "FAIL feed" in runs[1][2]:
        print("FAIL selftest: the healthy-host fixture is now answering about the feed's age, so it no longer "
              "tests the back-off it is named for")
        print(runs[0][2][-1200:])
        return 1
    if runs[0][0] != 0:
        print(f"FAIL selftest: a healthy host exited {runs[0][0]} on the first run, so the back-off was "
              f"never reached")
        print(runs[0][2][-1200:])
        return 1
    if runs[0][1] == 0:
        print("FAIL selftest: the first run asked the worker nothing, so nothing was recorded to skip")
        print(runs[0][2][-1200:])
        return 1
    if runs[1][0] != 0:
        print(f"FAIL selftest: the second run over unchanged rows exited {runs[1][0]}, not 0")
        print(runs[1][2][-1200:])
        return 1
    if runs[1][1] != 0:
        print(f"FAIL selftest: the second run over unchanged rows still made {runs[1][1]} worker "
              f"request(s); the back-off did not hold")
        print(runs[1][2][-1200:])
        return 1
    if "0 of 6" not in runs[1][2]:
        print("FAIL selftest: the second run did not say how many rows it walked and how many it skipped")
        print(runs[1][2][-1200:])
        return 1

    # THE SPLIT, PROVED BOTH WAYS. A route that is behind a feed which already carries the newer version
    # must still FAIL; a route serving a release published AFTER the feed was generated must print FEED LAG
    # with both stamps and exit 0. The second half is what stops this check reddening for the ten or twenty
    # minutes between every cut and the next generation; the first half is what stops the split turning the
    # check into one that can no longer fail.
    def run_split_case(served_version, served_published, feed_version, feed_generated):
        global BASE, WORKER, SEEN
        feed = {"generated": feed_generated, "products": {"eon": {"platforms": {
            "android": {"state": "build", "version": feed_version, "tag": f"eon-android-v{feed_version}"}}}}}

        class S(http.server.BaseHTTPRequestHandler):
            def do_GET(self):
                path = self.path.split("?")[0]
                if path == "/versions.json":
                    body = json.dumps(feed).encode()
                    ctype, code = "application/json", 200
                elif path == "/build.json":
                    body = json.dumps({"commit": "da8034c5e" * 4, "generated": feed_generated,
                                       "generator": "derive-downloads"}).encode()
                    ctype, code = "application/json", 200
                elif path in ("", "/"):
                    body = b"<html><body><h2>EON</h2></body></html>"
                    ctype, code = "text/html; charset=utf-8", 200
                elif path == "/version/eon/android":
                    body = json.dumps({"version": served_version, "published": served_published,
                                       "tag": f"eon-android-v{served_version}"}).encode()
                    ctype, code = "application/json", 200
                elif path == "/version/eon":
                    body = json.dumps({"platforms": {}}).encode()
                    ctype, code = "application/json", 200
                else:
                    body, ctype, code = b"{}", "application/json", 404
                self.send_response(code)
                self.send_header("content-type", ctype)
                self.send_header("content-length", str(len(body)))
                self.end_headers()
                try:
                    self.wfile.write(body)
                except BrokenPipeError:
                    pass

            def log_message(self, *a):
                pass

        srv2 = socketserver.TCPServer(("127.0.0.1", 0), S)
        threading.Thread(target=srv2.serve_forever, daemon=True).start()
        stub2 = f"http://127.0.0.1:{srv2.server_address[1]}"
        saved2 = (BASE, WORKER, SEEN)
        BASE = WORKER = stub2
        SEEN = os.path.join("/tmp", f"page-version-seen-selftest-split-{os.getpid()}.json")
        try:
            os.unlink(SEEN)
        except OSError:
            pass
        out3 = io.StringIO()
        try:
            with contextlib.redirect_stdout(out3):
                code3 = main()
        finally:
            BASE, WORKER, SEEN = saved2
            srv2.shutdown()
            try:
                os.unlink(SEEN)
            except OSError:
                pass
        return code3, out3.getvalue()

    # A FEED THAT STOPPED MUST FAIL EVEN WHEN EVERY VERSION MATCHES. This is the hole the lag split opened:
    # with the generation workflow red, every row reads FEED LAG, the run exits 0, and a dead feed looks
    # healthy. The stub's route and feed agree exactly; only the feed's stamp is past the bound.
    def run_stale_case(feed_generated):
        global BASE, WORKER, SEEN
        feed = {"generated": feed_generated, "products": {"eon": {"platforms": {
            "android": {"state": "build", "version": "1.12.35", "tag": "eon-android-v1.12.35"}}}}}

        class T(http.server.BaseHTTPRequestHandler):
            def do_GET(self):
                path = self.path.split("?")[0]
                if path == "/versions.json":
                    body, ctype, code = json.dumps(feed).encode(), "application/json", 200
                elif path == "/build.json":
                    body = json.dumps({"commit": "da8034c5e" * 4, "generated": feed_generated,
                                       "generator": "derive-downloads"}).encode()
                    ctype, code = "application/json", 200
                elif path in ("", "/"):
                    body, ctype, code = b"<html><body><h2>EON</h2></body></html>", "text/html; charset=utf-8", 200
                elif path == "/version/eon/android":
                    body = json.dumps({"version": "1.12.35", "published": feed_generated,
                                       "tag": "eon-android-v1.12.35"}).encode()
                    ctype, code = "application/json", 200
                elif path == "/version/eon":
                    body, ctype, code = json.dumps({"platforms": {}}).encode(), "application/json", 200
                else:
                    body, ctype, code = b"{}", "application/json", 404
                self.send_response(code)
                self.send_header("content-type", ctype)
                self.send_header("content-length", str(len(body)))
                self.end_headers()
                try:
                    self.wfile.write(body)
                except BrokenPipeError:
                    pass

            def log_message(self, *a):
                pass

        srv3 = socketserver.TCPServer(("127.0.0.1", 0), T)
        threading.Thread(target=srv3.serve_forever, daemon=True).start()
        stub3 = f"http://127.0.0.1:{srv3.server_address[1]}"
        saved3 = (BASE, WORKER, SEEN)
        BASE = WORKER = stub3
        SEEN = os.path.join("/tmp", f"page-version-seen-selftest-stale-{os.getpid()}.json")
        try:
            os.unlink(SEEN)
        except OSError:
            pass
        out4 = io.StringIO()
        try:
            with contextlib.redirect_stdout(out4):
                code6 = main()
        finally:
            BASE, WORKER, SEEN = saved3
            srv3.shutdown()
            try:
                os.unlink(SEEN)
            except OSError:
                pass
        return code6, out4.getvalue()

    # THE CAUSE LINE'S THREE BRANCHES, PROVED WITHOUT A TOKEN. The probe reads the generation runs when CI
    # gives it one; here the classification is exercised on fixtures so the branch that names a red generator
    # is not shipped untested just because this sandbox has no token.
    if "FAILING" not in classify_generation([{"id": 1, "status": "completed", "conclusion": "failure",
                                             "created_at": "2026-12-26T14:57:37Z"}], "2026-12-26T14:29:09Z"):
        print("FAIL selftest: a failing newest generation run was not named as the cause")
        return 1
    if "in_progress" not in classify_generation([{"id": 2, "status": "in_progress", "conclusion": None,
                                                 "created_at": "2026-12-26T15:08:36Z"}], "2026-12-26T14:29:09Z"):
        print("FAIL selftest: a running generation was not named as the cause")
        return 1
    if "SUCCEEDED" not in classify_generation([{"id": 3, "status": "completed", "conclusion": "success",
                                               "created_at": "2026-12-26T15:00:00Z"}], "2026-12-26T14:29:09Z"):
        print("FAIL selftest: a successful generation that did not publish was not named as a deploy fault")
        return 1
    if "no generation run" not in classify_generation([], "2026-12-26T14:29:09Z"):
        print("FAIL selftest: an empty run list was not named as nothing generating")
        return 1
    # A MARK-ONLY RUN IS GREEN AND WROTE NOTHING. This is the 2026-12-28 case: run 52219050384 finished success
    # at 03:44:35Z while the document was still 02:24:48.997Z, and the check called it a deploy fault. With the
    # page job consulted, that run is skipped and the real generation behind it is named instead.
    mark_only = [{"id": 90, "status": "completed", "conclusion": "success", "created_at": "2026-12-28T03:44:35Z"},
                 {"id": 91, "status": "completed", "conclusion": "success", "created_at": "2026-12-28T02:24:35Z"}]
    got = classify_generation(mark_only, "2026-12-28T02:24:48.997Z", page_ran=lambda rid: rid == 91)
    if "run 91" not in got or "SUCCEEDED" not in got:
        print("FAIL selftest: a mark-only run was read as the newest generation instead of being skipped: " + got)
        return 1
    got = classify_generation(mark_only, "2026-12-28T02:24:48.997Z", page_ran=lambda rid: False)
    if "no run of this workflow has generated" not in got:
        print("FAIL selftest: an all-mark list was not named as nothing generating: " + got)
        return 1
    got = classify_generation(mark_only, "2026-12-28T02:24:48.997Z", page_ran=lambda rid: None)
    if "SUCCEEDED" not in got:
        print("FAIL selftest: an unreadable job list was dropped instead of being kept as a candidate: " + got)
        return 1

    old_stamp = (datetime.now(timezone.utc) - timedelta(minutes=FEED_STALE_MINUTES + 30)).strftime(
        "%Y-%m-%dT%H:%M:%S.000Z")
    code7, text7 = run_stale_case(old_stamp)
    if "CAUSE:" not in text7:
        print("FAIL selftest: a stale feed did not print a CAUSE line saying whether generations are failing "
              "or idle")
        print(text7[-1200:])
        return 1
    if code7 != 1 or "FAIL feed:" not in text7:
        print(f"FAIL selftest: a feed {FEED_STALE_MINUTES + 30} min old with every version matching exited "
              f"{code7} and did not FAIL the feed")
        print(text7[-1200:])
        return 1
    fresh_stamp = (datetime.now(timezone.utc) - timedelta(minutes=5)).strftime("%Y-%m-%dT%H:%M:%S.000Z")
    code8, text8 = run_stale_case(fresh_stamp)
    if code8 != 0 or "FAIL feed:" in text8:
        print(f"FAIL selftest: a five-minute-old feed with every version matching exited {code8}")
        print(text8[-1200:])
        return 1

    code4, text4 = run_split_case("1.12.34", "2026-12-26T14:20:00Z", "1.12.35", "2026-12-26T14:29:09.040Z")
    if code4 != 1 or "FAIL version" not in text4 or "FEED LAG" in text4:
        print(f"FAIL selftest: a route behind a feed that already carries the newer version exited {code4} "
              f"and did not FAIL (FEED LAG must not excuse it)")
        print(text4[-1200:])
        return 1
    code5, text5 = run_split_case("1.12.36", "2026-12-26T14:41:39Z", "1.12.35", "2026-12-26T14:29:09.040Z")
    if code5 != 0:
        print(f"FAIL selftest: a release newer than the feed exited {code5}, not 0")
        print(text5[-1200:])
        return 1
    if "FEED LAG" not in text5 or "2026-12-26T14:41:39Z" not in text5 or "2026-12-26T14:29:09.040Z" not in text5:
        print("FAIL selftest: the FEED LAG line did not carry both stamps")
        print(text5[-1200:])
        return 1
    if "FAIL" in text5:
        print("FAIL selftest: a feed-lag row was also reported as a version fault")
        print(text5[-1200:])
        return 1

    print("SELFTEST OK: one attempt on a slow endpoint is a named timeout, two attempts reach the answer, "
          "the retry names how many attempts it took, a quota answer on every /version route is "
          "COULD-NOT-MEASURE (exit 3) with the rows named, never a FAIL and never a green, and a walk that "
          "meets a quota answer stops at three requests instead of one per row, a second run over "
          "unchanged rows asks the worker nothing, a route behind a feed that already carries the newer "
          "version still FAILs, a release newer than the feed prints FEED LAG with both stamps and exits 0, "
          "and a feed past the age bound FAILs even when every version matches")
    return 0


if __name__ == "__main__":
    if "--selftest" in sys.argv:
        sys.exit(_selftest())
    sys.exit(main())
