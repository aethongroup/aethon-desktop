#!/usr/bin/env python3
"""Route freshness check: is every download route behind a published release?

Two questions, both metadata only, no downloads:

  FRESHNESS  For each product and platform the download feed offers, compare the
             release the route serves against the newest published release of the
             same product and platform.

  ONE NAME, ONE FILE
             Do two published assets carry the same file name with different
             contents? That is the state where two things claim one version, and
             every later comparison inherits the ambiguity.

Exit 0 = every route serves the newest published release and no file name is
         claimed by two different files.
Exit 2 = at least one route is behind, or at least one name is duplicated (both
         printed with the evidence).
Exit 3 = the feed or the release list could not be read.

Matching asks the router's own rule (tools/release/tag-family.mjs), not a name shape:
  * a release belongs to a product when its tag parses into that product's family
    prefix for that platform, by the same familyMatch the download router reads out
    of its Worker. A string prefix is a weaker question and gave a different answer
    on forge-web-vaacfd55 on 2026-12-18, which is why it is no longer asked.
  * a platform comes from the asset extension, with the dmg arm/x64 split.
A product whose releases do not carry its name shows as NO-RELEASES rather than
a false ok, so a silent gap in the matcher stays visible.

It compares publish times, not version numbers: it catches "a newer build was
published and the route still hands over the old one", not "the route serves a
higher version than was ever published" (that is the publish guard's job).

A SERVED version.json CARRIES TWO KINDS OF FIELD AND THEY ANSWER TWO QUESTIONS. `generated` is the
build's own write clock: read against the wall clock, it answers "is this current". `commit` is the last
commit that touched that product's tree, and `build` is a content id derived from that tree: together they
answer "what is this", and they cannot answer "is this current", because a deploy of a change that did not
touch that product's tree leaves both exactly where they were. Measured 2026-12-30: LUCID's deploy at
02:35:11Z succeeded, its deploy step printed "Deployment complete!" at 02:35:47Z, and the immutable URL and
the alias served byte-identical documents - while `commit` still read 4f48f8ac51e, the last commit that
touched lucid-web/, because that night's commits touched other products. Reading that field as "the deploy
did not land" is a misread of the field, not a finding about the site. So: currency from `generated`, content
from `commit` and `build`, and never the other way round.

A release that repackages an existing build is not a newer build. When the
newest release carries the same build id as the file the route serves (the
v<hash> in the asset name, or the tag), the row counts as current however much
later that release was published; payload releases republish a build minutes
after its web release and would otherwise read as staleness every time.

Duplicate names are compared on the digest GitHub reports for each asset, and on
size when an asset reports no digest; the report says which basis a row used.
"""
import contextlib, hashlib, io, json, os, re, subprocess, sys, tempfile, time, urllib.request, urllib.parse, urllib.error, collections
from datetime import datetime, timedelta, timezone

# The host is a variable so a fixture can point this at a stub that answers a quota page. Measured
# 2026-12-22: the account spent its Workers allowance and every path that runs code answered 429 while
# the static objects answered 200 - a shape this check had never been asked to grade.
FEED = os.environ.get("ROUTE_FRESHNESS_FEED", "https://datum-dl.pages.dev/versions.json")
REPOS = ["aethongroup/aethon-desktop", "aethongroup/redline-downloads"]
ALIAS = {"sentrix": "ident", "lucide": "lucid"}
QUIET = "--quiet" in sys.argv
FULL_TABLE = os.environ.get("ROUTE_FRESHNESS_TABLE", "/downloads/route-duplicates-full.md")
# The reviewed baseline: a number a person looked at and accepted, with the date, who accepted it and
# why. It is never written by a normal run. A run that finds no reviewed number says so and exits 3
# instead of comparing against whatever the last run happened to see, because a baseline that absorbs
# an increase stops being a check: on 2026-12-10 the stored one read 62/85 while the live file had gone
# from 145 names to 147, so the growth was reported as "unchanged".
# THE REVIEWED NUMBER IS IN THE REPO, NOT IN A WORKSPACE PATH. Until 2026-12-22 this defaulted to
# /downloads/watch/dup-baseline.json, which nothing has ever written: so every run of this check in my
# own workspace measured the classes and compared them against nothing, and the reviewed baseline that
# has been committed beside this file since 2026-12-21 (payload 32, installer/other 78) was never read.
# That is the same shape as route-sweep.py: a green that depended on the machine it ran on.
REVIEWED_BASELINE = os.environ.get("ROUTE_FRESHNESS_BASELINE",
                                  os.path.join(os.path.dirname(os.path.abspath(__file__)), "dup-baseline.json"))
ACCEPT_BASELINE = "--accept-baseline" in sys.argv
# THE NUMBER THE GENERATOR MUST READ IS THIS ONE, NOT A COPY OF IT. Added 2026-12-27: the workflow has to
# decide "go full" at the same threshold this check calls stale, and a second copy of 1560 written in YAML
# is the same defect as a second copy of the cron name - one moves, the other does not, and the drift is
# silent until a report is a day old. So the workflow asks this file for the number.
PRINT_FULL_LIMIT = "--print-full-limit" in sys.argv
SELF_TEST = "--self-test" in sys.argv
# The repos this check would read, so a CI reader reads the same ones instead of keeping a second list.
PRINT_REPOS = "--print-repos" in sys.argv


CACHE_DIR = "/downloads/.rf-cache"

# A SIDECAR READ IS A MEASUREMENT, NOT A WAIT. Each read gets a few seconds, and the whole block gets a
# budget, because 31 pairs x up to 3 tries x a 25s socket timeout is up to 38 minutes of a run that looks
# alive and answers nothing - measured 2026-12-25 05:58, the daily cross-check sat in poll() with 1 second
# of CPU in four minutes, and the same shape in CI would time the job out with no verdict at all. A read
# that does not answer inside its own timeout is recorded as could-not-measure and the block moves on.
SIDECAR_READ_TIMEOUT = int(os.environ.get("RF_SIDECAR_READ_TIMEOUT", "6"))
SIDECAR_BUDGET_SEC = int(os.environ.get("RF_SIDECAR_BUDGET", "90"))


class QuotaExhausted(Exception):
    pass


RF_TOKEN = os.environ.get("RF_TOKEN") or os.environ.get("GITHUB_TOKEN") or ""


def get(url, cache=True):
    """GET a JSON document, reusing the last body when the server says nothing changed.

    Two reasons this is not a plain urlopen. Unauthenticated GitHub allows 60 requests an hour and one
    walk of the two repos costs up to twenty, so a plain read ends in a 403 that reads like an outage -
    RF_TOKEN or GITHUB_TOKEN lifts that to the authenticated limit, which is why the check is not left to
    survive on a cache. And the Pages edge serves an older object of the feed for a while, so the feed
    read carries a per-run value. ETag/Last-Modified keep an unchanged list at one conditional request
    per page.

    The cache is only ever a conditional-request optimisation: a 304 reuses the body it asked about. It
    is never a fallback for a read that failed, because grading an older answer without saying so is the
    failure this file exists to refuse.
    """
    key = hashlib.sha1(url.encode()).hexdigest()
    path = os.path.join(CACHE_DIR, key + ".json")
    cached = {}
    if cache:
        try:
            with open(path) as fh:
                cached = json.load(fh) or {}
        except Exception:
            cached = {}
    headers = {"User-Agent": "datum-route-freshness"}
    if RF_TOKEN:
        headers["Authorization"] = "Bearer " + RF_TOKEN
    if cached.get("etag"):
        headers["If-None-Match"] = cached["etag"]
    if cached.get("last_modified"):
        headers["If-Modified-Since"] = cached["last_modified"]
    req = urllib.request.Request(url, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            if r.status == 304 and cached.get("body") is not None:
                return cached["body"]
            doc = json.loads(r.read().decode())
            if cache:
                try:
                    os.makedirs(CACHE_DIR, exist_ok=True)
                    with open(path, "w") as fh:
                        json.dump({"url": url, "etag": r.headers.get("ETag"),
                                   "last_modified": r.headers.get("Last-Modified"), "body": doc}, fh)
                except Exception:
                    pass
            return doc
    except urllib.error.HTTPError as e:
        if e.code == 304 and cached.get("body") is not None:
            return cached["body"]
        if e.code == 304:
            # A 304 with nothing cached means a conditional request we did not intend to make; read it
            # again with the conditional headers stripped rather than reporting the feed unreachable.
            plain_headers = {"User-Agent": "datum-route-freshness"}
            if RF_TOKEN:
                plain_headers["Authorization"] = "Bearer " + RF_TOKEN
            plain = urllib.request.Request(url, headers=plain_headers)
            with urllib.request.urlopen(plain, timeout=30) as r:
                return json.loads(r.read().decode())
        # A 429 IS ONLY GITHUB'S ALLOWANCE WHEN THE HOST IS GITHUB. Until 2026-12-22 every 429 anywhere in
        # this file was reported as "anonymous quota exhausted ... GitHub allows 60 requests an hour", so a
        # refusal from the feed's own host would have sent the next person to look at a GitHub token that
        # had nothing to do with it. Measured that day: the feed answered from cache while every path that
        # runs code answered 429. The GitHub reading is now scoped to GitHub, and anything else keeps its
        # own status for the caller to name.
        if e.code in (403, 429) and ("github.com" in url):
            remaining = e.headers.get("X-RateLimit-Remaining")
            when = ""
            try:
                when = ", reset at " + datetime.fromtimestamp(
                    int(e.headers.get("X-RateLimit-Reset")), timezone.utc).strftime("%H:%M:%SZ")
            except Exception:
                pass
            if remaining == "0" or e.code == 429 or "rate limit" in str(e.reason).lower():
                if RF_TOKEN:
                    raise QuotaExhausted("the authenticated GitHub read was refused (HTTP %d, remaining %s%s)"
                                         " - a token was present, so this is a limit or a permission, not the"
                                         " anonymous allowance" % (e.code, remaining or "unknown", when))
                raise QuotaExhausted("anonymous quota exhausted (no RF_TOKEN or GITHUB_TOKEN in this run, so"
                                     " GitHub allows 60 requests an hour and this walk needs up to 20 a run"
                                     + when + ")")
        raise


def release_repos_from_feed(feed):
    """The repositories the feed's own rows point at, so a product whose releases live elsewhere is read.

    REPOS is a fixed pair and it is right for the products that publish into aethon-desktop and
    redline-downloads. MAJLIS publishes into aethongroup/majlis-desktop, and until 2026-12-22 nothing here
    read that repository: its five rows had no release to compare against and printed as NO-RELEASES while
    the route served them correctly. Each row carries releases/download/<owner>/<repo>/<tag>/<file>, so the
    list is derived from what the feed says rather than extended by hand and forgotten.
    """
    found = []
    for pd in (feed.get("products") or {}).values():
        for row in ((pd or {}).get("platforms") or {}).values():
            if not isinstance(row, dict):
                continue
            m = re.search(r"github\.com/([^/]+)/([^/]+)/releases/download/", row.get("url") or "")
            if m:
                found.append("%s/%s" % (m.group(1), m.group(2)))
    return found


def releases(extra_repos=()):
    # A LIST READ BY THE GENERATOR'S OWN CURSOR READ, when the caller supplies it. The REST read below cannot
    # pass GitHub's 1,000-result ceiling at any scope - measured 2026-12-30: page 11 answered HTTP 422 - and the
    # generator owns the only complete read (tools/release/release-lists.mjs). So a CI run reads the lists there
    # and hands the result in, rather than this file growing a second read that could disagree with it.
    _rf = os.environ.get("RF_RELEASES_FILE") or ""
    if _rf:
        with open(_rf, encoding="utf-8") as fh:
            got = json.load(fh)
        if isinstance(got, dict):
            got = got.get("releases") or []
        if not isinstance(got, list) or not got:
            raise RuntimeError("the supplied release list at %s holds no releases, which is not a list that was "
                               "read - nothing is compared against an empty list" % _rf)
        return got
    out = []
    seen = []
    for repo in list(REPOS) + [r for r in extra_repos if r not in REPOS]:
        if repo in seen:
            continue
        seen.append(repo)
        # Read until a short page, not until page ten. The cap was 10 pages = 1,000 releases per repo, and
        # aethon-desktop passed 1,000 during 2026-12-13, so the check's own classification silently became a
        # subset: on 2026-12-14 it counted 139 differing names where the generator, reading 1,080 releases,
        # counted 163. Two instruments on different inputs is how one fact gets two values, so the read now
        # covers the same list and the hard stop is only a runaway guard.
        for page in range(1, 31):
            try:
                batch = get(f"https://api.github.com/repos/{repo}/releases?per_page=100&page={page}")
            except QuotaExhausted:
                raise
            except Exception as e:
                print(f"could not read {repo} page {page}: {e}", file=sys.stderr)
                raise
            if not batch:
                break
            out += batch
            if len(batch) < 100:
                break
    return out


INTEL_MARK = ("intel", "x64", "x86_64", "amd64")


# A CHECK THAT COULD NOT READ ITS INPUT MUST NOT PRINT A VERDICT ABOUT THE WORLD.
#
# Measured 2026-12-27 at 23:30: a run of this file with no release list read (its own line said "COMPARE: not
# run, no list read this run" and it exited 3) still printed "NO-RELEASES: 3 feed row(s) have no release
# matching the product's name" for maktab-library. With no list, every row has no release matching it - the
# sentence was true about the run and false about the fleet, and it sent a lane after three rows that were
# fine: the release exists, is published, and the router's own family table claims its tag. A tool that
# accuses healthy rows is worse than a tool that says nothing.
#
# So the two questions are separated here, as pure functions, because the shape is the thing to test:
#   * what to say about rows with no release, given whether a list was read at all;
#   * which lines a run that exits 3 must not have printed.
FINDING_SHAPES = re.compile(r"^(FAIL|NO-RELEASES|BEHIND|RED|DUPLICATE CLASSES|MISSING|STALE)\b")


def no_releases_line(gaps, rels, quiet=False):
    """The sentence for rows with no release, or None when there is nothing to say.

    No list read means the question was not asked, not that the answer is zero: that is a could-not-run with
    its own reason, and it must never wear the word NO-RELEASES.
    """
    if quiet or not gaps:
        return None
    if not rels:
        return ("COULD-NOT-RUN: %d feed row(s) have no release to compare against because no release list was "
                "read this run, so which rows have no release was not measured" % len(gaps))
    return "NO-RELEASES: %d feed row(s) have no release matching the product's name" % len(gaps)


def verdicts_leaked(lines, rc):
    """The finding-shaped lines a run printed while its exit code says it could not measure.

    This is the general rule, checked at exit rather than trusted to each call site: an exit code of 3 means
    "I could not do this", and a sentence that reads as a finding next to it is the defect this exists to
    make loud. The check cannot unprint what is already in the log, so it names what escaped, in the run
    that escaped it, instead of leaving the next reader to work out which of two contradictory sentences is
    the true one.
    """
    if rc != 3:
        return []
    return [ln for ln in lines if FINDING_SHAPES.match(ln.strip())]


def platform(name, siblings=()):
    """The platform a published file belongs to, or None when its name cannot say.

    A mac release carries two dmgs and only one of them usually says which it is. Until 2026-12-16 this
    read "arm"/"aarch" and called every other dmg mac-intel, so AL-HAYAT ROOM's pair -
    AlHayatRoom-1.5.23.dmg beside AlHayatRoom-1.5.23-intel.dmg - became two mac-intel entries. The mac
    row then had no newest release to compare against, so a feed with no mac row produced no finding at
    all: the absent row left nothing behind for a rows-only check to read. Measured on that product's
    1.5.23 pair. Two dmgs in one release are one pair: the one that says intel is intel, and a bare one
    beside it is the other build. Two bare dmgs name nothing, and None is the honest answer - the caller
    reports it instead of guessing a platform nobody typed.
    """
    n = name.lower()
    if n.endswith(".apk"):
        return "android"
    if n.endswith(".dmg"):
        if "arm" in n or "aarch" in n:
            return "mac"
        if any(m in n for m in INTEL_MARK):
            return "mac-intel"
        others = [str(x) for x in siblings if str(x).lower().endswith(".dmg") and x != name]
        if others and all(any(m in o.lower() for m in INTEL_MARK) for o in others):
            return "mac"
        return None if others else "mac-intel"
    if n.endswith(".exe"):
        return "windows"
    if n.endswith(".deb"):
        return "linux-deb"
    if n.endswith(".appimage"):
        return "linux"
    if n.endswith(".zip"):
        return "web"
    return None


HERE = os.path.dirname(os.path.abspath(__file__))
_TAG_FAMILIES = None


def tag_families(tags):
    """Ask the family rule which product and platform claim each tag.

    The rule is tools/release/tag-family.mjs, which reads the router's own familyMatch out of the Worker's
    source - the same function the download router uses to decide what a release belongs to. This tool used
    to answer the question itself with a string prefix ("does the tag start with the product's name"), and
    on 2026-12-18 the two answers differed on forge-web-vaacfd55: the prefix said forge, and every row that
    depended on the family was reported as NO-RELEASES. Two instruments with two ideas of what a valid tag
    is, over one fact. There is one rule now, and it is asked, not restated.

    None means the rule could not be asked - which is not "no family", and the caller says so.
    """
    global _TAG_FAMILIES
    if _TAG_FAMILIES is None:
        _TAG_FAMILIES = {}
    # Asked per tag set, and remembered: a caller that meets one new tag later must not get "no family"
    # from a cache that was filled before that tag existed. Measured on this file's own self-test - the
    # mac-pair case answered "no family" because an earlier case had primed the cache with other tags.
    want = {t for t in tags if t}
    missing = sorted(want - set(_TAG_FAMILIES))
    if missing:
        try:
            proc = subprocess.run([os.environ.get("NODE", "node"), os.path.join(HERE, "tag-family.mjs"), "--batch"],
                                  input="\n".join(missing), capture_output=True, text=True, timeout=120)
        except (OSError, subprocess.SubprocessError):
            return None
        if proc.returncode != 0:
            return None
        try:
            _TAG_FAMILIES.update(json.loads(proc.stdout or "{}"))
        except ValueError:
            return None
    return _TAG_FAMILIES


def family(products, tag, fname="", plat=None):
    """The product a tag belongs to, by the router's rule; longest matched prefix wins."""
    idx = tag_families([tag])
    if idx is None:
        return None
    hit = (idx.get(tag) or {})
    best, best_len = None, -1
    tie = []
    for prod, plats in hit.items():
        if products and prod not in products:
            continue
        if plat:
            prefix = plats.get(plat)
            if not prefix:
                continue
        else:
            prefix = max(plats.values(), key=len) if plats else ""
        if len(prefix) > best_len:
            best, best_len = prod, len(prefix)
            tie = []
        elif len(prefix) == best_len and best is not None and prod != best:
            # TWO FAMILIES CLAIM THE TAG WITH EQUAL RIGHT, and the tag alone cannot separate them. MAJLIS
            # publishes plain v-tags (v1.1.1) and the family rule reads a bare "v" as both majlis's and
            # redline's prefix; the first one met used to win, so MAJLIS's assets were attributed to
            # REDLINE and its own rows had no release at all. The file name is what separates them -
            # Majlis-1.1.1.dmg says majlis, REDLINE-Setup-0.8.57.exe says redline - so the tie is broken
            # on the file, and a tie the file cannot break returns None: a gap that names itself is honest,
            # a row graded against another product's release is not.
            tie = [best, prod] if not tie else tie + [prod]
    if best is not None and tie:
        low = (fname or "").lower()
        holders = [c for c in tie if low and low.startswith(c.lower())]
        if len(holders) == 1:
            return ALIAS.get(holders[0], holders[0])
        return None
    if best:
        return ALIAS.get(best, best)
    # The tag parsed into no family, so the FILE is asked next - and that is a different question, about an
    # asset name rather than a tag, so it keeps the older prefix reading: a payload-tagged release that
    # carries prism-v9999999-web.zip is a real web route and must be counted, which this file's self-test
    # asserts. The family rule answers what a TAG belongs to; a file name is not a tag.
    t = (fname or "").lower()
    if t:
        b, b_len = None, -1
        for prod in products or []:
            if t.startswith(prod) and len(prod) > b_len:
                b, b_len = prod, len(prod)
        if b:
            return ALIAS.get(b, b)
    return None


def build_id(*names):
    """The content-addressed build in an asset name or tag, e.g. prism-v6a28d02-web.zip -> v6a28d02.

    A build id is also carried WITHOUT its v when the tag puts a version in front of it: tonight's
    eon-web tag is eon-web-v1.12.34-d94bfc1b-s2acb5bf, where d94bfc1b is the build and 1.12.34 is the
    product version. Reading only the v-prefixed form made that tag's build read as the version, which is
    how the identity row came to demand a number in a file name that carries the id instead. So a bare
    hex token of seven or more characters also counts, as long as it is not the server token (s2acb5bf is
    prefixed with s and is not a build).
    """
    for n in names:
        low = (n or "").lower()
        m = re.search(r"(?:^|[-_/])(v[0-9a-f]{6,})(?=[-.\/]|$)", low)
        if m:
            return m.group(1)
        m = re.search(r"(?:^|[-_/])([0-9a-f]{7,12})(?=[-.\/]|$)", low)
        if m and re.search(r"[0-9]", m.group(1)) and re.search(r"[a-f]", m.group(1)):
            return m.group(1)
    return None


def version_in(name):
    """The dotted product version a tag or file name carries, or None."""
    m = re.search(r"(?:^|[-_/])v?(\d+\.\d+(?:\.\d+)?)(?=[-.\/]|$)", (name or "").lower())
    return m.group(1) if m else None


def identity(tag, file):
    """Does the asset name carry the build the tag names, and any version it states agree with the tag's?

    The rule, set on 2026-12-21: the build in the asset name must equal the build in the tag, and a version
    segment, WHEN THE NAME CARRIES ONE, must equal the tag's version. A missing version segment is not a
    failure - releases cut before the publish path started writing one legitimately have none - but a wrong
    one is: that is a name stating a number the tag does not.
    """
    tag_id, name_id = build_id(tag), build_id(file)
    if not tag_id:
        # A tag that names a VERSION and no build id is proved by that version, exactly as before: dropping
        # this fallback would move 81 rows from "proved by name" to "proved by tag identity" and make the
        # check weaker than it was, which is a worse outcome than the row it was meant to fix.
        tv = version_in(tag)
        if tv:
            return tv, None if tv in (file or "").lower() else "the name does not carry version %s" % tv
        return None, None  # neither a build nor a version: proved by tag identity, not by name
    # the same id is written with and without its leading v depending on the name shape (the tag
    # eon-web-v1.12.34-d94bfc1b-s2acb5bf names d94bfc1b; the asset eon-vd94bfc1b-web.zip carries vd94bfc1b),
    # so the comparison is on the id itself, not on the spelling of its prefix.
    norm = lambda t: t[1:] if t.startswith("v") else t
    if not name_id or norm(name_id) != norm(tag_id):
        return tag_id, "the name carries %s and the tag names %s" % (name_id or "no build", tag_id)
    tv, nv = version_in(tag), version_in(file)
    if nv and tv and nv != tv:
        return tag_id, "the name states version %s and the tag states %s" % (nv, tv)
    return tag_id, None


def build_token(tag, file):
    """The build identity a release tag names, and whether the asset name carries it.

    A count of duplicate names can only grow when a new name appears twice, so a regression back to a
    fixed name reuses a name that is already counted and leaves the count flat. Identity per row is the
    assertion; the count is a sanity reading beside it. See identity() for the rule.
    """
    b, why = identity(tag, file)
    return b, why is None and b is not None


def asset_items(rels):
    items = []
    for r in rels:
        if r.get("draft") or r.get("prerelease"):
            continue
        for a in r.get("assets", []):
            items.append({
                "name": a["name"],
                "tag": r["tag_name"],
                "published": r.get("published_at") or "",
                "size": a.get("size"),
                "digest": (a.get("digest") or "").lower() or None,
                "repo": (r.get("url") or "").split("/repos/")[-1].split("/releases")[0],
            })
    return items


def collisions(items):
    """Names carried by more than one asset whose contents differ."""
    by = collections.defaultdict(list)
    for it in items:
        by[it["name"].lower()].append(it)
    out = []
    for name, group in sorted(by.items()):
        if len(group) < 2:
            continue
        keys = {(g.get("digest") or f"size:{g.get('size')}") for g in group}
        if len(keys) > 1:
            out.append((name, group))
    return out


def write_full_table(found, served, path):
    """Every duplicated name and every occurrence, as markdown, for a File rather than the log."""
    lines = ["# File names published more than once with different contents",
             "",
             "Generated by route-freshness.py from the GitHub release list of aethon-group's repos.",
             "Each row is one published asset: the release tag, when it was published, its size and its sha256.",
             "The last column says whether the download feed serves that exact copy.",
             ""]
    for name, group in found:
        lines.append(f"## {name}")
        lines.append("")
        lines.append("| release tag | published | bytes | sha256 | in the feed |")
        lines.append("|---|---|---|---|---|")
        for g in group:
            dig = (g.get("digest") or "").split("sha256:")[-1]
            same_bytes = [s for s in served.get(name, []) if (s.get("sha256") or "").lower() == dig]
            same_tag = [s for s in same_bytes if s.get("tag") == g["tag"]]
            if same_tag:
                mark = f"served ({same_tag[0]['product']}/{same_tag[0]['platform']})"
            elif same_bytes:
                mark = "same bytes as the served copy"
            else:
                mark = "no"
            lines.append(f"| {g['tag']} | {g['published']} | {g.get('size')} | {dig or '-'} | {mark} |")
        lines.append("")
    lines.append(f"Total: {len(found)} names, {sum(len(g) for _, g in found)} published assets.")
    try:
        with open(path, "w") as fh:
            fh.write("\n".join(lines) + "\n")
    except OSError as e:
        # A PATH THAT CANNOT BE WRITTEN IS COULD-NOT-RUN, NOT A TRACEBACK. The default lives at
        # /downloads/route-duplicates-full.md, which is a local run's home and does not exist on a runner: the
        # first run of route-cross-check read both lists, printed every verdict, and ended in FileNotFoundError
        # (52688102142), which reads like a bug in the check rather than a path it was never given.
        print("COULD-NOT-RUN: the full duplicate table could not be written to %s (%s), so the counts above were "
              "measured but the table was not kept. Set ROUTE_FRESHNESS_TABLE to a directory this run can write."
              % (path, e))
        raise SystemExit(3)
    return path


def report_collisions(found, served, quiet=False):
    """Print each duplicated name with both sizes and both digests.

    Detail for every name that is content-addressed (a v<hash> in the name, so the
    name itself promises particular bytes) or that the feed serves; the rest are
    un-versioned names reused by every release (forge-setup.exe, manifest.json),
    listed with counts so they stay visible without burying the rows that matter.
    """
    detail, summary = [], []
    for name, group in found:
        if build_id(name) or name in served:
            detail.append((name, group))
        else:
            summary.append((name, group))
    for name, group in detail:
        basis = "digest" if all(g.get("digest") for g in group) else "size (an asset reported no digest)"
        # A DETAIL LINE THAT STATES A CONDITION MUST STATE ITS DISPOSITION IN THE SAME BREATH. Measured 2026-12-30:
        # five lines read "prism-vXXXXXX-web.zip is published 2 times with different contents" and stopped, while
        # the summary below said "no file name carries two different files" - both true, because those names are
        # published twice but not served, and a skimmer had to hold two sentences and work out which was about
        # serving. So the disposition is in the sentence, and the summary says SERVED.
        hits = served.get(name, [])
        disposition = ("none of these copies is served" if not hits
                       else "one of these copies is served by the feed, and the rest are not")
        print(f"DUPLICATE NAME: {name} is published {len(group)} times with different contents, compared on {basis}; "
              f"{disposition}")
        matched = False
        for g in group:
            dig = (g.get("digest") or "").split("sha256:")[-1]
            same_bytes = [s for s in hits if (s.get("sha256") or "").lower() == dig]
            same_tag = [s for s in same_bytes if s.get("tag") == g["tag"]]
            if same_tag:
                mark = "SERVED by the feed (%s/%s, tag %s)" % (same_tag[0]["product"], same_tag[0]["platform"], g["tag"])
            elif same_bytes:
                mark = "same bytes as the served copy, published under a different tag"
            else:
                mark = "not served"
            matched = matched or bool(same_bytes)
            print(f"  {g['tag']:28s} {g['published']:22s} {str(g.get('size')):>10} B  {g.get('digest') or '-':71s} {mark}")
        if hits and not matched:
            for h in hits:
                print(f"  the feed serves {h['product']}/{h['platform']} with sha256 {h.get('sha256')}, which matches none of the copies above")
    if summary and not quiet:
        print(f"ALSO DUPLICATED, un-versioned names reused by more than one release ({len(summary)}): " + ", ".join(f"{n} x{len(g)}" for n, g in summary[:12]) + (" ..." if len(summary) > 12 else ""))


def is_payload_name(name, group):
    """True for a name the payload publisher writes, false for an installer name.

    The payload class is the one that broke something: a payload release reused the web release's
    <product>-v<build>-web.zip, so one asset name carried two different files and "which file is the
    build" could not be answered from the release page. A payload's own files are named after its tag
    now, so any growth here is that failure returning. Installer names reused across releases are a
    different thing: untidy, but every route reads the newest release, so nothing points at the wrong
    file. They are counted separately and a growth there is expected until the installer lanes rename.
    """
    if name.endswith("-web.zip") or name.endswith("-manifest.json"):
        return True
    # Otherwise the name belongs to the payload class only when every copy was published by a payload
    # release. A name that a payload release shares with some other publisher (manifest.json, packs.tar.gz)
    # is not the payload publisher's to name, so it is counted with the rest.
    return bool(group) and all("-payload-" in (g.get("tag") or "") for g in group)


def reviewed_baseline(path, basis=None):
    """The reviewed class counts: a number with a date, a name and a reason attached.

    Refused when it carries no reviewer, no reason or no date, because an unreviewed number is the
    same as no number. Refused when it was measured on a different basis, because a class boundary
    that moved makes the old count incomparable rather than smaller.
    """
    try:
        with open(path) as fh:
            doc = json.load(fh) or {}
    except Exception:
        return {}
    if not (doc.get("payload") is not None and doc.get("other") is not None):
        return {}
    if not (doc.get("accepted_at") and doc.get("accepted_by") and doc.get("reason")):
        return {}
    if basis is not None and doc.get("basis") != basis:
        return {}
    return doc


def accept_baseline(path, classes, reason, accepted_by):
    """Write a reviewed number, and the reviewed NAMES with it. The only way the baseline moves, and it
    carries its own line.

    2026-12-13: the record held counts only, so a growth of three could be measured and not named - the run
    said "+3" and then dumped all seventy names, which is a red nobody can act on without an investigation.
    The names are recorded now, so the next growth prints the added ones and an acceptance can be written in
    one line instead of a search.
    """
    doc = {"payload": classes["payload"], "other": classes["other"],
           "total": classes["payload"] + classes["other"],
           "accepted_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
           "accepted_by": accepted_by, "reason": reason, "basis": classes["basis"],
           "measured_from_feed": classes["measured_from_feed"], "source": classes["source"],
           "payload_names": classes.get("payload_names") or [],
           "other_names": classes.get("other_names") or []}
    # THE ACCEPTANCE IS CHECKABLE, NOT ASSERTED. The names are the record; this is the digest of them, so a
    # reader can prove the file they are looking at is the one that was accepted rather than a later edit that
    # kept the counts. The stamp of the table it was measured from is measured_from_feed, beside it.
    doc["names_sha256"] = hashlib.sha256(
        "\n".join(sorted(doc["payload_names"] + doc["other_names"])).encode("utf-8")).hexdigest()
    try:
        with open(path) as fh:
            old = json.load(fh) or {}
        history = old.get("history") or []
        if old.get("payload") is not None:
            history.append({k: old.get(k) for k in
                            ("payload", "other", "total", "accepted_at", "accepted_by", "reason", "basis")})
        doc["history"] = history[-40:]
    except Exception:
        doc["history"] = []
    with open(path, "w") as fh:
        json.dump(doc, fh, indent=2)
    return doc


DUPFEED = os.environ.get("RF_DUPFEED", "https://datum-dl.pages.dev/duplicate-names.json")
# The source-stamp guard. On 2026-12-12 the hub rolled back to the previous day's deploy; every
# number in the feed came from a 25-hour-old generation, and installer/other read 86 - two BELOW the
# reviewed 88, which looks exactly like an improvement and was nothing of the kind. A green against a
# stale source is worse than no run, because it looks like coverage. So every run now says how old
# its source is, and refuses to be a green when the source is too old or has gone backwards.
RF_STATE = os.environ.get("RF_STATE", "/downloads/watch/route-freshness.state.json")
RF_MAX_AGE_MIN = int(os.environ.get("RF_MAX_AGE_MIN", "180"))
# A full read is refreshed by the daily cron, not by the half-hourly sweep, so the bound that applies to
# it is the full-read cadence - not 180 minutes, which was measured against a windowed source that was
# rewritten every generation. Since 2026-12-14 the served file is only ever a full read (a windowed
# generation writes duplicate-names.window.json instead), so this is the bound that applies in practice.
RF_MAX_AGE_FULL_MIN = int(os.environ.get("RF_MAX_AGE_FULL_MIN", "1560"))
# THE AGE LINE CARRIES ITS VERDICT, AND THE THRESHOLD COMES FROM THE CRON SET, NOT FROM A NUMBER TYPED HERE.
# Measured 2026-12-30: the hourly pass raised "no generation for 117 minutes" as a stopped generator, when the
# workflow's own clock asks for one every four hours (`37 */4 * * *`) and release arrivals reach it through
# feed-freshness's half-hourly sweep. A number without its threshold makes every reader supply the meaning, and
# the reader will supply the wrong one. So the bound is the longest gap the workflow's crons imply, plus this
# grace, and the alarm reads the same line rather than restating a figure of its own.
RF_GENERATION_GRACE_MIN = int(os.environ.get("RF_GENERATION_GRACE_MIN", "60"))
# Which age bound applies is a question about the lane, not about the file: the hourly run exists to be
# current, so it refuses at 180 minutes; the daily run is a wider sweep and may tolerate a day, so it uses
# 1560. Written per lane on 2026-12-16 after the script and the hourly wake's prompt disagreed about it -
# one said 180, the other 1560, and both were "the limit" depending on who read it.
# The generator's own run list. A stale source has two causes that used to print the same red: nobody
# asked the generator to run (the cron's delivery, which is GitHub's to have) and the generator ran and
# did not publish (ours). The only thing that separates them is the run list, so every run reads it.
RF_RUNS_URL = os.environ.get(
    "RF_RUNS_URL",
    # pagination-cap-ok: pagination-cap-ok: asks for runs of one workflow on one branch and takes the newest match, so 40 newer runs of the same workflow on the same branch would have to exist to move the answer
    "https://api.github.com/repos/aethongroup/aethon-desktop/actions/workflows/downloads-page.yml/runs?per_page=40")
# What counts as a run that could have taken a full read. The daily cron does it on its own; a dispatch
# does it only when it was asked to, and the run list does not carry inputs, so a dispatch is counted as
# a candidate and named as one - if it ran without the input the verdict says the run happened and the
# source did not move, which is true either way and is the fact a reader needs.
RF_FULL_READ_EVENTS = ("schedule", "workflow_dispatch")
RF_FAILED_CONCLUSIONS = ("failure", "timed_out", "startup_failure")
RF_MAX_CARRIED = int(os.environ.get("RF_MAX_CARRIED", "10"))
# The workflow file itself, for the cron set. The run list says a schedule run happened; only the file
# says which cron takes a full read, and those are different questions.
RF_WORKFLOW_URL = os.environ.get(
    "RF_WORKFLOW_URL",
    "https://raw.githubusercontent.com/aethongroup/aethon-desktop/main/.github/workflows/downloads-page.yml")
BUILD = os.environ.get("RF_BUILD", "https://datum-dl.pages.dev/build.json")


def _stamp(value):
    try:
        return datetime.strptime(value.replace("Z", "+00:00"), "%Y-%m-%dT%H:%M:%S.%f%z") \
            if "." in value else datetime.strptime(value.replace("Z", "+00:00"), "%Y-%m-%dT%H:%M:%S%z")
    except Exception:
        try:
            return datetime.fromisoformat(value.replace("Z", "+00:00"))
        except Exception:
            return None


def generator_runs():
    """The newest generator runs of any trigger, newest first, or {"error": why}.

    Reads the workflow's own run list rather than a state file, because the question is about the clock
    that asks for runs and only GitHub's list answers it. Anonymous reads work on this repo; a token is
    used when one is in the environment only to lift the rate limit. A read that fails returns an error
    and never an empty list - an empty list would read as "no runs happened", which is a claim about the
    clock made from data we do not have.
    """
    try:
        req = urllib.request.Request(RF_RUNS_URL, headers={"User-Agent": "route-freshness",
                                                           "Accept": "application/vnd.github+json"})
        token = os.environ.get("GITHUB_TOKEN") or os.environ.get("RF_TOKEN")
        if token:
            req.add_header("Authorization", "token " + token)
        with urllib.request.urlopen(req, timeout=20) as r:
            body = json.loads(r.read().decode() or "{}")
    except Exception as e:
        return {"error": f"the run list could not be read ({e})"}
    runs = []
    for r in body.get("workflow_runs") or []:
        c = _stamp(str(r.get("created_at") or ""))
        if c is None:
            continue
        runs.append({"id": r.get("id"), "event": r.get("event") or "?", "created": c,
                     "conclusion": r.get("conclusion"), "status": r.get("status"),
                     "finished": _stamp(str(r.get("updated_at") or "")) or c})
    if not runs:
        return {"error": "the run list answered with no run whose start time could be read"}
    runs.sort(key=lambda x: x["created"], reverse=True)
    # THE LAST RUN THAT ACTUALLY GENERATED. The newest run answers "is the clock firing"; a run that is
    # queued, cancelled or red wrote no document, so the age of the newest SUCCESS is the other question -
    # is the generator producing - and the two are not the same number.
    success = [r for r in runs if r.get("conclusion") == "success"]
    return {"runs": runs, "newest": runs[0], "last_success": success[0] if success else None}


def generator_age_fault(gen, doc_t=None, now=None, cadence=None, cadence_note=""):
    """(fault, fact, stale_reason) for the generator's own clock, read from the document it writes.

    A RUN'S OVERALL CONCLUSION IS NOT A GENERATION. Measured 2027-01-02 03:18: build.json was ten minutes old
    and every generation run since 18:18:14Z had written a document, but each one ended red in its site job (a
    look-digest refusal in the site's own repository) and the verdict job cascaded off it. The clock used to
    read the newest run whose conclusion was "success", so it printed "the last successful generation run
    finished 420 min ago ... the generator has stopped producing" about a generator that was producing every
    hour. A composite verdict over jobs that do not generate cannot answer whether anything generated, and a
    true-sounding sentence about a stopped generator costs a reader the hour it takes to disprove it.

    So the clock is the document's own stamp against the workflow's OWN cadence, which is what the source age
    already asserts. The run list is still read, and only to say which of two things was seen when the document
    is past the cadence: runs are firing and none of them wrote a document, or no run has started since the
    document was written. A quiet night is not a red - the 2026-12-25/26 windows of 95 and 94 minutes between
    generations sit far inside a 300 min cadence. A run that is red while the document is fresh is named in
    the fact line and is not this fault: its red belongs to whichever job failed, and that job has its own
    verdict in its own run.
    """
    now = now or datetime.now(timezone.utc)
    newest = None
    if gen and not gen.get("error"):
        newest = gen.get("newest")
    if cadence is None:
        return None, (f"the workflow's cadence was not read ({cadence_note or 'no read'}), so how old the "
                      f"document may be before the generator has stopped is UNMEASURED"), ""
    if doc_t is None:
        return None, ("the document's own stamp could not be read, so the generator's age was not measured - "
                      "which is not the same as a fresh one"), ""
    age = (now - doc_t).total_seconds() / 60.0
    doc_stamp = doc_t.strftime('%Y-%m-%dT%H:%M:%SZ')
    run_note = ""
    if newest is not None:
        run_note = (f"; the newest run {newest['id']} ({newest['event']}, "
                    f"{newest.get('conclusion') or newest.get('status')}) started "
                    f"{newest['created'].strftime('%Y-%m-%dT%H:%M:%SZ')}")
        if (newest.get("conclusion") or "") != "success":
            run_note += (", and that conclusion covers every job the run carries, including the ones that do "
                         "not generate, so it is not this clock")
    if age <= cadence:
        return False, (f"the document was written {doc_stamp}, {age:.0f} min ago, inside the {cadence} min "
                       f"cadence ({cadence_note}){run_note}"), ""
    fact = (f"the document was written {doc_stamp}, {age:.0f} min ago, past the {cadence} min cadence "
            f"({cadence_note}){run_note}")
    if newest is not None and newest.get("created") and newest["created"] > doc_t:
        reason = (f"runs are firing and none of them wrote a document: the newest run {newest['id']} "
                  f"({newest['event']}, {newest.get('conclusion') or newest.get('status')}) started "
                  f"{newest['created'].strftime('%Y-%m-%dT%H:%M:%SZ')}, and the document is still the one written "
                  f"{doc_stamp}, {age:.0f} min ago, past the {cadence} min cadence")
    else:
        started = newest['created'].strftime('%Y-%m-%dT%H:%M:%SZ') if newest is not None else "never"
        reason = (f"no run has started since the document was written: it was written {doc_stamp}, {age:.0f} min "
                  f"ago, past the {cadence} min cadence, and the newest run started {started}")
    return True, fact, reason


def print_generator_row(gen, now=None):
    """One line every run: when the generator last ran, whatever triggered it."""
    now = now or datetime.now(timezone.utc)
    if not gen or gen.get("error"):
        print(f"GENERATOR: unmeasured - {(gen or {}).get('error') or 'no read'}; when the generator last "
              f"ran was not measured this run")
        return
    n = gen["newest"]
    age = (now - n["created"]).total_seconds() / 60.0
    print(f"GENERATOR: newest run {n['id']} ({n['event']}, {n.get('conclusion') or n.get('status')}) started "
          f"{n['created'].strftime('%Y-%m-%dT%H:%M:%SZ')}, {age:.0f} min old")


_CRONS_MEMO = []


def workflow_crons():
    """The cron set the workflow carries on the default branch, and which of those it treats as a full read.

    A schedule run in the run list does not say WHICH cron fired it, and this workflow has carried more
    than one: an hourly sweep (removed 2026-12-20 in ad6ee5253) and the daily full read. A sweep run
    legitimately carries the previous full read forward, so counting any schedule run as "a run that
    could take a full read" would blame a run that never had that job - which is exactly the wrong
    sentence to hand someone at 06:00. The file says which cron takes the full read; read it there.
    """
    if _CRONS_MEMO:
        return _CRONS_MEMO[0]
    try:
        req = urllib.request.Request(RF_WORKFLOW_URL, headers={"User-Agent": "route-freshness"})
        with urllib.request.urlopen(req, timeout=20) as r:
            text = r.read().decode("utf-8", "replace")
    except Exception as e:
        return {"error": f"the workflow file could not be read ({e})"}
    crons = re.findall(r"^\s*-\s*cron:\s*['\"]?([^'\"\n]+)", text, re.M)
    # Which cron takes a full read is the cron that turns DATUM_FULL_RELEASE_LIST on. Matching every
    # `github.event.schedule == '...'` also caught the sweep step's own `if:` ('*/30 * * * *'), which
    # is the opposite fact - measured 2026-12-21, the first version printed three full-read crons for a
    # workflow that carries one.
    full = []
    for line in text.splitlines():
        if "DATUM_FULL_RELEASE_LIST" not in line:
            continue
        for c in re.findall(r"github\.event\.schedule\s*==\s*'([^']+)'", line):
            if c not in full:
                full.append(c)
    _CRONS_MEMO.append({"crons": crons, "full_read_crons": full})
    return _CRONS_MEMO[0]


def print_cron_row(crons_state):
    """One line every run: the crons the workflow carries today, and which one takes a full read."""
    if not crons_state or crons_state.get("error"):
        print(f"CRONS: unmeasured - {(crons_state or {}).get('error') or 'no read'}")
        return
    crons = crons_state.get("crons") or []
    full = crons_state.get("full_read_crons") or []
    print(f"CRONS: {len(crons)} cron(s) {crons or '[]'} | takes a full read: {full or 'none'}")


def _field_gap_minutes(field, unit, wrap):
    """The longest gap, in minutes, that one cron field implies. Handles *, */N, lists and plain numbers."""
    f = (field or "").strip()
    if f in ("*", "?"):
        return unit
    if f.startswith("*/"):
        try:
            n = int(f[2:])
        except ValueError:
            return None
        return unit * max(n, 1) if unit > 1 else max(n, 1)
    vals = []
    for part in f.split(","):
        part = part.strip()
        if "-" in part:
            a, _, b = part.partition("-")
            try:
                a, b = int(a), int(b)
            except ValueError:
                return None
            if b < a:
                b += wrap
            vals.extend(range(a, b + 1))
        else:
            try:
                vals.append(int(part))
            except ValueError:
                return None
    if not vals:
        return None
    vals = sorted({v % wrap for v in vals})
    gaps = [(vals[(i + 1) % len(vals)] - vals[i]) % wrap or wrap for i in range(len(vals))]
    return max(gaps) * unit


def generation_cadence(crons_state):
    """(threshold minutes, note) for "how old may the stamp be before the generator has stopped".

    The bound is the workflow's OWN clock - the longest gap its crons imply - plus the grace above. The
    half-hourly feed-freshness sweep is named in the note because it dispatches this workflow when the live
    feed is behind a published release, which is why a real gap is usually shorter than the clock, and why a
    gap inside the clock is not a finding.
    """
    if not crons_state or crons_state.get("error"):
        return None, f"the workflow's cron set was not read ({(crons_state or {}).get('error') or 'no read'})"
    crons = crons_state.get("crons") or []
    if not crons:
        return None, "the workflow carries no cron, so there is no clock to judge the age against"
    gaps = []
    for c in crons:
        parts = c.split()
        if len(parts) < 5:
            continue
        minute_gap = _field_gap_minutes(parts[0], 1, 60)
        hour_gap = _field_gap_minutes(parts[1], 60, 24)
        if hour_gap is None:
            continue
        # every-hour crons are driven by their minute field; a fixed hour is driven by the hour field
        gaps.append(minute_gap if parts[1].strip() in ("*", "?") and minute_gap else hour_gap)
    if not gaps:
        return None, f"none of the workflow's crons ({crons}) could be read as a gap"
    longest = max(gaps)
    return longest + RF_GENERATION_GRACE_MIN, (
        f"the workflow's longest cron gap is {longest} min ({', '.join(crons)}) plus a {RF_GENERATION_GRACE_MIN} min grace; "
        f"release arrivals reach it through feed-freshness's half-hourly sweep, which dispatches this workflow only "
        f"when the live feed is behind a published release")


def classify_publish(jobs):
    """Did this run publish a generation: 'published', 'skipped', or 'unknown'.

    A GREEN RUN IS NOT A GENERATION. Measured 2026-12-23: eight downloads-page runs sat queued behind one
    concurrency group, the newest completed one was green, and it had skipped both the page and the deploy
    jobs because a newer commit had superseded it - so a reader counting runs saw a healthy clock while the
    served feed went past its own staleAfter. A skipped publish is a named outcome, not a green.
    """
    names = {}
    for j in jobs or []:
        if isinstance(j, dict):
            names[str(j.get("name") or "")] = str(j.get("conclusion") or j.get("status") or "")
    if not names:
        return "unknown"
    for name, state in names.items():
        low = name.lower()
        if (low.startswith("deploy") or low.startswith("site")) and state == "success":
            return "published"
    page = [st for name, st in names.items() if name.lower().startswith("page")]
    dep = [st for name, st in names.items() if name.lower().startswith("deploy") or name.lower().startswith("site")]
    if page and all(st in ("skipped", "success") for st in page) and dep and all(st == "skipped" for st in dep):
        return "skipped"
    return "unknown"


def run_jobs(run_id):
    """One run's job list, or None when it could not be read."""
    url = "https://api.github.com/repos/aethongroup/aethon-desktop/actions/runs/%s/jobs" % run_id
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "route-freshness",
                                                   "Accept": "application/vnd.github+json"})
        token = os.environ.get("GITHUB_TOKEN") or os.environ.get("RF_TOKEN")
        if token:
            req.add_header("Authorization", "token " + token)
        with urllib.request.urlopen(req, timeout=20) as r:
            body = json.loads(r.read().decode() or "{}")
        return body.get("jobs")
    except Exception:
        return None


def staleness_verdict(age, limit, gen, source_stamp, crons_state=None, now=None, published=None):
    """Which kind of staleness this is: the clock that asks for a run, or the run itself.

    Returns (word, lines). The word is one of FRESH, STALE SOURCE, NO VERDICT, GENERATOR RAN, SOURCE DID NOT MOVE,
    RUN SINCE THE SOURCE, FULL READ NOT PROVEN, SCHEDULER GAP, UNMEASURED.

    Three rules keep this honest, and each of them exists because the simpler version was wrong:
      * The run list cannot say which cron fired a schedule run, so a schedule run is not by itself proof
        that a full read was due. When the workflow carries more than one cron, the answer is the honest
        "full read not proven" rather than a defect blamed on the wrong run.
      * A dispatch may or may not have asked for the full read (its inputs are not in the run list), so
        it lands in the same honest bucket.
      * When the run list could not be read the answer is UNMEASURED, never a scheduler gap: "nobody
        asked me to run" is a claim about a list we did not see.
    """
    if age <= limit:
        return "FRESH", []
    if not gen or gen.get("error"):
        why = (gen or {}).get("error") or "the run list was not read"
        return "UNMEASURED", [f"VERDICT: UNMEASURED - {why}, so whether this staleness is a scheduler gap "
                              f"or a generator defect was not measured. The source is stale either way."]
    now = now or datetime.now(timezone.utc)
    # THE RUN THAT IS ASKING DOES NOT COUNT AS EVIDENCE ABOUT ITSELF. Measured 2026-12-27 on run 52093505269: the
    # step failed because the duplicate report was stale, and the verdict then reported "18 run(s) started after the
    # source was written concluded failure (newest 52093505269 ...)" - one of the eighteen being the run that was
    # failing on the staleness it was reporting. An alarm is not a fire, and a count that includes the alarm inflates
    # the very number it is explaining. The current run is excluded by its id, which Actions always provides.
    own_run = (os.environ.get("GITHUB_RUN_ID") or "").strip()
    runs = [r for r in (gen.get("runs") or []) if not own_run or str(r.get("id")) != own_run]
    since = [r for r in runs if source_stamp is not None and r["created"] > source_stamp]
    failed = [r for r in since if (r.get("conclusion") or "") in RF_FAILED_CONCLUSIONS]
    asked = [r for r in since if r.get("event") in RF_FULL_READ_EVENTS]
    if failed:
        # STALE SOURCE AND FAILING RUNS ARE TWO FACTS, AND THE FIRST ONE IS THE ONE THAT STOPS THE CHECK.
        # Measured 2026-12-27: duplicate-names.json was frozen at 2026-12-26T07:04:24.682Z, 1649 minutes
        # against a 1560 limit, and this branch reported "VERDICT: RUNS FAILED - 17 run(s) ... The cause is
        # the run, not the clock" - a verdict about the routes, issued by a check that had measured none of
        # them. A reader takes that as "the routes are broken"; the honest sentence is that the source is
        # too old to measure anything, and the failed runs are where to look for the cause. Both are said,
        # and only the first is a verdict.
        n = failed[0]
        return "STALE SOURCE, NO VERDICT", [
            f"VERDICT: STALE SOURCE, NO VERDICT - duplicate-names.json is {age:.0f} min old against the "
            f"{limit} min limit, so nothing about the routes was measured and no verdict about them is issued "
            f"here. {len(failed)} run(s) started after the source was written concluded {n.get('conclusion')} "
            f"(newest {n['id']} at {n['created'].strftime('%Y-%m-%dT%H:%M:%SZ')}); that is a fact about those "
            f"runs and where to look for the cause, not a finding about the routes."]
    # A RUN THAT PUBLISHED NOTHING IS NOT A GENERATION. Before blaming the clock or the run, ask the newest
    # few green runs whether any of them actually published: eight serialised runs on 2026-12-23 all came
    # back green having skipped the page and the deploy, and the feed went stale behind a queue of them.
    if published:
        recent = [r for r in since if (r.get("conclusion") or "") == "success"][:3]
        states = [(r["id"], published.get(r["id"])) for r in recent]
        known = [(i, st) for i, st in states if st in ("skipped", "published")]
        if known and all(st == "skipped" for _i, st in known):
            return "NO-OP GREENS", [
                f"VERDICT: NO-OP GREENS - {len(known)} run(s) started after the source was written concluded "
                f"success and published nothing (the page and deploy jobs were skipped, so each was superseded "
                f"before it ran). A count of runs says nothing about generations: the clock asked and the "
                f"queue answered, and the served file is still "
                f"{source_stamp.strftime('%Y-%m-%dT%H:%M:%SZ') if source_stamp else 'unknown'}. The cause is "
                f"the queue, not the clock and not the generator."]
    if asked:
        n = asked[0]
        when = n["created"].strftime("%Y-%m-%dT%H:%M:%SZ")
        known = bool(crons_state) and not crons_state.get("error")
        crons = (crons_state or {}).get("crons") or []
        full = (crons_state or {}).get("full_read_crons") or []
        if known and n["event"] == "schedule" and full and len(crons) == len(full):
            return "GENERATOR RAN, SOURCE DID NOT MOVE", [
                f"VERDICT: GENERATOR RAN, SOURCE DID NOT MOVE - run {n['id']} (schedule) started {when}, "
                f"after this source was written, and the served file is still stamped "
                f"{source_stamp.strftime('%Y-%m-%dT%H:%M:%S.%fZ') if source_stamp else 'unknown'}. Every cron "
                f"in the workflow takes a full read ({full}), so that run was one and did not publish. That is ours."]
        why = ("a dispatch may not have asked for the full read (its inputs are not in the run list)"
               if n["event"] == "workflow_dispatch"
               else (f"the workflow carries {len(crons)} cron(s) {crons} and only {full or 'none'} takes a "
                     f"full read, so a schedule run may have been another one"
                     if known else f"the workflow's cron set was not read ({(crons_state or {}).get('error')})"))
        return "RUN SINCE THE SOURCE, FULL READ NOT PROVEN", [
            f"VERDICT: RUN SINCE THE SOURCE, FULL READ NOT PROVEN - run {n['id']} ({n['event']}) started {when}, "
            f"after this source was written, and the file did not move, but {why}. Not evidence of a defect on "
            f"its own; check whether that run was due to take a full read."]
    newest = gen.get("newest") or {}
    nage = (now - newest["created"]).total_seconds() / 60.0 if newest.get("created") else None
    when = (f"the newest run of any trigger is {newest['id']} ({newest['event']}), {nage:.0f} min old"
            if nage is not None else "no run could be dated")
    crons_note = ""
    if crons_state and not crons_state.get("error"):
        crons = crons_state.get("crons") or []
        full = crons_state.get("full_read_crons") or []
        if not full:
            crons_note = (f" The workflow carries no cron that takes a full read ({crons or 'no cron at all'}), "
                          f"so nothing will refresh this source on a clock.")
        else:
            crons_note = f" The full-read cron is {full}."
    return "SCHEDULER GAP", [
        f"VERDICT: SCHEDULER GAP - no run of any trigger has started since this source was written, and "
        f"nothing failed: {when}.{crons_note} Nothing of ours is broken in the runs themselves; the clock "
        f"that asks the generator to run did not fire, or the cron that did it is gone. Refresh on demand "
        f"with a workflow_dispatch of downloads-page.yml with full_release_list=true, which is a different "
        f"concurrency group and is not evicted by pushes."]


def carry_probe(carry_names, repo="aethongroup/aethon-desktop", limit=8):
    """Ask the release API whether each carried tag is a published release.

    A full read reads every published, non-draft, non-prerelease release, so a carried tag should answer
    404 (a draft is unreachable by tag, and so is a removed release). A tag that answers 200 with draft
    false and prerelease false is a published release the generation did not read: that is a hole in a
    file that says full_read, and it is the one case worth a red. An answer we could not get is
    unmeasured and is never counted either way.
    """
    hole, consistent, unmeasured = [], [], []
    for c in carry_names[:limit]:
        for tag in (c.get("tags") or []):
            url = f"https://api.github.com/repos/{repo}/releases/tags/{urllib.parse.quote(tag)}"
            try:
                req = urllib.request.Request(url, headers={"User-Agent": "route-freshness",
                                                           "Accept": "application/vnd.github+json"})
                token = os.environ.get("GITHUB_TOKEN") or os.environ.get("RF_TOKEN")
                if token:
                    req.add_header("Authorization", "token " + token)
                with urllib.request.urlopen(req, timeout=15) as r:
                    body = json.loads(r.read().decode() or "{}")
            except urllib.error.HTTPError as e:
                if e.code == 404:
                    consistent.append(tag)
                else:
                    unmeasured.append(tag)
                continue
            except Exception:
                unmeasured.append(tag)
                continue
            if body.get("draft") or body.get("prerelease"):
                consistent.append(tag)
            else:
                hole.append(tag)
    return hole, consistent, unmeasured


def read_build_stamp():
    """The generation's own clock, as build.json states it. Returns (stamp_or_None, error_or_None)."""
    try:
        with urllib.request.urlopen(urllib.request.Request(BUILD, headers={"User-Agent": "route-freshness"}),
                                    timeout=20) as r:
            return (str((json.loads(r.read().decode() or "{}") or {}).get("generated") or "") or None), None
    except Exception as e:
        return None, str(e)


def source_clock(build_stamp, dup_stamp, now=None):
    """WHICH DOCUMENT ANSWERS "HAS THE GENERATOR RUN": build.json, and how old each document is.

    build.json is the document a generation writes on every publish, so it is the clock. duplicate-names.json
    is a DAILY full read that every generation in between carries forward, so its age answers a different
    question - how stale the duplicate report is - and it must never decide whether the generator ran.

    Measured 2027-01-01 04:48: build.json 2027-01-01T02:34:04.520Z (14 min old), duplicate-names.json
    2026-12-31T21:22:12.738Z (326 min old), every route serving the newest published release - and this
    check printed "PAST the cadence the generator is asked for ... so the generator has stopped" about a
    feed that had been published fourteen minutes earlier.
    """
    now = now or datetime.now(timezone.utc)
    t_build = _stamp(str(build_stamp or ""))
    t_dup = _stamp(str(dup_stamp or ""))
    return {
        "stamp": (str(build_stamp) if build_stamp else None),
        "t": t_build,
        "age": ((now - t_build).total_seconds() / 60.0) if t_build is not None else None,
        "dup_stamp": (str(dup_stamp) if dup_stamp else None),
        "dup_t": t_dup,
        "dup_age": ((now - t_dup).total_seconds() / 60.0) if t_dup is not None else None,
    }


def source_age_line(age, limit, kind, lane, cadence, cadence_note):
    """The one line that says whether the generator has run, from the age of build.json."""
    if cadence is None:
        return (f"SOURCE AGE: {age:.0f} min old, within the {limit} min limit for a {kind} source on the {lane} - "
                f"but whether that is the generator's cadence or a stopped generator is UNMEASURED: {cadence_note}")
    if age <= cadence:
        return (f"SOURCE AGE: {age:.0f} min old, within the {limit} min limit for a {kind} source on the {lane}, and "
                f"within the cadence the generator is asked for ({cadence} min: {cadence_note}) - so this age is the "
                f"clock working, not a stopped generator")
    return (f"SOURCE AGE: {age:.0f} min old, within the {limit} min limit for a {kind} source on the {lane}, but "
            f"PAST the cadence the generator is asked for ({cadence} min: {cadence_note}) - so the generator has "
            f"stopped, or its clock is being missed")


def dupfeed_carry_clause(lag, windowed):
    """WHY the duplicate report is older than the feed, in the feed's own words - or that it is unexplained.

    A generation that reads a WINDOWED release list cannot write the served duplicate report: writeFeedPair()
    in duplicate-names.mjs writes the window under its own name and carries the last FULL read into the tree,
    so the served duplicate-names.json keeps the older stamp while build.json and versions.json carry the new
    one. That is a carry by design, and versions.json's own release_list.complete says which kind of read the
    generation took. A generation that read the FULL list and still left the duplicate report behind is the
    other shape: not a carry, and the line says so rather than leaving a reader to guess.
    """
    if lag <= 0:
        return ""
    if windowed:
        return (" - the feed's own document says this generation read a WINDOWED release list, so the older "
                "duplicate report is the last full read carried into this tree by design, not a stalled document")
    return (" - and the feed's own document says this generation read the FULL release list, so an older "
            "duplicate report is not a carry: this generation wrote build.json and left the duplicate report "
            "behind, which is the shape to explain")


def source_stamp_guard(dupfeed, feed=None):
    """Return None to carry on, or 3 when the source cannot be trusted for a verdict this run.

    `feed` is the versions.json this run read. Its own release_list says whether the generation that published
    it read the full release list or a window, which is what separates a carried duplicate report from a stalled
    one; without it this check could only say "older" and leave the reader to guess which.
    """
    if not dupfeed:
        return None
    build_stamp, build_err = read_build_stamp()
    clock = source_clock(build_stamp, dupfeed.get("generated"))
    if clock["t"] is None:
        print(f"SOURCE STAMP UNREADABLE: build.json generated={build_stamp!r}"
              + (f" (the read failed: {build_err})" if build_err else "")
              + ", so how old this run's source is cannot be measured - not a green")
        return 3
    gen, t, age = clock["stamp"], clock["t"], clock["age"]
    print(f"SOURCE: build.json generated {gen} ({age:.0f} min old)")
    if clock["dup_t"] is None:
        print(f"DUPLICATE SOURCE STAMP UNREADABLE: duplicate-names.json generated={clock['dup_stamp']!r}, so how "
              f"stale the duplicate report is cannot be measured and the duplicate question is not answered "
              f"this run - not a green")
        return 3
    print(f"DUPLICATE SOURCE: duplicate-names.json generated {clock['dup_stamp']} "
          f"({clock['dup_age']:.0f} min old) - a separate fact from the generator's clock above")
    gen_runs = generator_runs()
    print_generator_row(gen_runs)
    # THE GENERATOR'S OWN CLOCK, read from the document it writes against the workflow's own cadence. It is NOT
    # the newest run's conclusion: a conclusion covers every job the run carries, and on 2027-01-02 a generator
    # producing every hour read as stopped because each run's site job failed in the site's own repository.
    crons_state = workflow_crons()
    _gen_cad, _gen_cad_note = generation_cadence(crons_state)
    generator_stale, generator_age_line, generator_stale_reason = generator_age_fault(
        gen_runs, doc_t=clock["t"], cadence=_gen_cad, cadence_note=_gen_cad_note)
    print(f"GENERATOR AGE: {generator_age_line}")
    print_cron_row(crons_state)
    try:
        state = json.load(open(RF_STATE))
    except Exception:
        state = {}
    last = _stamp(str(state.get("last_generated") or ""))
    full_read = dupfeed.get("full_read") is not False
    daily = bool(os.environ.get("RF_LIST_READ"))
    # The limit follows the SOURCE's cadence, not the lane's mood. A full read is written once a day by
    # the 03:37Z schedule, so a full-read source is inside its cadence until the next one is due - 1,560
    # minutes, whichever lane is reading it. The 180-minute bound belongs to a windowed source, which was
    # rewritten every generation. Measured 2026-12-16: the served file is a full read taken at 04:16:23Z
    # by schedule run 49716782202, and every generation since carried it forward, so a 180-minute limit
    # would have redded this lane for 23 hours of every day on a source that is doing exactly what it
    # says. What bounds staleness inside the day is carried_forward, below.
    limit = RF_MAX_AGE_FULL_MIN if full_read else RF_MAX_AGE_MIN
    kind = "full read" if full_read else "windowed"
    lane = "daily cross-check" if daily else "hourly run"

    # --- the feed's own stamp, and how much of this report was carried rather than read -----------
    # The first version of this rule refused whenever build.json was newer than duplicate-names.json.
    # That was wrong, and the code says so plainly: writeFeedPair() in duplicate-names.mjs only ever
    # writes a FULL read to the served path, and a windowed generation writes duplicate-names.window.json
    # and carries the last full read into the tree. The served file is therefore a DAILY full read by
    # design (03:37Z schedule), and "the feed is newer" is its normal state for the rest of the day.
    # Measured 2026-12-16: schedule run 49716782202 at 04:15:41Z produced the 04:16:23Z stamp, and every
    # generation since carried it forward. A rule that reds 23 hours a day is a rule nobody reads.
    #
    # What actually says how stale this report is, in its own words, is carried_forward: the names this
    # generation did not read and carried instead. That is the number to bound, and it is state against
    # state rather than a clock.
    # HOW FAR THE DUPLICATE REPORT SITS FROM THE FEED is still worth printing: it says how much of the
    # duplicate question was answered by a document older than the feed it describes. It is not the clock,
    # and it does not make the generator stale.
    _lag = clock["dup_age"] - age          # positive when the duplicate report is OLDER than the feed
    _windowed = ((feed or {}).get("release_list") or {}).get("complete") is False
    print(f"DUPFEED: duplicate-names.json is {abs(_lag):.0f} min "
          f"{'behind' if _lag > 0 else 'ahead of'} the feed it describes "
          f"(feed {gen}, duplicate report {clock['dup_stamp']})"
          + dupfeed_carry_clause(_lag, _windowed))
    carried = (dupfeed.get("carried_forward") or {})
    carried_total = sum(int(carried.get(k) or 0) for k in ("payload", "installer"))
    print(f"CARRY: {carried_total} name(s) carried forward unread this generation "
          f"(payload {carried.get('payload', 0)}, installer {carried.get('installer', 0)}, "
          f"partially read {carried.get('partiallyRead', 0)})")
    if dupfeed.get("full_read_means"):
        print(f"FULL READ MEANS: {dupfeed['full_read_means']}")
    carry_names = dupfeed.get("carried_names") or []
    if carried_total and not carry_names:
        if dupfeed.get("full_read_means"):
            print(f"FAIL: {carried_total} name(s) are carried forward and the file does not name them, so "
                  f"what this generation did not read cannot be checked - not a green")
            return 1
        # A FILE WRITTEN BEFORE THE FIELD EXISTED IS NOT A FAILURE. The named list and full_read_means
        # shipped together in 132a01d64; a generation from an older tree carries the count and no names,
        # and demanding the field of it would red every run between the commit and the next publish -
        # measured 2026-12-21, 16 minutes of exactly that. The rule binds the shape that claims it.
        print(f"CARRY NAMES: not in this file - it predates the named list (no full_read_means), so the "
              f"{carried_total} carried name(s) are a count without a name until the next generation "
              f"publishes from the tree that writes them")
    if carry_names:
        print("CARRY NAMES: " + " | ".join(
            f"{c.get('name')} ({c.get('cls')}) <- {', '.join(c.get('tags') or []) or 'NO TAG RECORDED'}"
            for c in carry_names))
        hole, consistent, unmeasured = carry_probe(carry_names)
        print(f"CARRY REASON: {len(carry_names)} carried name(s) | {len(consistent)} tag(s) are not a "
              f"published release now (consistent with a draft or a removed release, which a full read "
              f"does not read) | {len(hole)} published but unread | {len(unmeasured)} unmeasured")
        if hole:
            print(f"FAIL: {len(hole)} carried tag(s) are published releases this generation did not read "
                  f"({', '.join(hole)}) - that is a hole in a file that says full_read")
            return 1
    if carried_total > RF_MAX_CARRIED:
        print(f"FAIL: {carried_total} name(s) were carried forward unread, past the reviewed "
              f"{RF_MAX_CARRIED} - the full read that answers the duplicate question is not keeping up "
              f"with the feed, so the counts below describe a set that excludes them")
        return 1
    if clock["dup_age"] > limit:
        # A STALE SOURCE IS A RED, NOT A COULD-NOT-RUN. Measured 2026-12-15/16: the source was frozen at
        # 2026-12-15T05:22:51.934Z because the deploy that publishes it had failed, this branch answered exit 3
        # for hours, and a could-not-run is the one verdict nobody acts on - the lane went quiet instead of
        # saying its input had died. The line names the file, the stamp it is frozen at and its age, so a reader
        # knows which input to chase without reading this code.
        print(f"FAIL: the duplicate report is stale - duplicate-names.json is frozen at generated "
              f"{clock['dup_stamp']}, {clock['dup_age']:.0f} min old, past the {limit} min limit for a {kind} "
              f"source. The check is measuring nothing "
              f"until that file is regenerated; the generator is tools/release/duplicate-names.mjs and it is "
              f"published by the downloads-page deploy.")
        # The red above is the same red for two different faults. Name which one this is, from the run
        # list, so the morning's first reader knows whether to wait for a clock or fix a run.
        # Only when the source is stale: ask the newest green runs whether any of them published, so a
        # queue of skipped runs is named as a queue rather than read as a clock that stopped.
        _pub = None
        if gen_runs and not gen_runs.get("error"):
            _recent = [r for r in (gen_runs.get("runs") or [])
                       if t is not None and r["created"] > t and (r.get("conclusion") or "") == "success"][:3]
            if _recent:
                _pub = {}
                for _r in _recent:
                    _jobs = run_jobs(_r["id"])
                    _pub[_r["id"]] = classify_publish(_jobs) if _jobs is not None else "unknown"
        _word, _lines = staleness_verdict(clock["dup_age"], limit, gen_runs, clock["dup_t"], crons_state,
                                          published=_pub)
        for _l in _lines:
            print(_l)
        return 1
    _cad, _cad_note = generation_cadence(crons_state)
    print(source_age_line(age, limit, kind, lane, _cad, _cad_note))
    if last is not None and t < last:
        print(f"SOURCE WENT BACKWARDS: {state.get('last_generated')} -> {gen} - the deploy is older than "
              f"one already seen, so every number below describes an older state; not a green")
        return 3
    # A source that suddenly covers less is a different source, not an improvement. On 2026-12-13 the
    # generator's own report went from 73 release rows and 161 differing names to 57 rows and 15 names
    # in one generation - a 90% drop that no cleanup could produce, and one this check would otherwise
    # have called a fall to accept. Coverage below 90% of what was last seen stops the run.
    rows = len(dupfeed.get("newest") or [])
    last_rows = int(state.get("last_rows") or 0)
    if last_rows and rows < last_rows * 0.9:
        print(f"SOURCE COVERAGE DROPPED: {last_rows} release rows -> {rows} (below 90% of what was last seen) - "
              f"this is a shorter read, not a cleaner tree; not a green")
        return 3
    try:
        state["last_rows"] = max(rows, int(state.get("last_rows") or 0))
        state["last_generated"] = gen
        json.dump(state, open(RF_STATE, "w"), indent=2)
    except Exception:
        pass
    return None


def _stamp(value):
    """An ISO-8601 Z timestamp as a datetime, or None when it cannot be read.

    Both shapes in use are accepted: published times carry whole seconds, the feed's own generation
    carries milliseconds.
    """
    if not isinstance(value, str) or not value:
        return None
    for fmt in ("%Y-%m-%dT%H:%M:%SZ", "%Y-%m-%dT%H:%M:%S.%fZ"):
        try:
            return datetime.strptime(value, fmt).replace(tzinfo=timezone.utc)
        except Exception:
            continue
    return None


def per_product_coverage(feed, dupfeed):
    """A hole that moves between products is still a hole - but a platform that did not exist yet is not.

    On 2026-12-13 the duplicate report's per-product rows moved around between generations while the
    total stayed short: cortex 1 -> 5, ferry 6 -> 0, eon 7 -> 1, and almahdy / cortex-full / stash had
    no row at all in either generation. A product missing from this report has its duplicate names
    unchecked, so a run over it is not green however healthy the rest looks.

    The report is a DAILY full read and the feed moves hourly, so counting rows against the feed's
    current platform count reds on the source's own cadence: on 2026-12-16 alhayat-room published its
    first mac and mac-intel builds at 08:26 against a report read at 04:16, and the count rule called
    that a blind spot when the read had covered every platform that existed when it ran. The question
    that separates a hole from a lag is whether the read could have seen the row, so a platform whose
    feed row was published after the report's own generated stamp is printed as explained and left out
    of the expectation. What remains: a product with no row at all, or two or more of its expected
    platforms missing, is a blind spot and stops the run. One missing expected platform is printed and
    not graded - one row is a read boundary.
    """
    if not dupfeed or not isinstance(feed, dict):
        return None
    read_at = _stamp(dupfeed.get("generated"))
    have, rows = {}, {}
    # tag/file -> the products the report read that row under. An alias product (ORBIT is ORION under its
    # previous name) has no releases of its own, so the report can only carry its rows under the product
    # that published them; this map is what lets that be checked rather than assumed.
    covers = {}
    for r in (dupfeed.get("newest") or []):
        if not isinstance(r, dict):
            continue
        prod = r.get("product")
        if not prod:
            continue
        rows[prod] = rows.get(prod, 0) + 1
        plat = r.get("platform")
        if plat:
            have.setdefault(prod, set()).add(plat)
        key = (r.get("tag"), r.get("file"))
        if key[0] and key[1]:
            covers.setdefault(key, set()).add(prod)
    holes, explained, aliased = [], [], []
    for prod, body in (feed.get("products") or {}).items():
        plats = ((body or {}).get("platforms") or {})
        if not plats:
            continue
        expected = set()
        for plat, row in plats.items():
            pub = _stamp((row or {}).get("published")) if isinstance(row, dict) else None
            if pub is not None and read_at is not None and pub > read_at:
                explained.append((prod, row.get("published")))
                continue
            expected.add(plat)
        if not expected:
            continue
        if not rows.get(prod):
            # AN ALIAS PRODUCT HAS NO RELEASES OF ITS OWN, SO THE REPORT CANNOT HAVE A ROW FOR IT - and that
            # is not a hole if every row the feed serves under its name is a row the report already read
            # under another product. Measured 2026-12-22: the feed grew `orbit`, six rows at 0.6.8, all of
            # them orion-desktop-v0.6.8 / orion-android-v0.6.8 assets; the report read those rows under
            # orion, so duplicates for them WERE checked, and calling this a blind spot made the check red
            # on a fact that is structurally true. Proved row by row from the report itself, never assumed:
            # if any one of the alias's rows is missing from every other product's rows, it stays a hole.
            alias_rows = [(row.get("tag"), row.get("file")) for row in plats.values() if isinstance(row, dict)]
            owners = set()
            # Strict: EVERY row needs a tag and a file, and every one of them needs a reader other than
            # this product. Filtering the unreadable ones out would make an empty list read as covered.
            covered = bool(alias_rows) and all(
                k[0] and k[1] and (covers.get(k, set()) - {prod}) for k in alias_rows)
            if covered:
                for k in alias_rows:
                    owners |= (covers.get(k, set()) - {prod})
                aliased.append((prod, sorted(owners)))
                continue
            holes.append("%s has no row at all (the feed lists %d platform(s) that existed when the report ran)"
                         % (prod, len(expected)))
            continue
        got = have.get(prod) or set()
        if not got:
            # Rows without a platform field: fall back to the count rule against the expected set.
            if rows.get(prod, 0) < len(expected) * 0.8:
                holes.append("%s has %d row(s) against %d platform(s) that existed when the report ran"
                             % (prod, rows.get(prod, 0), len(expected)))
            continue
        missing = sorted(expected - got)
        if len(missing) >= 2:
            holes.append("%s read no row for %s (of %d platform(s) that existed when the report ran)"
                         % (prod, ", ".join(missing), len(expected)))
        elif missing:
            explained.append(("%s/%s" % (prod, missing[0]), "one read boundary"))
    if explained:
        # Named by product, not row by row: the point is which products the daily read has not caught up
        # with, and a line that lists every platform is a line nobody reads.
        per = {}
        for name, pub in explained:
            prod = name.split("/")[0]
            n, newest = per.get(prod, (0, ""))
            per[prod] = (n + 1, max(newest, pub) if isinstance(pub, str) else newest)
        parts = ["%s %d row(s)%s" % (prod, n, " (newest %s)" % newest if newest else "")
                 for prod, (n, newest) in sorted(per.items())]
        print("DUPLICATE REPORT IS OLDER THAN THE FEED HERE, NOT BLIND: " + ", ".join(parts) +
              " moved after the report's %s read - the next full read covers them, so this is not a hole"
              % dupfeed.get("generated"))
    if aliased:
        print("ALIAS PRODUCT(S), COVERED BY THE PRODUCT THAT PUBLISHED THE ROWS: " + ", ".join(
            "%s -> %s" % (prod, "/".join(owners)) for prod, owners in sorted(aliased)) +
            " - the feed serves those rows under the old name and the report read every one of them under the "
            "product that published it, so their duplicates were checked")
    if holes:
        print("DUPLICATE REPORT COVERS LESS THAN THE FEED: " + "; ".join(holes) +
              " - duplicates in those products went unchecked this run, so this is not a green")
        return 3
    return None


def load_duplicate_feed():
    """The generator's own duplicate report, if the feed is serving it.

    One request instead of the four the release lists cost, and no share of the anonymous GitHub
    budget. Returns None when the file is not there yet, so the caller falls back to the release lists
    and says which source it used.
    """
    try:
        doc = get(DUPFEED + "?cb=%d" % time.time())
    except Exception:
        return None
    if not isinstance(doc, dict):
        return None
    if not isinstance(doc.get("duplicate_names"), (dict, list)) and not isinstance(doc.get("assets"), list):
        return None
    return doc


def dupfeed_entries(doc):
    """(payload, installer) entries from the generator's file, in either shape it has published.

    The published shape is duplicate_names: {payload: [...], installer: [...]}, each entry
    {name, releases, digests, sizes, basis}. An older draft used a flat assets list with a class field;
    it is accepted so a shape change cannot make the file look absent again.
    """
    dn = (doc or {}).get("duplicate_names")
    if isinstance(dn, dict):
        return (list(dn.get("payload") or []), list(dn.get("installer") or []))
    if isinstance(dn, list):
        return ([e for e in dn if isinstance(e, dict) and e.get("class") == "payload"],
                [e for e in dn if isinstance(e, dict) and e.get("class") != "payload"])
    assets = (doc or {}).get("assets")
    if isinstance(assets, list):
        return ([e for e in assets if isinstance(e, dict) and e.get("class") == "payload"],
                [e for e in assets if isinstance(e, dict) and e.get("class") != "payload"])
    return [], []


def fold_sidecars(entries, label):
    """A manifest and its .sha256 sidecar are one thing with two names.

    Every payload release writes payload.json, payload.stamp.txt and <product>-payload-manifest.json,
    each with a .sha256 beside it, and each release's copy differs - so the duplicate question was being
    asked twice per pair and the payload class grew by a name every time a payload published. That is a
    check nobody reads in a week. Folding the sidecar onto the name it belongs to asks the question once.

    The sidecar is not dropped, which is what keeps this from being a loosening: the entry keeps the
    sidecar's name and releases with it, so the pair has to arrive as a pair. A .sha256 whose base is not
    in the same class stays its own entry and is named as an orphan, because a checksum with nothing to
    describe is a fact about the publisher and not a file to fold away.

    What this still does NOT measure: whether the sidecar's contents state the base's digest. That needs
    a read of each sidecar from GitHub, and this check makes no GitHub reads. Named here so the gap is a
    known one rather than an assumption.
    """
    names = {n for n, _ in entries if n}
    sidecar_of = {}
    orphans = []
    for name, digests in entries:
        if name and name.endswith(".sha256"):
            base = name[:-7]
            if base in names:
                sidecar_of[base] = (name, digests)
            else:
                orphans.append(name)
    folded = []
    for name, digests in entries:
        if name and name.endswith(".sha256") and name[:-7] in names:
            continue
        folded.append((name, digests, sidecar_of.get(name)))
    pairs = len(sidecar_of)
    if pairs or orphans:
        print(f"SIDECAR PAIRS {label}: {pairs} pair(s) folded onto their manifest"
              + (f" | {len(orphans)} .sha256 with no base in this class: " + ", ".join(sorted(orphans)) if orphans else ""))
    pairs_out = [(n, sidecar_of[n][0]) for n, _d, sc in folded if sc]
    return [(n, d) for n, d, _s in folded], pairs_out


# A content-addressed web build: <product>-v<id>-web.zip and its .tar.gz sibling. The id is a hash of the
# tree, so every web release is a name nobody has seen before and no baseline can ever catch up. The
# family is what is stable: one entry per product, and the questions worth asking are whether the family
# still has exactly one id per release and whether its newest member's digest is the one the release states.
WEB_FAMILY = re.compile(r"^(?P<product>[a-z0-9]+)-v(?P<id>[0-9a-f]{3,})-web\.(?:zip|tar\.gz)$", re.I)


def fold_web_families(entries, releases_of, label):
    """One entry per product's web family, with the members' ids kept inside it.

    Returns (folded entries, reds). A red is a family carrying two different ids in the SAME release:
    that is the ambiguity this class was created for - one product, one release, two builds claiming to
    be it - and it is invisible when each id is counted as its own name. Two ids across two releases is
    the normal shape (each release has its own tree) and is not a red.
    """
    families, plain, reds = {}, [], []
    for name, digests in entries:
        m = WEB_FAMILY.match(name or "")
        if not m:
            plain.append((name, digests))
            continue
        key = m.group("product").lower() + "-web"
        fam = families.setdefault(key, {"ids": set(), "names": [], "by_release": {}})
        fam["ids"].add(m.group("id").lower())
        fam["names"].append(name)
        for rel in releases_of(name) or []:
            fam["by_release"].setdefault(rel, set()).add(m.group("id").lower())
    folded = list(plain)
    for key, fam in sorted(families.items()):
        for rel, ids in sorted(fam["by_release"].items()):
            if len(ids) > 1:
                reds.append(f"{key} carries {len(ids)} different build ids in release {rel}: {', '.join(sorted(ids))}")
        folded.append((key, sorted(fam["ids"])))
    if families:
        print(f"WEB FAMILIES {label}: {len(families)} family entr(ies) folded from {sum(len(f['names']) for f in families.values())} "
              f"content-addressed name(s): " + ", ".join(f"{k}({len(f['ids'])} id)" for k, f in sorted(families.items())))
    return folded, reds


def sidecar_verdict(base_name, base_digest, sidecar_name, text):
    """What a .sha256 file says, against the digest recorded for the file it describes.

    Returns (state, stated), state being "ok", "disagree" or "unreadable". This is the assertion the fold
    could not make on its own: a pair that is present and disagrees is worse than a missing pair, because
    the missing one is obvious and the disagreeing one is a silent lie about a digest.
    """
    if text is None:
        return "unreadable", None
    m = re.search(r"\b([0-9a-fA-F]{64})\b", text or "")
    if not m:
        return "unreadable", None
    stated = m.group(1).lower()
    want = (str(base_digest or "").split("sha256:")[-1] or "").lower()
    if not want:
        return "unreadable", stated
    return ("ok" if stated == want else "disagree"), stated


def read_sidecar(sidecar_name, tag):
    """(bytes or None, why, seconds) for a sidecar, through the Worker's /gh door - no GitHub quota.

    duplicate-names.json does not say which repository a tag lives in, so the two the feed reads are
    tried in turn and a 404 from the first is the answer "not in this repo", not a failure. None means it
    could not be read at all, and the caller reports that as could-not-measure rather than as a pass.

    why is "ok", "not-in-this-repo", "timeout", "http-<code>" or "error", and it is returned so the run can
    name the read that hung instead of only counting it: a socket that has not answered in
    SIDECAR_READ_TIMEOUT seconds is a could-not-measure about that address, and the next person should not
    have to start over to find out which one it was.
    """
    why = "not-in-this-repo"
    started = time.monotonic()
    for repo in ("aethongroup/aethon-desktop", "aethongroup/redline-downloads"):
        url = ("https://aethon-dl.aethongroup.workers.dev/gh/%s/%s/%s"
               % (repo, urllib.parse.quote(tag), urllib.parse.quote(sidecar_name)))
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "route-freshness"}),
                                        timeout=SIDECAR_READ_TIMEOUT) as r:
                return r.read().decode("utf-8", "replace"), "ok", time.monotonic() - started
        except urllib.error.HTTPError as e:
            if e.code == 404:
                why = "not-in-this-repo"
                continue
            return None, "http-%d" % e.code, time.monotonic() - started
        except Exception as e:
            why = "timeout" if "timed out" in str(e).lower() or "timeout" in str(e).lower() else "error"
            return None, why, time.monotonic() - started
    return None, why, time.monotonic() - started


def classify_name(name, tags):
    """payload / checksum / installer, the same rule the feed writes.

    A manifest or a file of sums that describes a payload belongs with that payload. payload.json,
    payload.stamp.txt, <product>-payload-manifest.json and SHA256SUMS all name and sum the payload chain,
    travel with it and change when it changes, so counting them as a class of their own splits one
    release's artifacts across two classes. Measured 2026-12-25 at generation 2026-12-25T00:09:38.524Z:
    the generator's duplicate-names.json buckets exactly those five as payload and this function called
    them checksum, which was the whole of a five-name disagreement between the two instruments.

    A sums or manifest file that is not payload - one published under a release whose tag says nothing
    about a payload - stays checksum: a file of sums over an installer says nothing about which build is
    served, and calling SHA256SUMS.txt an installer name is how a count of checksum files reads as
    installer churn.
    """
    low = name.lower()
    all_payload_tags = bool(tags) and all("-payload-" in (t or "") for t in tags)
    if "sha256sums" in low or low.endswith("manifest.json") or low == "manifest.json":
        return "payload" if ("payload" in low or all_payload_tags) else "checksum"
    if low.endswith("-web.zip"):
        return "payload"
    if all_payload_tags:
        return "payload"
    return "installer"


def behind_from_newest(feed, newest):
    """Feed rows older than the newest published release for the same product and platform."""
    out = []
    for row in newest or []:
        if not isinstance(row, dict):
            continue
        prod, pl = row.get("product"), row.get("platform")
        route = ((feed.get("products") or {}).get(prod) or {}).get("platforms", {}).get(pl) or {}
        if not route:
            continue
        rp, np_ = route.get("published"), row.get("published")
        if rp and np_ and rp < np_:
            out.append((prod, pl, route.get("tag", ""), rp, row.get("tag", ""), row.get("file", ""), np_))
    return out


def is_route_asset(name):
    """True only for a file a download route can actually serve.

    The web release writes <product>-v<build>-web.zip; every other platform is a package extension. A
    payload release publishes tars named after its tag and no file of these shapes, so it is skipped for
    what it carries, not for what its tag says. That distinction is the whole point: an exclusion keyed on
    a tag would silently swallow a payload release that does acquire a route asset, while this one cannot.
    """
    low = name.lower()
    if low.endswith(".zip"):
        # Every zip is a web asset to platform(), including a payload's own tag-named zip. Only the shapes
        # a web release writes are route assets, and there are two of them in the fleet:
        #   <product>-v<build>-web.zip   lucid-v1.10.115-1b1e885-web.zip
        #   <family>-<build>.zip         forge-web-v13f17ca.zip
        # The second was missing until 2026-12-22: FORGE's web payload names its zip family-first, so the
        # only file its release publishes was not recognised as a route asset, the release was dropped from
        # the newest map, and its row printed as NO-RELEASES while the route served it correctly. Both
        # shapes carry a "-web" marker, which is what separates a web release from a payload's tag-named
        # zip; neither pattern admits a tar or a payload archive.
        if re.match(r"^[a-z][a-z0-9]*-v[0-9a-z]+-web\.zip$", low):
            return True
        return bool(re.match(r"^[a-z][a-z0-9-]*-web-v[0-9a-z]+\.zip$", low))
    return platform(name) is not None


def compute_newest(products, rels, file_platforms=None):
    """Newest published release per product and platform, counting only releases that carry a route asset.

    file_platforms maps a file name (lowercased) to every platform the FEED gives that file. One file can
    serve two rows: MAJLIS publishes a single universal dmg and its mac and mac-intel rows both point at
    Majlis-1.1.1.dmg, so a release keyed only by the platform its name suggests leaves the other row with
    nothing to compare against and it prints as NO-RELEASES while the route serves it correctly. The feed
    already states which rows a file serves; this reads that rather than inferring it from the name.
    """
    newest = collections.defaultdict(lambda: None)
    file_platforms = file_platforms or {}
    tag_families([r.get("tag_name", "") for r in rels])
    for r in rels:
        if r.get("draft") or r.get("prerelease"):
            continue
        if not any(is_route_asset(a.get("name", "")) for a in r.get("assets", [])):
            continue
        names = [a.get("name", "") for a in r.get("assets", [])]
        for a in r.get("assets", []):
            if not is_route_asset(a.get("name", "")):
                continue
            pl = platform(a["name"], names)
            fam = family(products, r["tag_name"], a["name"], pl)
            if not pl or not fam:
                continue
            for key_pl in ({pl} | set(file_platforms.get((a.get("name") or "").lower(), ()))):
                key = (fam, key_pl)
                cur = newest[key]
                if cur is None or r["published_at"] > cur[0]:
                    newest[key] = (r["published_at"], r["tag_name"], a["name"])
    return newest


def age_of(stamp):
    """How long ago an ISO-8601 Z timestamp was, in words, or the raw value if it cannot be read.

    Both stamps in use are accepted: published times carry whole seconds, and the feed's own generation
    carries milliseconds. One format only meant the generation - the stamp the whole green rests on -
    came out as "unknown age" while every published time worked, which is the quietest way to be wrong.
    """
    then = None
    for fmt in ("%Y-%m-%dT%H:%M:%SZ", "%Y-%m-%dT%H:%M:%S.%fZ"):
        try:
            then = datetime.strptime(stamp, fmt).replace(tzinfo=timezone.utc)
            break
        except Exception:
            continue
    if then is None:
        return "unknown age"
    secs = (datetime.now(timezone.utc) - then).total_seconds()
    if secs < 0:
        return "in the future, which means a clock disagrees"
    if secs < 90:
        return "%d seconds" % int(secs)
    if secs < 5400:
        return "%d minutes" % int(secs / 60)
    if secs < 172800:
        return "%d hours %d minutes" % (int(secs / 3600), int((secs % 3600) / 60))
    return "%d days" % int(secs / 86400)


def self_test_coverage():
    """The coverage check must red on a real blind spot and stay quiet on the feed moving under a daily read.

    Seven planted states, each a shape this check has actually met:
      1. a product that gained platforms after the report was read  -> quiet (the alhayat-room case)
      2. a product new since the read                              -> quiet
      3. the same product with its platforms missing although they
         existed when the report ran                               -> red (a blind spot)
      4. a product with no row at all that existed at the read     -> red
      5. an alias product whose every row the report read under the product that published it -> quiet
      6. the same alias with one row no product's row matches     -> red
      7. an alias with no rows in the report at all and no owner  -> red
    """
    read = "2026-12-16T04:16:23.572Z"

    def feed(plats):
        return {"products": {"room": {"platforms": {p: {"published": pub, "tag": "room-%s" % p}
                                                      for p, pub in plats.items()}}}}

    def report(pairs):
        return {"generated": read,
                "newest": [{"product": "room", "platform": p, "tag": "room-%s" % p} for p in pairs]}

    # 5-7: AN ALIAS PRODUCT HAS NO RELEASES OF ITS OWN. The feed serves ORION's rows under the old name
    # ORBIT (measured 2026-12-22: six rows, all orion-desktop-v0.6.8 / orion-android-v0.6.8 assets), and the
    # report can only carry them under the product that published them. Covered when every one of the
    # alias's rows was read under another product; still a blind spot when any single row was not.
    def alias_feed(rows):
        return {"products": {"orbit": {"platforms": {pl: {"published": "2026-12-15T19:00:00Z", "tag": t, "file": f}
                                                       for pl, (t, f) in rows.items()}}}}

    alias_report = {"generated": read, "newest": [
        {"product": "orion", "platform": "windows", "tag": "orion-desktop-v0.6.8", "file": "ORION.exe"},
        {"product": "orion", "platform": "android", "tag": "orion-android-v0.6.8", "file": "ORION.apk"}]}
    alias_cases = [
        ("alias covered by its publisher",
         alias_feed({"windows": ("orion-desktop-v0.6.8", "ORION.exe"),
                     "android": ("orion-android-v0.6.8", "ORION.apk")}), alias_report, None),
        ("alias row nobody read",
         alias_feed({"windows": ("orion-desktop-v0.6.8", "ORION.exe"),
                     "android": ("orion-android-v9.9.9", "OTHER.apk")}), alias_report, 3),
        ("alias with no rows at all",
         alias_feed({"windows": ("ghost-v1", "GHOST.exe")}), alias_report, 3),
    ]

    old = {"linux": "2026-12-15T19:42:11Z", "linux-deb": "2026-12-15T19:42:11Z",
           "windows": "2026-12-15T19:42:11Z", "android": "2026-12-15T20:01:00Z"}
    new = {"mac": "2026-12-16T08:26:49Z", "mac-intel": "2026-12-16T08:26:49Z"}
    cases = [
        ("gained platforms after the read", feed({**old, **new}), report(list(old)), None),
        ("new since the read", feed({p: "2026-12-16T08:26:49Z" for p in new}), report([]), None),
        ("blind on platforms that existed", feed({**old, **new}), report(["linux", "windows"]), 3),
        ("no row at all", feed(old), report([]), 3),
    ] + alias_cases
    bad = 0
    for label, f, d, want in cases:
        got = per_product_coverage(f, d)
        ok = got == want
        bad += 0 if ok else 1
        print("SELF-TEST coverage: %-34s -> %s (want %s) %s"
              % (label, "quiet" if got is None else "red %d" % got,
                 "quiet" if want is None else "red %d" % want, "PASS" if ok else "FAIL"))
    return 2 if bad else 0


def classify_absent_rows(newest, feed_products):
    """A published release with no feed row: a cell the feed withholds by declaration, or a row that went
    missing.

    Both halves are true of the same fact - the row is absent - and only the feed can say which it is. On
    2026-12-21 datum-tv/android was withheld because its APK is signed by a key the record declares lost;
    the row was correctly absent and this check called it a missing row. So the reason is read, not just
    the row: a cell named in products.<p>.unavailable is a decision, and anything else is a hole. Returns
    (declared, missing), each a sorted list of (product, platform) keys.
    """
    have = {(p, pl) for p, pd in (feed_products or {}).items() for pl in ((pd or {}).get("platforms") or {})}
    withheld = {(p, pl) for p, pd in (feed_products or {}).items() for pl in ((pd or {}).get("unavailable") or {})}
    declared, missing = [], []
    for key in sorted(newest):
        if key in have:
            continue
        (declared if key in withheld else missing).append(key)
    return declared, missing


def self_test_absent_row():
    """A row that does not exist must still be a finding, and the release that proves it must be seen.

    The fixture is AL-HAYAT ROOM 1.5.23, the case this was written for: one release carrying
    AlHayatRoom-1.5.23.dmg and AlHayatRoom-1.5.23-intel.dmg, against a feed whose product map has no mac
    row at all. Both dmgs used to classify as mac-intel, so the newest map held one key, the feed's
    missing mac row had nothing to be compared with, and the run was green over a platform that had a
    published build and no row to serve it. A check that only reads the rows that exist cannot see a row
    that is absent - the gap leaves no trace in what it reads.
    """
    pair = ["AlHayatRoom-1.5.23.dmg", "AlHayatRoom-1.5.23-intel.dmg"]
    cases = [
        ("the pair names both mac builds", [platform(n, pair) for n in pair], ["mac", "mac-intel"]),
        ("two bare dmgs name nothing rather than guess", [platform(n, ["a.dmg", "b.dmg"]) for n in ["a.dmg", "b.dmg"]], [None, None]),
        ("an arm-named dmg is mac", [platform("x-arm64.dmg", ["x-arm64.dmg", "x-intel.dmg"])], ["mac"]),
    ]
    bad = 0
    for label, got, want in cases:
        ok = got == want
        bad += 0 if ok else 1
        print("SELF-TEST absent row: %-46s -> %s (want %s) %s" % (label, got, want, "PASS" if ok else "FAIL"))
    rels = [{"tag_name": "alhayat-room-desktop-v1.5.23", "draft": False, "prerelease": False,
             "published_at": "2026-12-16T08:26:49Z", "assets": [{"name": n} for n in pair]}]
    feed = {"products": {"alhayat-room": {"platforms": {"windows": {"published": "2026-12-15T20:00:00Z",
                                                                   "tag": "w", "file": "a.exe"}}}}}
    newest = compute_newest(list(feed["products"]), rels)
    have = {(p, pl) for p, pd in feed["products"].items() for pl in pd["platforms"]}
    missing = sorted(k for k in newest if k not in have)
    ok = missing == [("alhayat-room", "mac"), ("alhayat-room", "mac-intel")]
    bad += 0 if ok else 1
    print("SELF-TEST absent row: %-46s -> %s %s" % ("a published mac pair with no mac row is named", missing, "PASS" if ok else "FAIL"))

    # The other half of the same question: an absent row the feed withholds on purpose is a decision, and
    # only the feed can tell the two apart. Without this case the fix for 2026-12-21 could have been
    # "never report an absent row", which would have made the check blind instead of precise.
    withheld_feed = {"datum-tv": {"platforms": {}, "unavailable": {"android": {"state": "withheld", "code": "x", "reason": "y"}}}}
    newest2 = {("datum-tv", "android"): ("2026-12-20T13:30:54Z", "datum-tv-android-v1.0.6")}
    dec, mis = classify_absent_rows(newest2, withheld_feed)
    ok = dec == [("datum-tv", "android")] and mis == []
    bad += 0 if ok else 1
    print("SELF-TEST absent row: %-46s -> declared=%s missing=%s %s" % ("a withheld cell is declared, not missing", dec, mis, "PASS" if ok else "FAIL"))
    dec2, mis2 = classify_absent_rows(newest2, {"datum-tv": {"platforms": {}}})
    ok = dec2 == [] and mis2 == [("datum-tv", "android")]
    bad += 0 if ok else 1
    print("SELF-TEST absent row: %-46s -> declared=%s missing=%s %s" % ("the same cell without a reason is missing", dec2, mis2, "PASS" if ok else "FAIL"))
    return 2 if bad else 0


def self_test_verdict_rules():
    """The three shapes, each shown printing the wrong thing before the rule and the right thing after.

    Shape 1, no list read: before, this file printed NO-RELEASES over rows it had not compared against
    anything - measured 2026-12-27 at 23:30, three healthy maktab-library rows accused. After, the same
    input says COULD-NOT-RUN and names why.
    Shape 2, no baseline: a count with nothing to compare it to is not a comparison, and the run is the
    baseline. The duplicate report already says this; the rule is asserted here so it cannot drift back.
    Shape 3, the general one: an exit code of 3 beside a finding-shaped line is the defect, whatever line it
    is - so the exit-time guard is tested on lines it must catch and lines it must leave alone.
    """
    bad = 0
    gaps = [("maktab-library", "linux", "maktab-library-desktop-v1.0.1", "2026-12-27T15:40:49Z"),
            ("maktab-library", "windows", "maktab-library-desktop-v1.0.1", "2026-12-27T15:40:49Z")]
    s1 = no_releases_line(gaps, [], False)
    ok1 = s1 is not None and s1.startswith("COULD-NOT-RUN") and "NO-RELEASES" not in s1
    print("SELF-TEST verdict rules: rows with no release and no list read -> %s" % ("COULD-NOT-RUN, as it must"
          if ok1 else "FAIL, it still speaks about the fleet: %r" % (s1,)))
    bad += 0 if ok1 else 1
    s2 = no_releases_line(gaps, [{"tag_name": "x"}], False)
    ok2 = s2 is not None and s2.startswith("NO-RELEASES")
    print("SELF-TEST verdict rules: the same rows with a list read -> %s" % ("NO-RELEASES, as it must" if ok2
          else "FAIL, a real gap was hidden: %r" % (s2,)))
    bad += 0 if ok2 else 1
    ok3 = no_releases_line([], [], False) is None
    print("SELF-TEST verdict rules: no gaps -> %s" % ("nothing said, as it must" if ok3 else "FAIL, it spoke anyway"))
    bad += 0 if ok3 else 1
    caught = verdicts_leaked(["FAIL: a row is behind", "COMPARE: not run", "NO-RELEASES: 3 rows"], 3)
    ok4 = caught == ["FAIL: a row is behind", "NO-RELEASES: 3 rows"]
    print("SELF-TEST verdict rules: a run that exited 3 and printed findings -> %s" % (
        "both are named as the defect, as they must" if ok4 else "FAIL, the guard missed them: %r" % (caught,)))
    bad += 0 if ok4 else 1
    ok5 = verdicts_leaked(["FAIL: a row is behind"], 1) == []
    print("SELF-TEST verdict rules: a run that exited 1 and printed a finding -> %s" % (
        "left alone, as it must: an exit of 1 IS the verdict" if ok5 else "FAIL, a real red was suppressed"))
    bad += 0 if ok5 else 1
    ok6 = verdicts_leaked(["COMPARE: not run, no list read this run"], 3) == []
    print("SELF-TEST verdict rules: a could-not-run that says so plainly -> %s" % (
        "not counted as a finding, as it must" if ok6 else "FAIL, an honest line was accused"))
    bad += 0 if ok6 else 1
    return bad


def retired_row_changes(now_rows, prev_rows):
    """A retired row's date moved: did the family ship again, or did the row re-stamp itself?

    A retired row owns no file, so its published date is the only record of when that version shipped. This
    check used to print one sentence for any move - "a row that re-stamps itself every generation" - which is
    a diagnosis printed as if it were the observation. Measured 2027-01-02: that sentence was printed for five
    alhayat rows carrying a real release, alhayat-desktop-v2.6.27 published 2027-01-02T11:56:02Z, and the
    version had moved with the date on all five. A true fact came out in the words of a fault, and the only
    way to tell was a GitHub read of the release.

    So the version is recorded beside the date and it decides the reading:
      - date and version both moved -> the family shipped again: a notice, and the baseline follows the release.
      - date moved, version did not -> the re-stamp this check exists for: a red.
      - date moved, previous version unknown (a baseline written before versions were recorded) -> a notice
        saying exactly that. Unknown is not "did not move", and a red there would assert a cause the record
        cannot show.
    Returns (notices, moved), each a list of (key, was_published, now_published, was_version, now_version).
    """
    notices, moved = [], []
    for key in sorted(now_rows or {}):
        now = (now_rows or {}).get(key) or {}
        prev = (prev_rows or {}).get(key) or {}
        was_pub, now_pub = str(prev.get("published") or ""), str(now.get("published") or "")
        if not was_pub or not now_pub or was_pub == now_pub:
            continue
        was_v, now_v = str(prev.get("version") or ""), str(now.get("version") or "")
        item = (key, was_pub, now_pub, was_v, now_v)
        if not was_v:
            notices.append(item)
        elif was_v != now_v:
            notices.append(item)
        else:
            moved.append(item)
    return notices, moved


def main():
    if PRINT_REPOS:
        # The repos this check reads, printed for a caller that must read the same ones. No network: the list is
        # the constant plus whatever the feed names, and a feed that cannot be read leaves the constant.
        try:
            feed_doc = json.loads(urllib.request.urlopen(urllib.request.Request(
                FEED_URL, headers={"User-Agent": "route-freshness"}), timeout=20).read().decode("utf-8", "replace"))
        except Exception:
            feed_doc = {}
        repos = list(REPOS)
        for r in release_repos_from_feed(feed_doc or {}):
            if r not in repos:
                repos.append(r)
        print(" ".join(repos))
        return 0
    if SELF_TEST:
        a = self_test()
        b = self_test_exclusion()
        c = self_test_identity()
        d = self_test_coverage()
        e = self_test_absent_row()
        f = self_test_staleness_verdict()
        g = self_test_release_shape()
        h = self_test_quota()
        i = self_test_feed_lag()
        j = self_test_noop_greens()
        k = self_test_growth_rule()
        m = self_test_generator_age()
        n = self_test_verdict_rules()
        o = self_test_source_clock()
        p = self_test_dupfeed_carry()
        q = self_test_retired_rule()
        if c:
            return c
        return 0 if (a == 0 and b == 0 and d == 0 and e == 0 and f == 0 and g == 0 and h == 0 and i == 0
                      and j == 0 and k == 0 and m == 0 and n == 0 and o == 0 and p == 0 and q == 0) else 2
    try:
        # A fixed URL is served from the edge cache for a while, and a cached feed reads as a route behind
        # a release that is already live: on 2026-12-10 the plain URL still answered the 07:45:30 object
        # at 09:50 while the feed itself was at 07:50:29. A per-run value cannot be cached ahead of us.
        feed = get(FEED + "?cb=%d" % time.time())
    except urllib.error.HTTPError as e:
        # A QUOTA ANSWER IS NOT AN UNREACHABLE FEED. On 2026-12-22 the Workers allowance went and every
        # route that runs code answered 429 with error 1027 in the body while the static feed kept serving;
        # a run that met that on the feed read would have printed "unreachable", which sends the next person
        # to look at the host's health instead of at the account's allowance. Both are exit 3, and the line
        # says which one it was.
        if e.code in (429, 503):
            print(f"COULD-NOT-MEASURE: the feed was refused with HTTP {e.code} - a quota or allowance answer "
                  f"from the host, not a verdict about any route. Nothing was measured this run.", file=sys.stderr)
        else:
            print(f"check could not run: feed answered HTTP {e.code}: {e}", file=sys.stderr)
        return 3
    except Exception as e:
        print(f"check could not run: feed unreachable: {e}", file=sys.stderr)
        return 3
    products = list(feed.get("products", {}))
    # The generator publishes the newest release per product and platform beside the feed, read from the
    # release API on the side that holds a token. That is the authority for "newest", so the release
    # lists are read only when asked for (RF_LIST_READ=1) or when the file is missing: unauthenticated
    # they cost a budget this check cannot afford, and a 403 then reads like an outage.
    dupfeed = load_duplicate_feed()
    blocked = source_stamp_guard(dupfeed, feed)
    if blocked is not None:
        return blocked
    blocked = per_product_coverage(feed, dupfeed)
    if blocked is not None:
        return blocked
    rels, newest = [], {}
    if dupfeed is not None and isinstance(dupfeed.get("newest"), list):
        for r in dupfeed["newest"]:
            if isinstance(r, dict) and r.get("product") and r.get("platform"):
                newest[(r["product"], r["platform"])] = (r.get("published") or "", r.get("tag") or "",
                                                         r.get("file") or "")
    if dupfeed is None or os.environ.get("RF_LIST_READ") == "1":
        try:
            rels = releases(release_repos_from_feed(feed))
            file_platforms = collections.defaultdict(set)
            for _pd in (feed.get("products") or {}).values():
                for _pl, _row in ((_pd or {}).get("platforms") or {}).items():
                    if isinstance(_row, dict) and _row.get("file"):
                        file_platforms[_row["file"].lower()].add(_pl)
            newest = compute_newest(products, rels, file_platforms)
        # A FALLBACK IS CORRECT ONLY WHEN THE CALLER NEVER ASKED FOR THE THING THAT FAILED. With RF_LIST_READ=1
        # the caller asked for a live read of the release lists, so a failed read is COULD-NOT-RUN and nothing
        # else: otherwise the flag that asks for the read is decoration, and a run that skipped the work exits 0
        # with a sentence saying it did. Measured 2026-12-30: the REST read stopped at GitHub's 1,000-result
        # ceiling (HTTP 422 at page 11), this branch fell back to the duplicate report's own list, and the run
        # printed "COMPARE: not run, no list read this run" and then exited 0 - which was read as agreement.
        except QuotaExhausted as e:
            if os.environ.get("RF_LIST_READ") == "1":
                print(f"COULD-NOT-RUN: the release lists were asked for (RF_LIST_READ=1) and the read failed: {e}. "
                      f"Nothing was compared against a live list, so this run says nothing about the lists.", file=sys.stderr)
                return 3
            if dupfeed is None:
                print(f"check could not run: {e}", file=sys.stderr)
                return 3
            print(f"LIST READ SKIPPED: {e} - duplicate-names.json is the source this run", file=sys.stderr)
        except Exception as e:
            if os.environ.get("RF_LIST_READ") == "1":
                print(f"COULD-NOT-RUN: the release lists were asked for (RF_LIST_READ=1) and the read failed: {e}. "
                      f"Nothing was compared against a live list, so this run says nothing about the lists.", file=sys.stderr)
                return 3
            if dupfeed is None:
                print(f"check could not run: {e}", file=sys.stderr)
                return 3
            print(f"LIST READ SKIPPED: {e}", file=sys.stderr)

    behind, gaps, rows = [], [], 0
    feed_gen = feed.get("generated") or ""
    feed_stale_after = feed.get("staleAfter") or ""
    served = collections.defaultdict(list)
    for prod, pd in sorted(feed.get("products", {}).items()):
        for pl, row in sorted((pd.get("platforms") or {}).items()):
            if not isinstance(row, dict):
                continue
            rows += 1
            pub = row.get("published") or ""
            if row.get("file"):
                served[row["file"].lower()].append({"product": prod, "platform": pl,
                                                    "tag": row.get("tag", ""), "sha256": row.get("sha256", "")})
            b = newest.get((prod, pl))
            if b is None:
                gaps.append((prod, pl, row.get("tag", ""), pub))
            elif pub and b[0] > pub:
                served_build = build_id(row.get("file"), row.get("tag"))
                newest_build = build_id(b[2], b[1])
                if served_build and served_build == newest_build:
                    continue  # same build repackaged, not a newer build
                behind.append((prod, pl, row.get("tag", ""), pub, b[1], b[2], b[0]))

    # The other direction of the same question. A published release with no row in the product map is
    # how a download tile disappears from the page that exists to hand it out - worse than a stale link,
    # because a stale link still gives someone a file. On 2026-12-13 the 00:12:41Z generation dropped
    # eight such rows (forge x4, lucid, nur, redline, ferry) while its own release list still carried
    # them, so this compares the two files the generator ships: one is derived from releases, the other
    # is the map the page is built from.
    # This used to run only when duplicate-names.json carried a newest list, so a run that read the
    # release lists itself (RF_LIST_READ=1, or the file missing) reported no missing row however many
    # there were. The newest map is built either way, so the comparison is made either way: a check that
    # only inspects the rows that exist cannot see a row that does not.
    declared_keys, missing_keys = classify_absent_rows(newest, feed.get("products") or {})
    declared = [(prod, pl, newest[(prod, pl)][1] if len(newest[(prod, pl)]) > 1 else "",
                 newest[(prod, pl)][0] if newest[(prod, pl)] else "") for (prod, pl) in declared_keys]
    missing_rows = [(prod, pl, newest[(prod, pl)][1] if len(newest[(prod, pl)]) > 1 else "",
                     newest[(prod, pl)][0] if newest[(prod, pl)] else "") for (prod, pl) in missing_keys]
    if declared:
        print(f"DECLARED: {len(declared)} published release(s) sit behind a withheld cell in the feed, which is a "
              f"decision and not a missing row")
        for prod, pl, tag, pub in declared:
            print(f"  {prod}/{pl}: release {tag} published {pub} is withheld by declaration - "
                  f"products.{prod}.unavailable.{pl} carries the reason, so no reader of versions.json is "
                  f"offered this build")

    if missing_rows:
        print(f"MISSING ROW: {len(missing_rows)} published release(s) have no row in the feed's product map"
              f" (feed generated {feed.get('generated')}, {age_of(feed.get('generated') or '')} old)")
        for prod, pl, tag, pub in missing_rows:
            print(f"  {prod}/{pl}: release {tag} published {pub} is in the release list, but "
                  f"products.{prod}.platforms has no {pl} row - anything reading versions.json cannot see "
                  f"this build (the page still lists it, because the page is built from the release list, "
                  f"so the two now disagree)")

    dupes = collisions(asset_items(rels)) if rels else []

    # The generator publishes its own duplicate report beside the feed. When it is there, that is the
    # only thing this run reads for the duplicate verdict: one request, no share of the anonymous
    # GitHub budget, and the numbers come from the side that sees the releases first.
    source = "release lists" if dupfeed is None else "duplicate-names.json"

    behind, feed_lag = split_feed_lag(behind, feed_gen)
    stale_at, now_at = _utc(feed_stale_after), datetime.now(timezone.utc)
    feed_stale = bool(stale_at and stale_at < now_at)
    if feed_lag:
        print(f"FEED LAG: {len(feed_lag)} route(s) name the newest release the feed could see, but a newer "
              f"release was published after the feed's own generation, so no route answer can name it "
              f"(feed generated {feed_gen}, {age_of(feed_gen)} old)")
        for prod, pl, tag, pub, ntag, nfile, npub in feed_lag:
            late = _utc(npub) - _utc(feed_gen) if _utc(npub) and _utc(feed_gen) else None
            late_s = f", {int(late.total_seconds() // 60)} min after this feed was generated" if late else ""
            print(f"  {prod}/{pl}: route {tag} published {pub} | newest published {ntag} ({nfile}) {npub}"
                  f"{late_s} | that release is {age_of(npub)} old")
    if feed_stale:
        whose = (f"not the {len(feed_lag)} route(s) above, which cannot answer anything a later generation "
                 f"has not told them" if feed_lag else "and it is the feed's, not any route's, because every "
                 "route below is read out of it")
        print(f"FEED STALE: the feed declares itself stale at {feed_stale_after} ({age_of(feed_stale_after)} "
              f"ago) and nothing has replaced it - the finding is the frozen feed, {whose}")

    if behind:
        print(f"BEHIND: {len(behind)} route(s) serve an older build than the newest published release"
              f" (feed generated {feed.get('generated')}, {age_of(feed.get('generated') or '')} old)")
        for prod, pl, tag, pub, ntag, nfile, npub in behind:
            # How long the newer release has existed decides what the row means: minutes reads as a publish
            # in flight, hours reads as a pointer nobody moved. The reader should not do that arithmetic.
            print(f"  {prod}/{pl}: route {tag} published {pub} | newest published {ntag} ({nfile}) {npub}"
                  f" | that release is {age_of(npub)} old")
    # Identity before counts: every feed row must name the build its tag names. A total that stays flat
    # proves nothing on its own, because a regression to a fixed asset name reuses a name already counted.
    id_rows = [(prod, pl, row) for prod, pd in sorted(feed.get("products", {}).items())
               for pl, row in sorted((pd.get("platforms") or {}).items()) if isinstance(row, dict) and row.get("file")]
    id_fail, id_ok, id_exempt = [], 0, 0
    for prod, pl, row in id_rows:
        token, why = identity(row.get("tag"), row.get("file"))
        carries = why is None and token is not None
        cls = classify_name(row.get("file") or "", [row.get("tag") or ""])
        if carries:
            id_ok += 1
        elif cls == "payload":
            id_fail.append((prod, pl, row.get("tag"), row.get("file"), token, why))
        else:
            id_exempt += 1
    if not QUIET:
        print("IDENTITY: %d of %d feed rows prove identity by name | payload-class name failures %d"
              " | the other %d are proved by tag identity (route must serve the newest published release of"
              " the same product and platform), so both assertions together cover all %d rows"
              % (id_ok, len(id_rows), len(id_fail), id_exempt, len(id_rows)))
        exempt = [(prod, pl) for prod, pl, row in id_rows
                  if not build_token(row.get("tag"), row.get("file"))[1]
                  and classify_name(row.get("file") or "", [row.get("tag") or ""]) != "payload"]
        if exempt:
            print("  fixed per-platform names, proved by tag identity instead: %s"
                  % ", ".join("%s/%s" % e for e in exempt))
    # THE FAILURE LINES PRINT IN QUIET MODE TOO. A quiet run that exits 1 with no line naming what failed
    # is the check asking to be trusted: on 2026-12-21 the hourly quiet run exited 1 on the eon/web identity
    # row and printed nothing about it, so the only way to learn the reason was to re-run without --quiet.
    # Quiet means "do not tell me it is fine", never "do not tell me what is wrong".
    for prod, pl, tag, f, token, why in id_fail:
        print("  IDENTITY FAIL: %s/%s serves %s from tag %s - %s"
              % (prod, pl, f, tag, why or "the tag names no build, so the name cannot be proved against it"))
    # The release lists stay the authority until the file has been compared with a same-day list read and
    # the two agree on the differing names. A file that pages a window of releases would make everything
    # older than the window invisible, which is worse than four requests an hour. RF_FILE_ONLY=1 is the
    # switch, and it is set by hand, after that comparison, never by the file simply existing.
    # The file is the source now: on 2026-12-10 the live file read 145 names and a same-day list read
    # read the same 145 names with none on one side only, which is the comparison that was owed before
    # the switch. RF_LIST_READ=1 cross-checks the lists again; without it the run costs no GitHub quota.
    # A RETIRED ROW'S PUBLISHED DATE IS THE ONLY RECORD OF WHEN THAT VERSION SHIPPED, because a retired row
    # owns no file. On 2026-12-25 every alhayat row was carrying the successor's build date
    # (2026-12-25T06:00:27Z for five rows, 10:06:55Z for android), which is a claim that a retired 2.7.14 was
    # published today. The date is recorded here with the version beside it, and retired_row_changes() decides
    # which of the two readings a move is: the family shipping again (a notice) or the row re-stamping itself
    # (a red). The version is what makes that decidable; without it the only honest sentence is the observation.
    retired_rows = {}
    for _p, _b in sorted((feed.get("products") or {}).items()):
        for _os, _row in sorted((((_b or {}).get("platforms")) or {}).items()):
            if isinstance(_row, dict) and str(_row.get("state") or "") == "retired":
                retired_rows["%s/%s" % (_p, _os)] = {"published": str(_row.get("published") or ""),
                                                     "version": str(_row.get("version") or "")}
    prev_rows = {}
    try:
        with open(FULL_TABLE.replace(".md", ".json")) as _fh:
            _state = json.load(_fh) or {}
        prev_rows = _state.get("retired_rows") or {}
        if not prev_rows:
            # A baseline written before the version was recorded. Its dates are kept and its versions are
            # unknown, which is a fact the notice below states rather than a red it asserts.
            prev_rows = {k: {"published": v, "version": ""}
                         for k, v in (_state.get("retired_published") or {}).items()}
    except Exception:
        prev_rows = {}
    retired_notices, retired_moved = retired_row_changes(retired_rows, prev_rows)
    for _k, _was, _now, _wv, _nv in retired_notices:
        if _wv and _nv:
            print("NOTICE: %s is retired and shipped again - version %s -> %s, published %s -> %s. A retired "
                  "family that publishes a new version is a release, not a drift, and the baseline follows it."
                  % (_k, _wv, _nv, _was, _now))
        else:
            print("NOTICE: %s is retired and its published date moved %s -> %s; the recorded baseline carries "
                  "no version for it, so whether the version moved cannot be read from the record. The row now "
                  "reads %s, and the version is recorded from here, so the next move can be read."
                  % (_k, _was, _now, _nv or "no version"))
    for _k, _was, _now, _wv, _nv in retired_moved:
        print("RED: %s is retired and its published date moved from %s to %s while its version stayed %s - a "
              "retired row owns no file, so that date is the only record of when the version shipped, and it "
              "now names a day this version did not ship" % (_k, _was, _now, _nv or "unknown"))
    if retired_rows:
        # The summary counts what was OBSERVED, split by what the record can tell: a move with the version
        # moving with it is a release, a move with the version standing still is the re-stamp, and a move
        # against a baseline that never recorded a version is neither until the next move.
        _known = sum(1 for _n in retired_notices if _n[3])
        _unknown = len(retired_notices) - _known
        _parts = []
        if retired_moved:
            _parts.append("%d re-stamped" % len(retired_moved))
        if _known:
            _parts.append("%d shipped again" % _known)
        if _unknown:
            _parts.append("%d moved with no version recorded" % _unknown)
        print("RETIRED STAMPS: %d retired row(s) recorded%s"
              % (len(retired_rows), "".join(", " + _p for _p in _parts)))
    fpay, foth = dupfeed_entries(dupfeed)
    file_only = dupfeed is not None
    agree = None
    if dupfeed is not None:
        file_names = {str(e.get("name") or "").lower() for e in (fpay + foth)
                      if isinstance(e, dict) and e.get("name")}
        list_names = {n for n, _ in dupes}
        if not rels:
            agree = None
            print("COMPARE: not run, no list read this run | duplicate-names.json holds %d differing name(s)"
                  % len(file_names))
        else:
            only_file = sorted(file_names - list_names)
            only_list = sorted(list_names - file_names)
            agree = not only_file and not only_list
            print("COMPARE: duplicate-names.json %d differing name(s) | release lists %d | %s"
                  % (len(file_names), len(list_names), "AGREE" if agree else "DISAGREE"))
            if not agree:
                # The check now trusts the generator's file. A generator that stopped writing its lists
                # correctly would make every route look current, so a divergence between the file and a
                # live list read is the one signal that the instrument itself has drifted.
                print("CROSS-CHECK DISAGREE: duplicate-names.json and the release lists do not name the same"
                      " files - the file is no longer safe as the source until this is explained")
            if not agree:
                if only_list:
                    print("  only the release lists have (%d): %s" % (len(only_list), ", ".join(only_list[:6])))
                if only_file:
                    print("  only duplicate-names.json has (%d): %s" % (len(only_file), ", ".join(only_file[:6])))
                # THE CAUSE, IN ONE LINE A CALLER CAN QUOTE. Measured 2026-12-28: the workflow's red line
# named three possible causes - a disagreement, a class count moved, a wrong sidecar - and
# the run that fired it was a name-on-one-side disagreement, so the log sent every reader
# at the class count. A red that names the wrong mechanism is worse than no sentence, so
# the cause is printed here, once, in the shape `CROSS-CHECK CAUSE: ...`, and the red
# quotes it. */
                cause = []
                if only_list:
                    cause.append("only the release lists have %d name(s) (%s)" % (len(only_list), ", ".join(only_list[:6])))
                if only_file:
                    cause.append("only duplicate-names.json has %d name(s) (%s)" % (len(only_file), ", ".join(only_file[:6])))
                print("CROSS-CHECK CAUSE: duplicate-names.json and the release lists do not name the same files - %s" % "; ".join(cause))
        classes_extra = {"file_names": len(file_names), "list_names": (len(list_names) if rels else None),
                         "agree": agree}
    else:
        classes_extra = {"file_names": None, "list_names": None, "agree": None}
    if file_only:
        payload_names = [(e.get("name"), e.get("digests") or []) for e in fpay
                         if isinstance(e, dict) and e.get("name")]
        other_names = [(e.get("name"), e.get("digests") or []) for e in foth
                       if isinstance(e, dict) and e.get("name")]
        behind = behind_from_newest(feed, dupfeed.get("newest")) or behind
        behind, feed_lag = split_feed_lag(behind, feed_gen)
        source = "duplicate-names.json (generated %s)" % (dupfeed.get("generated") or "unknown")
    else:
        payload_names = [(n, g) for n, g in dupes if classify_name(n, [x.get("tag") for x in g]) == "payload"]
        other_names = [(n, g) for n, g in dupes if classify_name(n, [x.get("tag") for x in g]) != "payload"]
        source = "release lists"
    # --- audit of the instrument itself -----------------------------------------------------------
    # On the file-only path the two classes are read out of the generator's own buckets, so a count that
    # moves has nothing behind it but another program's opinion - which is how installer/other went 78 to
    # 79 on 2026-12-25 with no name to go with it. The classes are therefore computed here as well, from
    # the same table, with classify_name - the rule the release lists are counted by - and any name where
    # the two readings disagree is printed with both of them. Measured at generation
    # 2026-12-25T00:09:38.524Z: they disagree on five names, the four <product>-payload-manifest.json and
    # SHA256SUMS, which the generator buckets as payload and the rule calls checksum because a file of
    # sums says nothing about which build is served. The count carried below stays on the generator's
    # buckets so the reviewed baseline stays comparable; this audit is what turns a moved number into a
    # finding with names attached instead of a number to carry forward.
    if dupfeed is not None:
        _tags_by_name = {str(e.get("name")): [str(r) for r in (e.get("releases") or [])]
                         for e in (fpay + foth) if isinstance(e, dict) and e.get("name")}
        _gen_bucket = {}
        for _e in fpay:
            if isinstance(_e, dict) and _e.get("name"):
                _gen_bucket[str(_e.get("name"))] = "payload"
        for _e in foth:
            if isinstance(_e, dict) and _e.get("name"):
                _gen_bucket.setdefault(str(_e.get("name")), "installer/other")
        _mine = {n: classify_name(n, t) for n, t in _tags_by_name.items()}
        _mp = sum(1 for v in _mine.values() if v == "payload")
        _gp = sum(1 for v in _gen_bucket.values() if v == "payload")
        _diff = sorted(n for n in _tags_by_name
                       if (_mine[n] == "payload") != (_gen_bucket.get(n) == "payload"))
        print("CLASS AUDIT: classify_name over the table says payload %d / other %d | the generator's buckets "
              "say payload %d / other %d | %s"
              % (_mp, len(_mine) - _mp, _gp, len(_gen_bucket) - _gp,
                 "AGREE" if not _diff else "DISAGREE on %d name(s)" % len(_diff)))
        for _n in _diff:
            print("  FINDING: %s - the generator buckets it %s, classify_name calls it %s (%d release(s) "
                  "recorded, %d whose tag has no -payload-)"
                  % (_n, _gen_bucket.get(_n), _mine[_n], len(_tags_by_name[_n]),
                     sum(1 for t in _tags_by_name[_n] if "-payload-" not in t)))
    # Sidecars folded before the count, so a manifest and its .sha256 are one entry. The basis label says
    # so, because a count taken on a different basis is not comparable with one taken before the fold -
    # reviewed_baseline() refuses a baseline whose basis moved, which is what makes this a re-baseline
    # rather than a quiet drop of twenty names.
    payload_names, payload_pairs = fold_sidecars(payload_names, "payload")
    other_names, other_pairs = fold_sidecars(other_names, "installer/other")
    # Which releases carry each name, for the family check below: from the file's own entries when the
    # file is the source, from the release list when the lists are.
    if dupfeed is not None:
        _rels = {str(e.get("name") or ""): [str(r) for r in (e.get("releases") or [])]
                 for e in (fpay + foth) if isinstance(e, dict) and e.get("name")}
        _digs = {str(e.get("name") or ""): [str(d) for d in (e.get("digests") or [])]
                 for e in (fpay + foth) if isinstance(e, dict) and e.get("name")}
        releases_of = lambda n: _rels.get(n, [])
    else:
        _by_name = dict(dupes)
        releases_of = lambda n: [str(x.get("tag") or "") for x in (_by_name.get(n) or [])]
    payload_names, web_reds_p = fold_web_families(payload_names, releases_of, "payload")
    other_names, web_reds_o = fold_web_families(other_names, releases_of, "installer/other")
    web_reds = web_reds_p + web_reds_o

    # --- what the sidecars say, in the run that can afford the reads -------------------------------
    # The fold proves the pair is there; this proves the sidecar tells the truth about its manifest. It
    # costs one read per pair through the Worker's /gh door, so it rides the daily run rather than the
    # hourly one: RF_LIST_READ=1 (the daily cross-check) or RF_SIDECAR_READS=1 turns it on.
    sidecar_unreadable = 0
    sidecar_disagree = False
    sidecar_all_unreadable = False
    if os.environ.get("RF_LIST_READ") or os.environ.get("RF_SIDECAR_READS"):
        pairs = payload_pairs + other_pairs
        disagree, unreadable_names, timed_out = [], [], []
        _budget_started = time.monotonic()
        _budget_spent = [0]
        def _spent():
            return (time.monotonic() - _budget_started) >= SIDECAR_BUDGET_SEC
        for base, side in pairs:
            rels_b = _rels.get(base) or []
            digs_b = _digs.get(base) or []
            if not rels_b:
                sidecar_unreadable += 1
                unreadable_names.append(base + " (no release recorded)")
                continue
            if _spent():
                _budget_spent[0] += 1
                sidecar_unreadable += 1
                unreadable_names.append("%s (not attempted: the %ds sidecar budget was spent)"
                                        % (side, SIDECAR_BUDGET_SEC))
                continue
            # The sidecar is looked for in each release the name is recorded in, newest first, and the
            # digest it is held against is that release's own. A name can be duplicated across releases
            # where only some of them carry the sidecar - measured 2026-12-16: FORGE's and PRISM's three
            # desktop sidecars 404 in forge-desktop-v1.0.42 and prism-desktop-v1.0.103 while the same
            # names are served by later releases - so reading only the newest would call a pair
            # unreadable when the pair is fine one release over.
            state, stated, tag, want = "unreadable", None, (rels_b[0] if rels_b else "?"), ""
            for i, t in enumerate(rels_b[:3]):
                w = digs_b[i] if i < len(digs_b) else ""
                if _spent():
                    tag = t
                    break
                text, why, secs = read_sidecar(side, t)
                if why in ("timeout", "error") or why.startswith("http-"):
                    timed_out.append((side, t, why, secs))
                st, sd = sidecar_verdict(base, w, side, text)
                if st != "unreadable":
                    state, stated, tag, want = st, sd, t, w
                    break
                state, stated, tag, want = st, sd, t, w
            if state == "disagree":
                disagree.append((side, tag, stated, want))
            elif state == "unreadable":
                sidecar_unreadable += 1
                unreadable_names.append("%s in %s" % (side, tag))
        _elapsed = time.monotonic() - _budget_started
        print("SIDECAR CONTENTS: %d pair(s) read | %d disagree | %d unreadable | %ds of the %ds budget used"
              % (len(pairs) - sidecar_unreadable, len(disagree), sidecar_unreadable, int(_elapsed), SIDECAR_BUDGET_SEC))
        if unreadable_names:
            print("  not read: " + ", ".join(sorted(unreadable_names)))
        for side, tag, why, secs in timed_out:
            print("  TIMED OUT: %s in %s answered %s after %.1fs - %ds is the read timeout, so that address "
                  "is a could-not-measure and not a pair that disagreed"
                  % (side, tag, why, secs, SIDECAR_READ_TIMEOUT))
        if _budget_spent[0]:
            print("SIDECAR BUDGET: the %ds budget was spent with %d pair(s) never attempted - they are named "
                  "unread above, and the verdict below is about what was measured, not about them"
                  % (SIDECAR_BUDGET_SEC, _budget_spent[0]))
        for side, tag, stated, want in disagree:
            print("RED: %s in %s states %s, but %s is recorded as %s - a pair that is present and disagrees "
                  "is a silent lie about a digest, which is worse than a missing pair"
                  % (side, tag, stated, side[:-7], want))
        # A red is a red and the run says so; a block that could not be measured is reported as
        # could-not-measure AND the verdict line below still prints, because a check that exits before its
        # verdict tells nobody what it did manage to measure.
        sidecar_disagree = bool(disagree)
        sidecar_all_unreadable = bool(pairs) and sidecar_unreadable == len(pairs)
        if sidecar_all_unreadable:
            print("COULD-NOT-RUN: no sidecar could be read, so whether any of them states its manifest's "
                  "digest was not measured - the verdict below is still printed and this run exits 3")
    basis_label = (("duplicate-names.json payload/installer, sidecars and web families folded" if file_only
                    else "release lists classify_name, sidecars and web families folded"))
    rev = reviewed_baseline(REVIEWED_BASELINE, basis_label)
    # THE PREVIOUS TABLE IS KEPT BESIDE THE CURRENT ONE. A check that can only compare against itself
    # cannot answer the question it is asked: on 2026-12-25 installer/other went 78 to 79 and the only
    # table on disk was the one this run had just written, so which name moved could not be read out of
    # it. The previous generation's table is kept here and read before the new one lands.
    PREV_TABLE = FULL_TABLE.replace(".md", ".prev.json")
    prev_classes, prev_names = {}, set()
    try:
        with open(PREV_TABLE) as _fh:
            _prev = json.load(_fh) or {}
        prev_classes = _prev.get("class_names") or {}
        prev_names = {e.get("name") for e in (_prev.get("names") or [])}
    except Exception:
        prev_classes, prev_names = {}, set()
    classes = {"basis": basis_label, "payload": len(payload_names), "other": len(other_names),
               "payload_names": sorted(n for n, _ in payload_names),
               "other_names": sorted(n for n, _ in other_names),
               "total": len(payload_names) + len(other_names),
               "measured_from_feed": (dupfeed or {}).get("generated") or feed.get("generated") or "unknown",
               "source": source, **classes_extra}
    if web_reds:
        # A family with two ids in one release is the ambiguity the payload class exists for, and it is
        # not a growth: it is wrong now, whatever the count says.
        for line in web_reds:
            print("RED: " + line)
        return 1
    dp = classes["payload"] - rev["payload"] if rev else 0
    do = classes["other"] - rev["other"] if rev else 0
    def baseline_name_diff(classes, rev):
        """What the measured name sets differ from the REVIEWED baseline's own name sets, both directions.

        The baseline has always stored the names it accepted - payload_names and other_names - but a run only
        ever printed the names the WINDOW added, so a count that moved by more than the window could name was
        reported as a number with one name beside it. Measured 2026-12-28: "installer/other 80 (+2 vs reviewed
        78)" named one name, because the other unit entered between the baseline's feed (2026-12-21T18:26Z)
        and the previous table, and nothing compared against the baseline's own names. A count that moved is a
        question; this is the answer, whether or not the window is wide enough to see it.
        """
        out = []
        if not rev:
            return out
        for label, now, was in (("payload", classes.get("payload_names") or [], rev.get("payload_names") or []),
                                ("installer/other", classes.get("other_names") or [], rev.get("other_names") or [])):
            if not was:
                continue
            entered = sorted(set(now) - set(was))
            gone = sorted(set(was) - set(now))
            if not entered and not gone:
                continue
            out.append("against the reviewed baseline's own names (%s, %d name(s)): %d name(s) are not in it%s; "
                       "%d name(s) it carries that this table does not%s"
                       % (label, len(was), len(entered),
                          " (" + ", ".join(entered) + ")" if entered else "",
                          len(gone), " (" + ", ".join(gone) + ")" if gone else ""))
        return out
    def _entered(key, label, names_now):
        """The names in this class now that were not in the previous table's copy of it, or None when
        there is no previous table to ask."""
        was = prev_classes.get(key)
        if was is None:
            was = prev_classes.get(label)
        if was is None:
            return None
        return sorted(set(names_now) - set(was))

    payload_entered = _entered("payload", "payload", classes["payload_names"])
    other_entered = _entered("other", "installer/other", classes["other_names"])
    # A CLASS THAT GAINED A NAME IS THE FAULT; A DIFFERING COPY UNDER A NAME ALREADY THERE IS CHURN.
    # The count and the growth sentence print either way, so the churn stays visible - it just does not
    # decide the exit any more. The reviewed baseline is untouched: a baseline moved to match whatever the
    # tree happens to contain is the same as no baseline at all.
    payload_moved = bool(rev) and dp > 0
    other_moved = bool(rev) and do > 0
    payload_growth = growth_kind(payload_moved, payload_entered)
    other_growth = growth_kind(other_moved, other_entered)
    payload_grew = payload_growth in ("named", "unnamed")
    other_grew = other_growth in ("named", "unnamed")
    payload_churn = payload_growth == "churn"
    other_churn = other_growth == "churn"
    if payload_moved or other_moved:
        # NAME WHAT MOVED - a growth that decides the run and a churn that does not are both named here,
        # because a count that moved with nothing said about it is the thing a reader cannot act on.
        # NAME WHAT GREW. A class total that moved is a question; these lines are the answer, and a
        # growth nobody can name is a growth that gets accepted by default.
        # The label a person reads is "installer/other"; the key the table stores is "other". Looking up
        # the label found nothing on every run, so an installer/other growth could never name its name -
        # measured 2026-12-25: the +1 that had been open all night printed "no previous table was kept"
        # on a run whose previous table was sitting right there with all 79 names in it.
        for cls, key, grew, names_now in (("payload", "payload", payload_moved, classes["payload_names"]),
                                          ("installer/other", "other", other_moved, classes["other_names"])):
            if not grew:
                continue
            was = prev_classes.get(key)
            if was is None:
                was = prev_classes.get(cls)
            if was is None:
                print("GROWTH: the %s class grew and no previous table was kept, so which name entered it "
                      "cannot be named from this run - the next run will name it, and until then this run "
                      "stays red rather than assuming the growth was churn" % cls)
                continue
            entered = sorted(set(names_now) - set(was))
            left = sorted(set(was) - set(names_now))
            for n in entered:
                grp = next((g for name, g in (dupes or []) if name == n), [])
                stamps = ", ".join(sorted({"%s %s" % (g.get("tag"), g.get("published")) for g in grp}))[:300]
                if not grp:
                    # A file-only run has no copy detail of its own, but the generator's file names the
                    # releases each name was seen in - enough to say where the entering name came from
                    # instead of printing "0 copy(ies)".
                    rels = (_rels.get(n) or []) if dupfeed is not None else []
                    stamps = ("in %d release(s): %s" % (len(rels), ", ".join(rels[:4]))) if rels else "no release recorded"
                print("GROWTH: %s entered the %s class (%d copy(ies): %s)" % (n, cls, len(grp), stamps))
            if not entered:
                # The movement that is graded is the one against the reviewed baseline, not the difference
                # in name counts between two tables that already agree: printing the latter said "moved by
                # 0" for a class the counts line called +1, which is two numbers for one fact.
                print("CHURN: the %s class moved by %d against the reviewed %d and no name entered it - a name "
                      "already here gained a differing copy, so what changed is a copy, not a file. Reported, "
                      "not a failure." % (cls, dp if cls == "payload" else do, rev[cls if cls == "payload" else "other"]))
            for n in left:
                print("GROWTH: %s left the %s class" % (n, cls))
        if prev_names:
            # dupes holds (name, copies) pairs, not dicts: the dict form crashed the first list-read run
            # that had a previous table to compare with (2026-12-25 05:18, AttributeError on .get), which
            # is the one run shape that reaches this line.
            for n in sorted({n for n, _ in (dupes or [])} - prev_names):
                print("GROWTH: %s is new in the differing set since the previous table" % n)
    if dupes and (payload_grew or not QUIET):
        report_collisions(payload_names if QUIET else dupes, served, QUIET)
    if ACCEPT_BASELINE:
        who = (os.environ.get("RF_ACCEPTED_BY") or "agent-01M98C133VY9781Y6785DG3MC1")
        reason = (os.environ.get("RF_REASON") or "").strip()
        if not reason:
            print("REFUSED: accepting a reviewed baseline needs a reason. Pass RF_REASON=\"...\" saying what"
                  " the change is and why it is acceptable, or the line becomes a rubber stamp.", file=sys.stderr)
            return 3
        doc = accept_baseline(REVIEWED_BASELINE, classes, reason, who)
        if rev:
            print("REVIEWED BASELINE ACCEPTED: payload %d (was %d, %+d) | installer/other %d (was %d, %+d) |"
                  " accepted by %s at %s | reason: %s"
                  % (doc["payload"], rev["payload"], dp, doc["other"], rev["other"], do,
                     doc["accepted_by"], doc["accepted_at"], doc["reason"]))
        else:
            print("FIRST REVIEWED BASELINE: payload %d, installer/other %d (nothing to compare against, so no"
                  " delta) | accepted by %s at %s | reason: %s"
                  % (doc["payload"], doc["other"], doc["accepted_by"], doc["accepted_at"], doc["reason"]))
        return 0
    no_baseline = not rev
    if not rev:
        # No reviewed number exists. This run measured, and it compares nothing: it says so and it is
        # loud, because a green from a comparison that never happened is the failure this replaced. It is
        # also not a green: the growth question was not answered, so the exit code says could-not-measure
        # rather than 0. A line nobody reads is not a safeguard.
        print("COULD-NOT-MEASURE: NO REVIEWED BASELINE - measured payload %d, installer/other %d from %s, and"
              " compared nothing, so whether the duplicate count grew was not answered."
              " Accept the number explicitly: python3 route-freshness.py --accept-baseline with RF_REASON set."
              % (classes["payload"], classes["other"], source))
    elif QUIET:
        # The window rule, applied in BOTH directions. It used to fire only when the number fell, which
        # protected the direction that annoyed the check and let an increase be graded as a finding: a
        # windowed file cannot answer the duplicate question either way, so an increase from it is not a
        # red and a fall from it is not a green. Both are unmeasurable, and saying so once here is what
        # stops the reviewed number from being re-accepted every time the window slides (94 -> 77 -> 93
        # between 2026-12-13 and 2026-12-14 is the same window moving, not three events).
        feed_doc = dupfeed or {}
        if dupfeed is not None and not feed_doc.get("full_read") and rev:
            moved = []
            if payload_grew:
                reviewed = set(rev.get("payload_names") or [])
                moved += ["payload: " + n for n, _ in payload_names if n and n not in reviewed]
            if other_grew:
                reviewed = set(rev.get("other_names") or [])
                moved += ["installer/other: " + n for n, _ in other_names if n and n not in reviewed]
            if moved:
                print("names the window added (%d): %s" % (len(moved), ", ".join(sorted(moved))))
            # THE WINDOW IS NOT THE ONLY THING THAT MOVED THE COUNT. Whatever the window could not see is
            # still a name the baseline has or lacks, and it is named here rather than left as arithmetic.
            for line in baseline_name_diff(classes, rev):
                print(line)
            print("COULD-NOT-RUN: the duplicate report covers only releases since %s (full_read false, %s"
                  " release row(s) read), so payload %d and installer/other %d are a window rather than a"
                  " count. Reviewed %d / %d, measured now %d / %d. A windowed file cannot answer the"
                  " duplicate question in either direction, so this run does not grade it: no red, no green."
                  " The full read is what sets the number, and it is taken with RF_LIST_READ=1."
                  % (feed_doc.get("covers_releases_since") or "an unstated point",
                     feed_doc.get("releases_read", "?"),
                     classes["payload"], classes["other"],
                     rev["payload"], rev["other"], classes["payload"], classes["other"]))
            return 3
        if payload_grew:
            # The added names, not the class. A red that says "+3" and then lists all seventy tells a reader
            # nothing they can act on; the delta is the finding.
            reviewed = set(rev.get("payload_names") or [])
            added = [n for n, _ in payload_names if n not in reviewed]
            if reviewed:
                print("RED: the payload class grew by %d name(s) against the reviewed %d. Added: %s"
                      % (dp, rev["payload"], ", ".join(sorted(added)) if added else "none by name - the count "
                         "moved without a name moving, which means the reviewed name set is out of date"))
            else:
                print("RED: the payload class grew by %d name(s) against the reviewed %d, and the reviewed set "
                      "was recorded without names (accepted %s), so the added names cannot be named from this "
                      "record. Record them on the next acceptance: --accept-baseline now stores the name set."
                      % (dp, rev["payload"], rev.get("accepted_at") or "unknown"))
        elif other_grew:
            # Same rule as the payload branch: name the delta. This branch was the one that could not,
            # which is how a growth of sixteen real product names arrived as a bare number on 2026-12-14.
            reviewed = set(rev.get("other_names") or [])
            added = [n for n, _ in other_names if n and n not in reviewed]
            if reviewed:
                print("RED: the installer/other class grew by %d name(s) against the reviewed %d. Added: %s"
                      % (do, rev["other"], ", ".join(sorted(added)) if added else "none by name - the count "
                         "moved without a name moving, which means the reviewed name set is out of date"))
            else:
                print("RED: the installer/other class grew by %d name(s) against the reviewed %d, and the "
                      "reviewed set was recorded without names (accepted %s), so the added names cannot be "
                      "named from this record (reviewed by %s: %s)"
                      % (do, rev["other"], rev.get("accepted_at") or "unknown", rev["accepted_by"], rev["reason"]))
        elif payload_churn or other_churn:
            # The count moved and every name was already in the class: a differing copy under a name that is
            # already there. Named here so it stays visible, and it does not decide the exit.
            for cls, moved, kind in (("payload", dp, payload_growth), ("installer/other", do, other_growth)):
                if kind == "churn":
                    print("CHURN: the %s class moved by %d and no name entered it - a name already here gained a "
                          "differing copy. Reported, not a failure; the reviewed baseline stays at %d / %d."
                          % (cls, moved, rev["payload"], rev["other"]))
        elif dp < 0 or do < 0:
            # A windowed report cannot answer the duplicate question, and calling its lower number a fall
            # is how a blind audit passes for a clean tree. On 2026-12-13 the generator began reading the
            # release list only back to the previous generation; its duplicate report dropped from 161
            # names to 15 in one generation while versions.json stayed complete, and this line called that
            # "accept the lower number". A report that is not a full read says so in full_read, and until
            # one is, this run measures a window and refuses to grade it.
            feed_doc = dupfeed or {}
            if not feed_doc.get("full_read"):
                print("COULD-NOT-RUN: the duplicate report covers only releases since %s (full_read false,"
                      " %s release row(s) read), so payload %d and installer/other %d are a window rather"
                      " than a fall against the reviewed %d / %d. The daily full read is what reconciles it;"
                      " until then the duplicate audit is blind and this is not a green."
                      % (feed_doc.get("covers_releases_since") or "an unstated point",
                         feed_doc.get("releases_read", "?"),
                         classes["payload"], classes["other"], rev["payload"], rev["other"]))
                return 3
            print("duplicate classes fell: payload %d (%+d) | installer/other %d (%+d) against the reviewed"
                  " numbers in a FULL read - that is a real fall, not a window: accept it explicitly or"
                  " investigate it"
                  % (classes["payload"], dp, classes["other"], do))
    else:
        print("SOURCE: %s" % source)
        if rev:
            window_note = ""
            if dupfeed is not None and not (dupfeed or {}).get("full_read"):
                window_note = (" | WINDOW: full_read false, releases since %s - these deltas are not graded"
                               % ((dupfeed or {}).get("covers_releases_since") or "an unstated point"))
            print("DUPLICATE CLASSES: payload %d (%+d vs reviewed %d) | installer/other %d (%+d vs reviewed %d)"
                  " | reviewed %s by %s: %s%s"
                  % (classes["payload"], dp, rev["payload"], classes["other"], do, rev["other"],
                     rev["accepted_at"], rev["accepted_by"], rev["reason"], window_note))
        else:
            print("DUPLICATE CLASSES: payload %d | installer/other %d | no reviewed baseline to compare against"
                  % (classes["payload"], classes["other"]))
    gap_line = no_releases_line(gaps, rels, QUIET)
    if gap_line:
        print(gap_line)
        if rels:
            for prod, pl, tag, pub in gaps:
                print(f"  {prod}/{pl}: route {tag} published {pub}")
    if not dupes:
        # File-only run: no list-derived table to build. It used to write an empty name list over the
        # previous one, which destroyed the only record of which names were duplicated - on 2026-12-10
        # that is why the two names that appeared between 15:52 and the recording could not be named.
        # Keep the names that are there; only the counts are refreshed.
        keep = {}
        try:
            with open(FULL_TABLE.replace(".md", ".json")) as fh:
                keep = (json.load(fh) or {}).get("names") or []
        except Exception:
            keep = []
        payload = {"generated": feed.get("generated"), "classes": classes,
                   "class_names": {"payload": classes["payload_names"], "other": classes["other_names"]},
                   "retired_published": {k: v["published"] for k, v in retired_rows.items()},
                   "retired_rows": retired_rows, "names": keep}
        # THE PREVIOUS TABLE IS KEPT HERE TOO, not only on a full read. A file-only run rewrites the .json,
        # so without this copy the growth print said "no previous table was kept" every hour between two
        # full reads, and a growth that arrived in that window could not be named until 03:37 - which is
        # exactly the case the previous-table fix exists for. The class names go into the file as well, so
        # the table a file-only run leaves behind can still answer "which name entered" next hour.
        try:
            import shutil as _shutil
            _cur = FULL_TABLE.replace(".md", ".json")
            if os.path.exists(_cur):
                _shutil.copyfile(_cur, PREV_TABLE)
        except Exception as _e:
            print("WARNING: the previous duplicate table could not be kept (%s), so a growth next run will "
                  "not be nameable from a diff" % _e)
        with open(FULL_TABLE.replace(".md", ".json"), "w") as fh:
            json.dump(payload, fh)
    if dupes:
        table = write_full_table(dupes, served, FULL_TABLE)
        payload = {"generated": feed.get("generated"), "classes": classes,
                   "class_names": {"payload": classes["payload_names"], "other": classes["other_names"]},
                   "retired_published": {k: v["published"] for k, v in retired_rows.items()},
                   "retired_rows": retired_rows,
                   "names": [{"name": n,
                              "copies": [{"tag": g["tag"], "published": g["published"], "bytes": g.get("size"),
                                          "sha256": (g.get("digest") or "").split("sha256:")[-1],
                                          "served": any((s.get("sha256") or "").lower() == (g.get("digest") or "").split("sha256:")[-1]
                                                        and s.get("tag") == g["tag"] for s in served.get(n, []))}
                                         for g in grp]}
                             for n, grp in dupes]}
        # Keep the table this run replaced, so the next growth can be diffed against it rather than
        # against itself. Copied before the current one is written.
        try:
            import shutil as _shutil
            _cur = FULL_TABLE.replace(".md", ".json")
            if os.path.exists(_cur):
                _shutil.copyfile(_cur, PREV_TABLE)
        except Exception as _e:
            print("WARNING: the previous duplicate table could not be kept (%s), so a growth next run will "
                  "not be nameable from a diff" % _e)
        with open(FULL_TABLE.replace(".md", ".json"), "w") as fh:
            json.dump(payload, fh)
        print(f"FULL TABLE: every duplicated name and every copy written to {table} - publish it as a File and link it, do not paste it here")
        print("duplicate names: %d payload (%s), %d installer/other (%s)"
              % (classes["payload"],
                 "FAILURE - a name entered" if payload_grew else ("churn, reported" if payload_churn else "unchanged"),
                 classes["other"],
                 "FAILURE - a name entered" if other_grew else ("churn, reported" if other_churn else "unchanged")))
    # Duplicated names are a standing condition reported above, not a failure: the green line is about
    # routes being current and the payload class not growing, and it carries the feed's generation and
    # age because a green with no freshness stamp is a green nobody can check.
    # A GREEN LINE INSIDE A RED RUN IS THE WORST OF BOTH. Measured 2026-12-26: with a fresh document and a
    # stopped generator the run printed "ok: every route serves the newest published release ..." and then
    # exited 1 on the generator's age - two true sentences, and a reader who stops at the ok line reads a
    # green. So the age is read before the green line and the line is withheld when the age is the fault.
    _gen_cad2, _gen_cad_note2 = generation_cadence(workflow_crons())
    generator_stale, _, generator_stale_reason = generator_age_fault(
        generator_runs(), doc_t=_stamp(feed.get("generated") or ""), cadence=_gen_cad2, cadence_note=_gen_cad_note2)
    if not behind and not payload_grew and not other_grew and rev and not QUIET and not generator_stale:
        churn_note = ""
        if payload_churn or other_churn:
            churn_note = ("; %s moved by %d with no name entering the class (churn, named above)"
                          % ("installer/other" if other_churn else "payload",
                             do if other_churn else dp))
        print(f"ok: {rows} feed rows, every route serves the newest published release, no SERVED file name carries two different files, no new name entered a duplicate class"
              f" (feed generated {feed.get('generated')}, {age_of(feed.get('generated') or '')} old |"
              f" source {source}){churn_note}")
    strict = os.environ.get("RF_STRICT_COMPARE") == "1"
    if strict and not rels:
        print("CROSS-CHECK DID NOT RUN: the release lists were not read this run (see the skipped read above),"
              " so agreement between the file and the lists is unproven", file=sys.stderr)
        return 3
    # A duplicate name is not by itself a failure any more: the payload class is, because it is the one
    # that can point a route at a file that is not the build. Installer names reused across releases are
    # counted and reported, and they do not redden the run.
    if sidecar_disagree:
        return 1
    if not rev:
        return 3
    # 0 pass, 1 fail, 3 could-not-measure - the repo's three codes and no fourth. This used to return 2 for
    # a red, which reads as neither a pass nor a failure to any caller that follows the convention, and a
    # red nobody's caller recognises is a red that gets ignored.
    if retired_moved:
        return 1
    # THE GENERATOR'S OWN AGE, read here as well as printed beside the GENERATOR row. The print lives in
    # source_stamp_guard, which runs before this and has no way to hand a value back, so this is a second
    # read of the same endpoint rather than a module global: both are "how long ago did the generator last
    # succeed", a second apart, and they cannot disagree in a way that matters. Measured 2026-12-26: the
    # first version of this referenced a name that existed only in the other function, and the whole check
    # died with a NameError AFTER printing a green - a crash that reads as a red exit with no verdict line.
    if generator_stale:
        print(f"GENERATOR STALE: {generator_stale_reason}")
    code = freshness_exit(behind, missing_rows, payload_grew, other_grew, id_fail, strict, agree, no_baseline,
                          feed_stale=feed_stale, generator_stale=bool(generator_stale))
    # A could-not-measure never turns a red green; it only keeps a run from claiming a green it did not earn.
    if code == 0 and sidecar_all_unreadable:
        return 3
    return code


def self_test_retired_rule():
    """The version decides whether a moved retired date is a release or a re-stamp.

    Measured 2027-01-02: five alhayat retired rows carried a date that had moved, the gate printed "a row that
    re-stamps itself every generation", and the truth was alhayat-desktop-v2.6.27 published at that stamp with
    the version moved on all five. Both branches are here, plus the two that must stay silent and the one the
    record cannot answer.
    """
    def row(pub, ver):
        return {"published": pub, "version": ver}

    cases = [
        ("date and version both moved", {"a/linux": row("2027-01-02T11:56:02Z", "2.6.27")},
         {"a/linux": row("2026-12-22T20:38:20Z", "2.6.25")}, 1, 0),
        ("only the date moved", {"a/linux": row("2027-01-02T11:56:02Z", "2.6.25")},
         {"a/linux": row("2026-12-22T20:38:20Z", "2.6.25")}, 0, 1),
        ("the date did not move", {"a/linux": row("2026-12-22T20:38:20Z", "2.6.25")},
         {"a/linux": row("2026-12-22T20:38:20Z", "2.6.25")}, 0, 0),
        ("the baseline carries no version", {"a/linux": row("2027-01-02T11:56:02Z", "2.6.27")},
         {"a/linux": row("2026-12-22T20:38:20Z", "")}, 1, 0),
        ("no baseline row at all", {"a/linux": row("2027-01-02T11:56:02Z", "2.6.27")}, {}, 0, 0),
    ]
    bad = 0
    for label, now_rows, prev_rows, want_notices, want_moved in cases:
        notices, moved = retired_row_changes(now_rows, prev_rows)
        ok = len(notices) == want_notices and len(moved) == want_moved
        bad += 0 if ok else 1
        print("SELF-TEST retired rule: %-32s -> %d notice(s), %d red(s) (want %d, %d) %s"
              % (label, len(notices), len(moved), want_notices, want_moved, "PASS" if ok else "FAIL"))
    return 2 if bad else 0


def self_test_growth_rule():
    """A growth decides the exit by whether a NAME entered the class, not by whether the count moved.

    Measured 2026-12-25: installer/other sat at 79 against a reviewed 78 for hours. Nothing had entered the
    class - a name already there had gained a second, differing copy - and the hourly watch read non-zero
    every hour for it. Each case below is that decision, so a rule that goes back to "any growth is a fault"
    or forward to "any growth is fine" fails here.
    """
    cases = [
        ("the count did not move", False, [], "unchanged"),
        ("the count did not move, with names to compare", False, ["a", "b"], "unchanged"),
        ("a name entered the class", True, ["a", "b", "c"], "named"),
        ("the count moved and no name entered it", True, [], "churn"),
        ("the count moved with no previous table to ask", True, None, "unnamed"),
    ]
    bad = 0
    for label, moved, entered, want in cases:
        got = growth_kind(moved, entered)
        ok = got == want
        bad += 0 if ok else 1
        print("SELF-TEST growth rule: %-50s -> %s (want %s) %s" % (label, got, want, "PASS" if ok else "FAIL"))
    # and the exit codes those kinds produce: churn green, a named growth red, an unnameable growth red
    for label, kind, want in (("churn alone", "churn", 0), ("a name entered", "named", 1), ("unnamed growth", "unnamed", 1)):
        grew = kind in ("named", "unnamed")
        got = freshness_exit(False, [], grew, False, [], False, True, False)
        ok = got == want
        bad += 0 if ok else 1
        print("SELF-TEST growth rule: %-50s -> exit %s (want %s) %s" % (label, got, want, "PASS" if ok else "FAIL"))
    return 2 if bad else 0


def self_test_dupfeed_carry():
    """A duplicate report older than the feed is a carry or a defect, and the feed's own document says which.

    Measured 2027-01-01: at 02:34:04.520Z build.json moved and the served duplicate-names.json stayed at
    2026-12-31T21:22:12.738Z, and this check printed only "the feed has moved 312 min past the source" - a lag
    with no cause. The generation was a WINDOWED read, which by design writes the window under its own name and
    carries the last full read into the tree. At 03:02:59.805Z a full read wrote both and the stamps matched.
    """
    bad = 0
    for label, lag, windowed, want, forbid in (
            ("a windowed generation that carried the last full read", 312, True, "carried into this tree by design", "not a carry"),
            ("a full read that left the duplicate report behind", 312, False, "is not a carry", "by design"),
            ("a feed and a duplicate report written together", 0, True, "", "carried"),
            ("a duplicate report ahead of the feed", -5, False, "", "not a carry")):
        got = dupfeed_carry_clause(lag, windowed)
        ok = (want in got) and (forbid not in got)
        bad += 0 if ok else 1
        print("SELF-TEST dupfeed carry: %-52s -> %-46s %s"
              % (label, (got.strip()[:46] or "(no clause)"), "PASS" if ok else "FAIL"))
    if bad:
        return 2
    print("SELFTEST OK: an older duplicate report is named as a carry when the feed's own document says the "
          "generation read a window, and named as a defect when it says the generation read the full list")
    return 0


def self_test_source_clock():
    """The clock that answers "has the generator run" is build.json, not the duplicate report.

    Measured 2027-01-01 04:48: build.json 2027-01-01T02:34:04.520Z and duplicate-names.json
    2026-12-31T21:22:12.738Z, with every route serving the newest published release - and this check printed
    "PAST the cadence the generator is asked for ... so the generator has stopped" about a feed fourteen
    minutes old, because it read the duplicate document's age as the generator's. Both directions are held
    here: a stale duplicate report beside a fresh feed is not a stopped generator, and a stale build.json is.
    """
    now = datetime(2027, 1, 1, 2, 48, 30, tzinfo=timezone.utc)
    fresh = "2027-01-01T02:34:04.520Z"   # 14 min before `now`
    stale = "2026-12-31T21:22:12.738Z"   # 326 min before `now`
    bad = 0
    for label, b, d, want_past in (
            ("a fresh feed beside a stale duplicate report", fresh, stale, False),
            ("a stale feed beside a fresh duplicate report", stale, fresh, True),
            ("a stale feed beside a stale duplicate report", stale, stale, True),
            ("a fresh feed beside a fresh duplicate report", fresh, fresh, False)):
        c = source_clock(b, d, now)
        line = source_age_line(c["age"], 1560, "full read", "hourly run", 300, "37 */4 * * *")
        past = "PAST the cadence" in line
        ok = (past == want_past) and c["stamp"] == b
        bad += 0 if ok else 1
        print("SELF-TEST source clock: %-52s -> %s (want past=%s) %s"
              % (label, "PAST" if past else "within", want_past, "PASS" if ok else "FAIL"))
    c = source_clock(fresh, stale, now)
    ok = abs(c["age"] - 14) < 1 and abs(c["dup_age"] - 326) < 1 and c["dup_stamp"] == stale
    bad += 0 if ok else 1
    print("SELF-TEST source clock: %-52s -> feed %.0f min / duplicate %.0f min %s"
          % ("both ages kept apart, the feed's is the clock", c["age"], c["dup_age"], "PASS" if ok else "FAIL"))
    # An unreadable feed stamp is a could-not-measure: it is never a green and never a claim about the feed.
    c = source_clock(None, stale, now)
    ok = c["t"] is None and c["age"] is None
    bad += 0 if ok else 1
    print("SELF-TEST source clock: %-52s -> %s %s"
          % ("an unreadable build.json stamp", "unmeasured" if ok else "claimed", "PASS" if ok else "FAIL"))
    # A cadence that could not be read says so, and does not borrow the word for a stopped generator.
    line = source_age_line(14, 1560, "full read", "hourly run", None, "no cron set could be read")
    ok = "UNMEASURED" in line and "PAST the cadence" not in line
    bad += 0 if ok else 1
    print("SELF-TEST source clock: %-52s -> %s %s"
          % ("an unread cadence says UNMEASURED", "ok" if ok else "wrong", "PASS" if ok else "FAIL"))
    if bad:
        return 2
    print("SELFTEST OK: build.json is the generator's clock and the duplicate report's age is a separate fact, "
          "so a stale duplicate report beside a fresh feed is not a stopped generator")
    return 0


def self_test_generator_age():
    """The generator's clock reads the document it writes, not a run's overall conclusion.

    Measured 2027-01-02 03:18: the feed was ten minutes old and every generation run since 18:18:14Z had
    written a document, but each one ended red in its site job and the verdict job cascaded off it. A clock
    reading "the newest successful run" then said the generator had stopped producing. The cases below are
    both directions of that, and the ones after them hold the sentence itself: stale must say which of the
    two things it saw, and a red run beside a fresh document must not be called a stopped generator.
    """
    now = datetime(2027, 1, 2, 3, 30, tzinfo=timezone.utc)
    cad, note = 300, "the workflow's longest cron gap is 240 min (37 */4 * * *) plus a 60 min grace"

    def gen(min_ago, conclusion="success"):
        stamp = now - timedelta(minutes=min_ago)
        row = {"id": 1, "event": "schedule", "conclusion": conclusion, "created": stamp, "finished": stamp}
        return {"runs": [row], "newest": row}

    cases = [
        ("a document 10 min old, newest run red in its site half", gen(8, "failure"), 10, False),
        ("a document 10 min old, newest run green", gen(8), 10, False),
        ("a document 10 min old, run list unreadable", {"error": "403"}, 10, False),
        ("a document 400 min old, a run fired 5 min ago and wrote nothing", gen(5, "failure"), 400, True),
        ("a document 400 min old, no run since it was written", gen(500, "failure"), 400, True),
        ("a document 400 min old, run list unreadable", {"error": "403"}, 400, True),
        ("the document's own stamp could not be read", gen(8), None, None),
    ]
    bad = 0
    for label, g, doc_min_ago, want in cases:
        doc_t = None if doc_min_ago is None else now - timedelta(minutes=doc_min_ago)
        got, fact, reason = generator_age_fault(g, doc_t=doc_t, now=now, cadence=cad, cadence_note=note)
        ok = got == want
        bad += 0 if ok else 1
        print("SELF-TEST generator clock: %-58s -> %s (want %s) %s"
              % (label, got, want, "PASS" if ok else "FAIL"))
    stale_doc = now - timedelta(minutes=400)
    _, _, reason = generator_age_fault(gen(5, "failure"), doc_t=stale_doc, now=now, cadence=cad, cadence_note=note)
    ok = "runs are firing and none of them wrote a document" in reason
    bad += 0 if ok else 1
    print("SELF-TEST generator clock: %-58s -> %s %s"
          % ("stale says runs are firing and none wrote one", "ok" if ok else reason[:70], "PASS" if ok else "FAIL"))
    _, _, reason = generator_age_fault(gen(500, "failure"), doc_t=stale_doc, now=now, cadence=cad, cadence_note=note)
    ok = "no run has started since the document was written" in reason
    bad += 0 if ok else 1
    print("SELF-TEST generator clock: %-58s -> %s %s"
          % ("stale says no run started since it was written", "ok" if ok else reason[:70], "PASS" if ok else "FAIL"))
    _, fact, _ = generator_age_fault(gen(8, "failure"), doc_t=now - timedelta(minutes=10), now=now,
                                     cadence=cad, cadence_note=note)
    ok = "not this clock" in fact
    bad += 0 if ok else 1
    print("SELF-TEST generator clock: %-58s -> %s %s"
          % ("a red run beside a fresh document is not a stop", "ok" if ok else fact[:70], "PASS" if ok else "FAIL"))
    got, fact, _ = generator_age_fault(gen(8), doc_t=now - timedelta(minutes=10), now=now,
                                       cadence=None, cadence_note="no cron set could be read")
    ok = got is None and "UNMEASURED" in fact
    bad += 0 if ok else 1
    print("SELF-TEST generator clock: %-58s -> %s %s"
          % ("an unread cadence says UNMEASURED", "ok" if ok else fact[:70], "PASS" if ok else "FAIL"))
    base = dict(behind=[], missing_rows=[], payload_grew=False, other_grew=False, id_fail=[], strict=False,
                agree=True, no_baseline=False)
    for label, over, want in (("a stopped generator, nothing else wrong", dict(generator_stale=True), 1),
                              ("a fresh generator, nothing else wrong", dict(generator_stale=False), 0)):
        got = freshness_exit(**dict(base, **over))
        ok = got == want
        bad += 0 if ok else 1
        print("SELF-TEST generator clock: %-58s -> exit %s (want %s) %s"
              % (label, got, want, "PASS" if ok else "FAIL"))
    return 2 if bad else 0


def self_test_noop_greens():
    """A green run that published nothing is not a generation, and a queue of them is not a clock.

    Measured 2026-12-23 13:22-13:40: eight downloads-page runs sat behind one concurrency group; the newest
    completed one was green at 13:35:40 having skipped the page and deploy jobs because a newer commit
    superseded it, and the served feed went past its staleAfter while a reader counting runs saw a healthy
    clock. Each case below is one run's job list.
    """
    bad = 0
    cases = [
        ("page and deploy both skipped", [
            {"name": "decide", "conclusion": "success"},
            {"name": "page", "conclusion": "skipped"},
            {"name": "deploy", "conclusion": "skipped"},
            {"name": "verdict", "conclusion": "success"}], "skipped"),
        ("the deploy job published", [
            {"name": "decide", "conclusion": "success"},
            {"name": "page", "conclusion": "success"},
            {"name": "deploy", "conclusion": "success"}], "published"),
        ("the site job published", [
            {"name": "page", "conclusion": "success"},
            {"name": "site (site-datum main, not this run's commit)", "conclusion": "success"}], "published"),
        # The page generated a tree and the deploy that would have published it was skipped: nothing
        # reached the host, so this is a no-op green like any other.
        ("the page ran and its deploy was skipped", [
            {"name": "page", "conclusion": "success"},
            {"name": "deploy", "conclusion": "skipped"}], "skipped"),
        ("no jobs at all", [], "unknown"),
    ]
    for label, jobs, want in cases:
        got = classify_publish(jobs)
        ok = got == want
        bad += 0 if ok else 1
        print("SELF-TEST no-op green: %-46s -> %s (want %s) %s" % (label, got, want, "PASS" if ok else "FAIL"))
    # The verdict: three green runs that published nothing, a stale source, and the answer must be the
    # queue rather than the clock.
    gen = {"runs": [{"id": 1, "event": "push", "created": datetime(2026, 12, 23, 13, 35, tzinfo=timezone.utc),
                     "conclusion": "success", "status": "completed"},
                    {"id": 2, "event": "push", "created": datetime(2026, 12, 23, 13, 40, tzinfo=timezone.utc),
                     "conclusion": "success", "status": "completed"}],
           "newest": {"id": 2, "event": "push", "created": datetime(2026, 12, 23, 13, 40, tzinfo=timezone.utc)}}
    word, lines = staleness_verdict(100, 90, gen,
                                    datetime(2026, 12, 23, 12, 11, tzinfo=timezone.utc),
                                    published={1: "skipped", 2: "skipped"},
                                    now=datetime(2026, 12, 23, 15, 49, tzinfo=timezone.utc))
    if word != "NO-OP GREENS" or not any("published nothing" in l for l in lines):
        print("FAIL selftest: a queue of skipped greens was not named NO-OP GREENS: %r" % (word,))
        bad += 1
    # And a run that did publish must fall through to the older verdicts rather than claiming the queue.
    word2, _ = staleness_verdict(100, 90, gen, datetime(2026, 12, 23, 12, 11, tzinfo=timezone.utc),
                                 published={1: "published", 2: "skipped"},
                                 now=datetime(2026, 12, 23, 15, 49, tzinfo=timezone.utc))
    if word2 == "NO-OP GREENS":
        print("FAIL selftest: a run that published was still called a no-op green")
        bad += 1
    if bad:
        return 2
    print("SELFTEST OK: a green that skipped its publish is a no-op green, not a generation, and a queue of "
          "them is named as the queue")
    return 0


def self_test_feed_lag():
    """A row that serves an older build is the route's fault only when the release existed when the feed
    was built. The 2026-12-23 cross-check reported twelve rows behind while the feed had been frozen since
    02:16:33.165Z and every one of those twelve releases was published after that stamp - one frozen feed
    read as twelve lags, against the wrong party. Each case below is the same row and the same release with
    only the feed's generation moved, so the verdict can only come from the vintage.
    """
    row = ("nur", "linux", "nur-desktop-v0.1.12", "2026-12-19T17:34:24Z",
           "nur-desktop-v1.0.16", "Nur-1.0.16-x86_64.AppImage", "2026-12-23T03:29:17Z")
    cases = [
        ("release published after the feed was generated", "2026-12-23T02:16:33.165Z", "feed-lag"),
        ("release published before the feed was generated", "2026-12-23T04:00:00Z", "behind"),
        ("release published at the same second as the generation", "2026-12-23T03:29:17Z", "behind"),
        ("the feed carries no readable generation", "", "behind"),
        ("the feed's generation is not a stamp at all", "yesterday", "behind"),
    ]
    bad = 0
    for label, gen, want in cases:
        rb, fl = split_feed_lag([row], gen)
        got = "feed-lag" if fl else ("behind" if rb else "neither")
        ok = got == want
        bad += 0 if ok else 1
        print("SELF-TEST feed lag: %-52s -> %s (want %s) %s" % (label, got, want, "PASS" if ok else "FAIL"))
    # A row that is not behind at all must not be invented by the split.
    rb, fl = split_feed_lag([], "2026-12-23T02:16:33.165Z")
    ok = not rb and not fl
    bad += 0 if ok else 1
    print("SELF-TEST feed lag: %-52s -> %s %s" % ("no row behind, no row lagging", "empty", "PASS" if ok else "FAIL"))
    # A feed past its own staleAfter is a fault of the feed, and it has to reach the exit code without a
    # single route behind - otherwise a frozen feed exits 0 and reads as a green.
    cases = [
        ("feed stale, nothing behind", dict(feed_stale=True), 1),
        ("feed fresh, nothing behind", dict(feed_stale=False), 0),
        ("feed stale and a route behind", dict(feed_stale=True, behind=[row]), 1),
    ]
    base = dict(behind=[], missing_rows=[], payload_grew=False, other_grew=False, id_fail=[], strict=False,
                agree=True, no_baseline=False)
    for label, over, want in cases:
        kw = dict(base, **over)
        got = freshness_exit(**kw)
        ok = got == want
        bad += 0 if ok else 1
        print("SELF-TEST feed lag: %-52s -> exit %s (want %s) %s" % (label, got, want, "PASS" if ok else "FAIL"))
    return 2 if bad else 0


def self_test_identity():
    """The identity rule must go red on a name that states a different build or version, and stay green on
    a name that carries the build and no version - the shape every release cut before 2026-12-21 has.

    The rule set that night: the build in the asset name must equal the build in the tag, and a version
    segment, when the name carries one, must equal the tag's version. A missing version segment is not a
    failure; a wrong one is.
    """
    cases = [
        # (tag, file, expected_ok, what the case is)
        ("eon-web-v1.12.34-d94bfc1b-s2acb5bf", "eon-vd94bfc1b-web.zip", True,
         "the eon release of 2026-12-21: build in the name, no version segment - must pass"),
        ("eon-web-v1.12.34-d94bfc1b-s2acb5bf", "eon-vd94bfc1b-v1.12.34-web.zip", True,
         "build and a version that agrees with the tag - must pass"),
        ("eon-web-v1.12.34-d94bfc1b-s2acb5bf", "eon-vd94bfc1b-v1.12.35-web.zip", False,
         "a version that disagrees with the tag - must fail"),
        ("eon-web-v1.12.34-d94bfc1b-s2acb5bf", "eon-vdeadbeef-web.zip", False,
         "a different build in the name - must fail"),
        ("prism-web-vabc123", "prism-web.zip", False,
         "the planted regression: a tag naming a build, a name carrying none - must fail"),
        ("prism-web-vabc123", "prism-vabc123-web.zip", True,
         "the same row with the build in the name - must pass"),
    ]
    bad = 0
    for tag, f, want, what in cases:
        token, why = identity(tag, f)
        got = why is None and token is not None
        cls = classify_name(f, [tag])
        if cls == "payload":
            ok = got == want
        else:
            ok = want is True  # a non-payload name is proved by tag identity, not by name
        if not ok:
            bad += 1
            print("SELF-TEST identity: WRONG for %r + %r - expected %s, got %s (%s)"
                  % (tag, f, "pass" if want else "fail", "pass" if got else "fail", why))
    print("SELF-TEST identity: %d of %d cases as expected (%s)"
          % (len(cases) - bad, len(cases),
             "green on the eon shape, red on a wrong build or version" if not bad else "THE RULE IS WRONG"))
    return 0 if bad == 0 else 2


def self_test():
    """Plant one file name in two places with one byte changed, and require the detector to go red."""
    name = "prism-v6a28d02-web.zip"
    root = tempfile.mkdtemp(prefix="dupname-")
    data = bytes(range(256)) * 4
    items = []
    for sub, tag in (("a", "prism-web-v6a28d02"), ("b", "prism-payload-v151")):
        d = os.path.join(root, sub)
        os.makedirs(d)
        payload = bytearray(data)
        if sub == "b":
            payload[512] ^= 0x01  # one byte
        path = os.path.join(d, name)
        with open(path, "wb") as fh:
            fh.write(bytes(payload))
        raw = open(path, "rb").read()
        items.append({"name": name, "tag": tag, "published": "self-test",
                      "size": len(raw), "digest": "sha256:" + hashlib.sha256(raw).hexdigest(),
                      "repo": "self-test"})
    found = collisions(items)
    print(f"SELF-TEST: planted {name} in two directories, one byte changed in the second")
    if found:
        report_collisions(found, {})
        print("SELF-TEST: red as expected, so the duplicate-name row can fail on its own")
        return 0
    print("SELF-TEST: FAILED - the detector did not flag a duplicated name with different bytes")


def self_test_staleness_verdict():
    """Planted cases for every kind of staleness, because the whole point is telling them apart.

    Each case plants a run list, the source stamp and the workflow's cron set that a real morning could
    produce, and asserts the word. Two cases exist to keep the check honest in the direction that costs
    someone an hour: a cancelled run is never read as a failure (the supersede rule cancels pushes on
    purpose), and a schedule run is never called a full read when the workflow carries a cron that is
    not one - the 2026-12-20 hourly sweep carried the full read forward by design, and a check that
    blamed it would have sent a reader to fix a run that did exactly what it says.
    """
    now = datetime(2026, 12, 21, 6, 0, tzinfo=timezone.utc)
    stamp = datetime(2026, 12, 20, 4, 20, tzinfo=timezone.utc)

    def run(i, event, hours_ago, conclusion="success"):
        return {"id": i, "event": event, "created": now - timedelta(hours=hours_ago),
                "conclusion": conclusion, "status": "completed"}

    old = run(1, "push", 26)
    daily_only = {"crons": ["37 3 * * *"], "full_read_crons": ["37 3 * * *"]}
    daily_and_sweep = {"crons": ["37 3 * * *", "23 * * * *"], "full_read_crons": ["37 3 * * *"]}
    no_full = {"crons": ["23 * * * *"], "full_read_crons": []}
    cases = [
        ("no run since the source and nothing failed",
         {"runs": [old], "newest": old}, 1600, daily_only, "SCHEDULER GAP"),
        ("no run since the source and the workflow has no full-read cron",
         {"runs": [old], "newest": old}, 1600, no_full, "SCHEDULER GAP"),
        ("the only cron is the full read and its run did not publish",
         {"runs": [run(2, "schedule", 2), old], "newest": run(2, "schedule", 2)}, 1600, daily_only,
         "GENERATOR RAN, SOURCE DID NOT MOVE"),
        ("a schedule run after the source while a sweep cron also exists",
         {"runs": [run(5, "schedule", 2), old], "newest": run(5, "schedule", 2)}, 1600, daily_and_sweep,
         "RUN SINCE THE SOURCE, FULL READ NOT PROVEN"),
        ("a dispatch after the source",
         {"runs": [run(6, "workflow_dispatch", 2), old], "newest": run(6, "workflow_dispatch", 2)}, 1600,
         daily_only, "RUN SINCE THE SOURCE, FULL READ NOT PROVEN"),
        ("a run after the source failed",
         {"runs": [run(3, "push", 3, "failure"), old], "newest": run(3, "push", 3, "failure")}, 1600,
         daily_only, "STALE SOURCE, NO VERDICT"),
        ("the only failing run after the source is the run asking the question",
         {"runs": [run(7, "push", 3, "failure"), old], "newest": run(7, "push", 3, "failure")}, 1600,
         daily_only, "SCHEDULER GAP"),
        ("only a cancelled run after the source",
         {"runs": [run(4, "push", 3, "cancelled"), old], "newest": run(4, "push", 3, "cancelled")}, 1600,
         daily_only, "SCHEDULER GAP"),
        ("the run list could not be read", {"error": "HTTP 403"}, 1600, daily_only, "UNMEASURED"),
        ("a source inside its cadence", {"runs": [old], "newest": old}, 60, daily_only, "FRESH"),
    ]
    bad = 0
    for name, gen, age, crons, want in cases:
        # The case that plants the current run sets GITHUB_RUN_ID to the run it puts in the list, so the exclusion
        # is exercised rather than assumed; every other case runs with it unset, as a local run would.
        planted = str(gen.get("newest", {}).get("id")) if "the run asking the question" in name else ""
        saved = os.environ.get("GITHUB_RUN_ID")
        if planted:
            os.environ["GITHUB_RUN_ID"] = planted
        elif saved is not None:
            os.environ.pop("GITHUB_RUN_ID", None)
        got, lines = staleness_verdict(age, 1560, gen, stamp, crons, now=now)
        if planted:
            if saved is None:
                os.environ.pop("GITHUB_RUN_ID", None)
            else:
                os.environ["GITHUB_RUN_ID"] = saved
        ok = got == want
        if not ok:
            bad += 1
        print(f"SELF-TEST staleness: {name} -> {got} "
              f"{'as expected' if ok else 'WRONG, expected ' + want}")
        if not ok:
            for l in lines:
                print(f"  {l}")
    print(f"SELF-TEST staleness: {len(cases) - bad} of {len(cases)} cases as expected")
    return 0 if bad == 0 else 1


def self_test_release_shape():
    """The three shapes that made correct rows print as nameless on 2026-12-22.

    1. a family-prefixed web zip      forge-web-v13f17ca.zip     -> a route asset, family forge, web
    2. a release in another repo      majlis v1.1.1 in aethongroup/majlis-desktop -> read, not skipped
    3. a tag that exists nowhere      forge-web-vdeadbeef         -> still a gap, never a pass

    The third is the point: without it the first two could be satisfied by accepting anything.
    """
    bad = 0
    prods = ["forge", "majlis", "redline", "eon", "lucid", "prism"]
    # 1. the family-prefixed web zip
    rel = [{"tag_name": "forge-web-v13f17ca", "published_at": "2026-12-21T18:49:48Z",
            "assets": [{"name": "forge-web-v13f17ca.zip"}, {"name": "forge-web-v13f17ca.tar.gz"}]}]
    newest = compute_newest(prods, rel)
    got = newest.get(("forge", "web"))
    ok = got is not None and got[1] == "forge-web-v13f17ca"
    print("SELF-TEST release shape: %-42s -> %s %s"
          % ("a family-prefixed web zip is a route asset", got, "PASS" if ok else "FAIL"))
    bad += 0 if ok else 1
    # 2. a release in a repository the fixed list does not name
    feed = {"products": {"majlis": {"platforms": {"linux": {
        "url": "https://github.com/aethongroup/majlis-desktop/releases/download/v1.1.1/Majlis-1.1.1.AppImage"}}}}}
    repos = release_repos_from_feed(feed)
    ok = "aethongroup/majlis-desktop" in repos
    print("SELF-TEST release shape: %-42s -> %s %s"
          % ("a row naming another repo is read there", repos, "PASS" if ok else "FAIL"))
    bad += 0 if ok else 1
    # the tie: a bare v-tag claimed by two families is separated by the file, and not by guesswork
    got_m = family(prods, "v1.1.1", "Majlis-1.1.1.dmg", "mac")
    got_r = family(prods, "v1.1.1", "REDLINE-0.8.57-mac-arm64.dmg", "mac")
    got_n = family(prods, "v1.1.1", "something-else.dmg", "mac")
    ok = got_m == "majlis" and got_r == "redline" and got_n is None
    print("SELF-TEST release shape: %-42s -> majlis=%s redline=%s unknown=%s %s"
          % ("a bare v-tag tie is broken by the file name", got_m, got_r, got_n, "PASS" if ok else "FAIL"))
    bad += 0 if ok else 1
    # 2b. one universal dmg serves both mac rows, because the feed says so
    rel_u = [{"tag_name": "v1.1.1", "published_at": "2026-12-21T17:27:56Z",
              "assets": [{"name": "Majlis-1.1.1.dmg"}]}]
    fp = {"majlis-1.1.1.dmg": {"mac", "mac-intel"}}
    new_u = compute_newest(["majlis", "redline"], rel_u, fp)
    ok = new_u.get(("majlis", "mac")) is not None and new_u.get(("majlis", "mac-intel")) is not None
    print("SELF-TEST release shape: %-42s -> mac=%s mac-intel=%s %s"
          % ("one universal dmg serves both mac rows", new_u.get(("majlis", "mac")),
             new_u.get(("majlis", "mac-intel")), "PASS" if ok else "FAIL"))
    bad += 0 if ok else 1
    # 3. a tag that exists nowhere must stay a gap
    empty = compute_newest(prods, [])
    ok = empty.get(("forge", "web")) is None
    print("SELF-TEST release shape: %-42s -> %s %s"
          % ("a tag with no release is still a gap", empty.get(("forge", "web")), "PASS" if ok else "FAIL"))
    bad += 0 if ok else 1
    # and a payload's own tag-named zip is still not a route asset
    payload = [{"tag_name": "prism-payload-v998", "published_at": "2026-12-10T10:00:00Z",
                "assets": [{"name": "prism-payload-v998-web.zip"}]}]
    ok = compute_newest(prods, payload).get(("prism", "web")) is None
    print("SELF-TEST release shape: %-42s -> %s %s"
          % ("a payload's tag-named zip is still skipped", "skipped" if ok else "COUNTED", "PASS" if ok else "FAIL"))
    bad += 0 if ok else 1
    return 0 if bad == 0 else 1


def _utc(stamp):
    """An ISO-8601 stamp as an aware datetime, or None.

    The feed's own generation carries milliseconds and a published time carries whole seconds, so the two
    only compare once both are read the same way. Reading one shape and not the other is how a stamp that
    is present reads as a stamp that is missing.
    """
    for fmt in ("%Y-%m-%dT%H:%M:%SZ", "%Y-%m-%dT%H:%M:%S.%fZ"):
        try:
            return datetime.strptime(stamp or "", fmt).replace(tzinfo=timezone.utc)
        except Exception:
            continue
    return None


def split_feed_lag(behind, feed_generated):
    """Partition rows that serve an older build into the route's fault and the feed's.

    A FEED CANNOT NAME A RELEASE THAT DID NOT EXIST WHEN IT WAS BUILT. Every route answer is read out of
    the feed, so a release published after the feed's own generation is invisible to every route however
    many times the route is asked. Counting that as a route behind puts the fault on the routes, and on
    2026-12-23 it put twelve rows on them: the feed had been frozen since 02:16:33.165Z because the
    generation refused to publish a body that dropped a field, and each of those twelve releases was
    published after that stamp. One frozen feed read as twelve lags, which is the wrong party and twelve
    times the work.

    Rows are only moved when both stamps can be read. A feed with no readable generation keeps the old
    verdict, because a vintage nobody can read is not evidence of a lag.
    """
    gen = _utc(feed_generated)
    route_behind, feed_lag = [], []
    for row in behind or []:
        npub = _utc(row[6] if len(row) > 6 else "")
        if gen and npub and npub > gen:
            feed_lag.append(row)
        else:
            route_behind.append(row)
    return route_behind, feed_lag


def growth_kind(count_moved, entered):
    """Which kind of growth a duplicate class shows, in one place so a fixture can hold it.

    "unchanged" the count did not move.
    "named" a name that was not in the class before entered it. That is the fault: a new file name in a
    duplicate class is how a route starts pointing at a file that is not the build.
    "churn" the count moved and every name was already there - a name gained a differing copy. Reported,
    never a failure.
    "unnamed" the count moved and there is no previous table to say which name did it. Unproven, so it
    keeps the run red rather than being assumed to be churn.

    Measured 2026-12-25: installer/other read 79 against a reviewed 78 for hours on churn alone, and a
    watch that reads non-zero every hour for a reason nobody will act on is a watch people stop reading.
    The reviewed baseline stays where it is; what changes is which growth decides the exit.
    """
    if not count_moved:
        return "unchanged"
    if entered is None:
        return "unnamed"
    return "named" if entered else "churn"


def freshness_exit(behind, missing_rows, payload_grew, other_grew, id_fail, strict, agree, no_baseline,
                   feed_stale=False, generator_stale=False):
    """The exit code, in one place so a fixture can hold it.

    1 a fault, 3 a run that measured but could not answer the growth question, 0 only when both happened.
    A real fault outranks an unanswered question. A feed past its own staleAfter is a fault: it is the one
    document every route answer is read out of, and a stale one makes every row below it unmeasurable
    rather than wrong.
    """
    if (behind or missing_rows or payload_grew or other_grew or id_fail or feed_stale or generator_stale
            or (strict and agree is False)):
        return 1
    if no_baseline:
        return 3
    return 0


def self_test_quota():
    """A quota answer on the feed read must be COULD-NOT-MEASURE exit 3, and must say quota.

    The 2026-12-22 outage answered 429 on every path that runs code while the static objects kept serving.
    Nothing here had met that shape, so nothing proved the check would not call it an unreachable host - or,
    worse, a route that had gone stale. This runs main() against a stub that answers the feed with a 429.
    """
    import http.server
    import socketserver
    import threading

    class Q(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            body = b"<html><body>error 1027: you have exceeded your daily request quota</body></html>"
            self.send_response(429)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *a):
            pass

    global FEED, SELF_TEST
    srv = socketserver.TCPServer(("127.0.0.1", 0), Q)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    saved_feed, saved_flag = FEED, SELF_TEST
    FEED = f"http://127.0.0.1:{srv.server_address[1]}/versions.json"
    SELF_TEST = False
    err = io.StringIO()
    try:
        with contextlib.redirect_stderr(err), contextlib.redirect_stdout(io.StringIO()):
            code = main()
    except SystemExit as e:
        code = e.code
    finally:
        FEED, SELF_TEST = saved_feed, saved_flag
        srv.shutdown()
    text = err.getvalue()
    bad = []
    if code != 3:
        bad.append(f"a 429 on the feed read exits {code}, not 3")
    if "COULD-NOT-MEASURE" not in text or "quota" not in text.lower():
        bad.append(f"a 429 on the feed read was not named as a quota answer ({text.strip()[:160]!r})")

    # A RUN WITH NO REVIEWED BASELINE COMPARED NOTHING, AND THAT IS NOT A GREEN. The default path used to
    # point at a workspace file nothing wrote, so every run measured the duplicate classes and compared them
    # against nothing while the committed baseline sat unread. Both halves are held here: the committed file
    # is accepted as a reviewed number, and the exit code for "measured, compared nothing" is 3.
    committed = os.path.join(os.path.dirname(os.path.abspath(__file__)), "dup-baseline.json")
    if not os.path.exists(committed):
        bad.append("the committed reviewed baseline is missing, so the growth question has nothing to compare")
    elif not reviewed_baseline(committed):
        bad.append("the committed reviewed baseline is refused by reviewed_baseline() (basis, reviewer or reason)")
    if reviewed_baseline("/nonexistent/dup-baseline.json") != {}:
        bad.append("a missing baseline file was not read as no baseline")
    if freshness_exit(False, False, False, False, False, True, True, True) != 3:
        bad.append(f"a run with no reviewed baseline exits "
                   f"{freshness_exit(False, False, False, False, False, True, True, True)}, not 3")
    if freshness_exit(False, False, False, False, False, True, True, False) != 0:
        bad.append("a run that measured everything and compared against a reviewed number does not exit 0")
    if freshness_exit(False, False, True, False, False, True, True, True) != 1:
        bad.append("a real growth among an unanswered baseline does not exit 1")
    for line in bad:
        print(f"SELFTEST FAIL: {line}")
    if bad:
        return 1
    print("SELFTEST OK: a 429 on the feed read is COULD-NOT-MEASURE exit 3 and names the quota rather than "
          "calling the feed unreachable, the committed reviewed baseline is accepted, and a run with no "
          "baseline exits 3 instead of green")
    return 0


def self_test_exclusion():
    """A payload-tagged release that carries a route asset must be caught, not skipped.

    The exclusion exists so a payload release's own tars do not read as routes. The other direction is the
    one that matters: if a payload release ever publishes a file a route can serve, the newest-release
    comparison has to see it, or the check got weaker the day the exclusion went in.
    """
    rels = [{"tag_name": "prism-payload-v999", "published_at": "2026-12-10T09:00:00Z",
             "assets": [{"name": "prism-payload-v999-web.zip"}, {"name": "prism-v9999999-web.zip"}]},
            {"tag_name": "prism-payload-v998", "published_at": "2026-12-10T10:00:00Z",
             "assets": [{"name": "prism-payload-v998-web.zip"}, {"name": "prism-payload-v998-desktop.tar.gz"}]}]
    newest = compute_newest(["prism"], rels)
    caught = newest.get(("prism", "web"))
    ok = caught is not None and caught[1] == "prism-payload-v999"
    print("SELF-TEST: a payload-tagged release that carries prism-v9999999-web.zip is %s"
          % ("caught as the newest web release, as it must be" if ok
             else "SKIPPED - the exclusion is too wide and would hide a real route: %r" % (caught,)))
    later = compute_newest(["prism"], rels[1:])
    print("SELF-TEST: a payload release carrying only its own tag-named tars is %s"
          % ("ignored, as it must be" if later.get(("prism", "web")) is None else "counted - wrong"))
    return 0 if ok else 1
    return 1


if __name__ == "__main__":
    if PRINT_FULL_LIMIT:
        print(RF_MAX_AGE_FULL_MIN)
        sys.exit(0)
    _recorded = []
    _real_stdout = sys.stdout

    class _Record:
        """Keeps what was printed so the exit code and the words can be compared at the end."""

        def write(self, text):
            _recorded.append(text)
            return _real_stdout.write(text)

        def flush(self):
            return _real_stdout.flush()

    sys.stdout = _Record()
    try:
        _rc = main()
    finally:
        sys.stdout = _real_stdout
    _leaked = verdicts_leaked("".join(_recorded).splitlines(), _rc)
    if _leaked:
        print("THE EXIT CODE AND THE OUTPUT DISAGREE: this run exited 3, which means it could not measure, and "
              "it also printed %d line(s) that read as findings. Those lines are the defect, not the state of "
              "the fleet:" % len(_leaked), file=sys.stderr)
        for _ln in _leaked[:10]:
            print("  " + _ln, file=sys.stderr)
    sys.exit(_rc)
