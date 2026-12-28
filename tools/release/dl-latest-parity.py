#!/usr/bin/env python3
"""Follow /latest for every product and platform in the feed and compare it with /version.

A download route is two answers that have to be one: /version/<product>/<os> says which build is
newest, and /latest/<product>/<os> is the link a browser or an app's updater follows. The router's
static layer answers /latest before the Worker runs, so the static rules and the Worker can disagree
while every sampled check stays green. On 2026-12-10 the sampled checks looked at ORION's six routes
and nothing else, and other products' /latest rows were answering builds older than /version.

This asks every row, in one table, and fails when a row's /latest disagrees with /version. The rows
come from the feed, because a route that is not in the feed has no row to check; the comparison is
against /version, which is the resolver's own live answer. The feed's own tag and file are printed
beside it: a feed that lags /version is a separate fact (the feed rebuilds on its own schedule) and
is reported as a note, never as a router regression.

Exit 0 when every row agrees, 1 when a row disagrees in a way that is the router's to fix, 2 when the
only rows that disagree are rows where /latest hands a NEWER build than /version - the generation is
behind the release list, which is the site lane's and is never a reason to roll the router back - 4 when
the only rows that disagree are rows whose tags carry no version to order, which is the served document's
(the site lane's) and is never a rule for the router to rewrite - and 3 when a row could not be measured.
A transport failure is not a product defect and must not read as one.
"""

# The rule for every reader in this directory: a check may read the feed once per run, and may not read
# it in parallel. A parallel reader against a host that throttles is a proof that can take the product
# down while it proves the product is up - measured 2026-12-12, when a burst got the host answering 429
# and every download link in the product was dead for as long as it lasted.
import argparse
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

UA = {'User-Agent': 'curl/8.5.0', 'Accept': 'application/json'}


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def fetch_json(url, timeout=30):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode())


def fetch_location(url, timeout=30):
    """The status and Location of a URL, without following it."""
    opener = urllib.request.build_opener(NoRedirect)
    req = urllib.request.Request(url, headers=UA)
    try:
        with opener.open(req, timeout=timeout) as r:
            return r.status, r.headers.get('Location'), None
    except urllib.error.HTTPError as e:
        return e.code, e.headers.get('Location'), None
    except Exception as e:
        return None, None, str(e)[:120]


def split_location(loc):
    """(tag, file, shape) out of a Location, or (None, None, why)."""
    if not loc:
        return None, None, 'no location'
    marker = '/releases/download/'
    if marker in loc:
        parts = loc.split(marker, 1)[1].split('/')
        if len(parts) >= 2:
            return urllib.parse.unquote(parts[0]), '/'.join(urllib.parse.unquote(p) for p in parts[1:]), 'github.com'
        return None, None, 'a release path with no file: ' + loc
    if '/gh/' in loc:
        parts = loc.split('/gh/', 1)[1].split('/')
        # /gh/<owner>/<repo>/<tag>/<file>
        if len(parts) >= 4:
            return urllib.parse.unquote(parts[2]), '/'.join(urllib.parse.unquote(p) for p in parts[3:]), 'our /gh path'
        return None, None, 'a /gh path with no tag and file: ' + loc
    return None, None, 'not a release asset: ' + loc


def judge(latest, reference):
    """One row's verdict: does /latest hand back the build /version names? Pure, so the self-test can
    hold it to both answers."""
    bad = []
    if latest['status'] != 302:
        bad.append('/latest answered %s, not a 302' % (latest['status'],))
    elif latest['tag'] is None:
        bad.append('/latest Location could not be read as a release asset (%s)' % (latest['why'],))
    elif latest['tag'] != reference['tag'] or latest['file'] != reference['file']:
        bad.append('/latest answers %s/%s' % (latest['tag'], latest['file']))
    return (not bad), '; '.join(bad)


def version_key(tag):
    """The dotted version in a tag, or None when it carries none. A content hash carries none."""
    m = re.search(r'(\d+(?:\.\d+)+)', str(tag or ''))
    return tuple(int(x) for x in m.group(1).split('.')) if m else None


def newer_build(a, b):
    """True when tag a names a strictly newer version than tag b.

    This is the whole of the split. A row where /latest hands a NEWER build than /version is the
    generation being behind the release list - a fact about the document, which the site lane owns.
    A row where /latest hands an older build, a different shape, or nothing is the router disagreeing
    with itself, which is what this sweep exists to catch. Only the second may fail a deploy.

    A tag with no dotted version in it answers False: an unreadable comparison must never be used to
    excuse a row, so the default is the strict reading.
    """
    ka, kb = version_key(a), version_key(b)
    if ka is None or kb is None:
        return False
    n = max(len(ka), len(kb))
    ka, kb = ka + (0,) * (n - len(ka)), kb + (0,) * (n - len(kb))
    return ka > kb


SAME, ROUTER, FRESHNESS, UNORDERED = 'same', 'router', 'freshness', 'unordered'


def classify(latest, reference):
    """Which lane a row belongs to. Pure, so the self-test can hold it to every answer.

    SAME      the two name the same build.
    ROUTER    /latest is older, a different shape, or no answer at all: the router disagreeing with
              itself, which is what this sweep exists to catch, and the only lane a rule is rewritten for.
    FRESHNESS /latest is a NEWER dotted version than /version: the served document is behind the release
              list, which is the site lane's, and its rule is never retargeted down to the stale build.
    UNORDERED NEITHER tag carries a version, so which side is behind cannot be settled from them. A row
              still disagrees and still fails the run, but the served document owns it: the rule already
              names what /version names, so there is nothing here for the router to rewrite.
    """
    if latest.get('tag') == reference.get('tag') and latest.get('file') == reference.get('file'):
        return SAME
    if latest.get('status') != 302 or not latest.get('tag') or not reference.get('tag'):
        return ROUTER
    # ONE SIDE NAMING A VERSION AND THE OTHER NOT IS STILL THE ROUTER'S. Measured 2026-12-12: the
    # table named ferry-va456465 while /version named ferry-v0.1.1, and the correction that followed is
    # the one this sweep exists for. A dotted tag is the release's own declared version, so a rule
    # naming a content hash beside it is a stale rule, not an unorderable pair - and excusing it would
    # switch the correction off for every product whose older builds carry a hash.
    if version_key(latest['tag']) is None and version_key(reference['tag']) is None:
        return UNORDERED
    return FRESHNESS if newer_build(latest['tag'], reference['tag']) else ROUTER


def verdict_code(failures, unreadable, unordered, freshness):
    """The exit code, decided once so the self-test can hold a green to the bucket that must not be one."""
    if failures:
        return 1
    if unreadable:
        return 3
    if unordered:
        return 4
    if freshness:
        return 2
    return 0


def retarget_rule(line, tag, file):
    """Rewrite one /latest rule so it names the build /version names, keeping its shape.

    Pure, and blind to where the rule came from: the target's own shape decides how the tag and file
    are replaced. A github.com release URL stays a github.com release URL and our own /gh path stays
    our own /gh path, because the shape is the part a person's address bar sees and the part this
    file has no business changing. Returns (new_line, changed).

    Raises ValueError when the line is not a rule this understands: a rule it cannot read is a rule
    it must not rewrite.
    """
    parts = line.split(' ')
    if len(parts) != 3 or not parts[0].startswith('/latest/') or parts[2] != '302':
        raise ValueError('not a /latest rule: ' + line)
    route, target, code = parts
    for marker, skip in (('/releases/download/', 0), ('/gh/', 2)):
        if marker in target:
            head, rest = target.split(marker, 1)
            segs = rest.split('/')
            if len(segs) < 2 + skip:
                raise ValueError('a rule whose target has no tag and file: ' + line)
            old = (urllib.parse.unquote(segs[skip]), '/'.join(urllib.parse.unquote(x) for x in segs[skip + 1:]))
            new_segs = segs[:skip] + [urllib.parse.quote(tag, safe='')] + [urllib.parse.quote(f, safe='') for f in file.split('/')]
            return ('%s %s%s%s %s' % (route, head, marker, '/'.join(new_segs), code), old != (tag, file))
    raise ValueError('a /latest rule whose target is not a release asset: ' + line)


def one_sweep(rows, worker, pages, attempts, wait, out, write_rules=None, corrected=None, by_key=None):
    """Ask every row once. Returns (compared, failures, unreadable, notes).

    With write_rules, a row whose /latest disagrees with /version is not a failure yet: the rule that
    answered it is rewritten in that file to name the build /version names, and the route is recorded
    in corrected so the caller can deploy the corrected table and prove the route again. The feed
    stays the first cut of the table; this is the second, and it is the router's own answer.
    """
    unreadable, failures, notes, freshness, unordered = [], [], [], [], []
    compared = 0
    print('%-20s %-44s %-44s %-9s %s' % ('route', '/version says', '/latest answers', 'shape', 'verdict'), file=out)
    print('-' * 140, file=out)
    for row in rows:
        route = '%s/%s' % (row['product'], row['os'])
        latest = None
        for _ in range(max(1, attempts)):
            st, loc, err = fetch_location('%s/latest/%s' % (worker, route))
            if err is None:
                tag, fil, shape = split_location(loc)
                latest = {'status': st, 'tag': tag, 'file': fil, 'shape': shape, 'why': shape if tag is None else None}
                break
            latest = {'status': None, 'tag': None, 'file': None, 'shape': 'unread', 'why': err}
            time.sleep(wait)

        reference, source = None, None
        try:
            w = fetch_json('%s/version/%s/%s' % (worker, row['product'], row['os']))
            if w.get('tag') and w.get('file'):
                reference, source = {'tag': w.get('tag'), 'file': w.get('file')}, 'the Worker /version'
        except Exception as e:
            unreadable.append('%s: the Worker /version could not be read (%s)' % (route, str(e)[:90]))
        if reference is None:
            try:
                p = fetch_json('%s/version/%s.json' % (pages, row['product']))
                pv = ((p.get('platforms') or {}).get(row['os'])) or {}
                if pv.get('tag') and pv.get('file'):
                    reference, source = {'tag': pv['tag'], 'file': pv['file']}, 'the Pages sidecar (the Worker /version was unreadable)'
            except Exception as e:
                unreadable.append('%s: the Pages sidecar could not be read either (%s)' % (route, str(e)[:90]))

        if latest['status'] is None:
            unreadable.append('%s: /latest could not be read (%s)' % (route, latest['why']))
            print('%-20s %-44s %-44s %-9s %s' % (route, '-', '(could not read)', '', 'NOT MEASURED'), file=out)
            continue
        if reference is None:
            print('%-20s %-44s %-44s %-9s %s' % (route, '(no /version answer)', '%s/%s' % (latest['tag'] or latest['why'], latest['file'] or ''), latest['shape'] or '', 'NOT MEASURED'), file=out)
            continue

        ok, note = judge(latest, reference)
        # A RETIRED ROW IS NOT A PARITY ROW, AND ITS RULE IS NEVER RETARGETED. main's decision, 2026-12-23
        # 07:30: the download layer follows a retirement, so /latest/<retired>/<os> hands the successor's
        # build, while /version/<retired>/<os> answers the installed client with the family's own last build.
        # Those two differ by design, and on 2026-12-23 06:57 this sweep called all six alhayat rows DIFFER
        # and queued their /latest rules for retargeting - which would have pointed the doors back at the
        # retired app and undone the retirement. So the retired row is judged by its own rule: /latest must
        # hand the successor's build (the row retired_of names) and /version must name the family's own last
        # build. Anything else is still a failure; nothing here is exempt from being measured.
        if row.get('retired'):
            successor = (by_key or {}).get('%s/%s' % (row.get('retired_of'), row['os'])) or {}
            want_latest = successor.get('tag')
            want_version = row.get('tag')
            ok = bool(want_latest) and latest.get('tag') == want_latest and reference.get('tag') == want_version
            if ok:
                note = 'retired: /latest hands %s and /version names %s, which is the split by design' % (want_latest, want_version)
            else:
                note = ('retired row: /latest answered %s where the successor %s is expected, /version answered %s where %s is expected'
                        % (latest.get('tag'), want_latest, reference.get('tag'), want_version))
            # The door is deliberate: a retired row's rule is never rewritten by this sweep.
            if not ok:
                failures.append('%s: %s' % (route, note))
            compared += 1
            print('%-20s %-44s %-44s %-9s %s' % (
                route, '%s/%s' % (reference['tag'], reference['file']),
                '%s/%s' % (latest['tag'] or latest['why'], latest['file'] or ''), latest['shape'] or '',
                'SAME (retired)' if ok else 'DIFFER (retired)'), file=out)
            continue
        compared += 1
        print('%-20s %-44s %-44s %-9s %s' % (
            route,
            '%s/%s' % (reference['tag'], reference['file']),
            '%s/%s' % (latest['tag'] or latest['why'], latest['file'] or ''),
            latest['shape'] or '',
            'SAME' if ok else 'DIFFER'), file=out)
        if not ok:
            fixed = False
            lane = classify(latest, reference)
            # A ROW WHOSE TAGS CARRY NO VERSION IS NOT THE ROUTER'S, AND IT IS NEVER RETARGETED. Measured
            # 2026-12-28 13:10 EET: ident/web answered ident-web-v8b4d220509cc-sf881c667c9f7 (a published
            # release, 10:51:58Z) while /version and the feed both named
            # ident-web-v4eeabd5e8d5f-s4ee37d37edc5. A content hash carries no order, so the freshness
            # split below could not place it and the row fell to the router bucket - where retargeting
            # could only fail ("the table already names X ... so the rule is not what answered it") or,
            # on a table that named the other build, pull the rule down to the document's. It still
            # fails the run, and it names the document as the owner, which the router is not.
            if lane == UNORDERED:
                unordered.append('%s: /latest answers %s/%s while /version serves %s/%s, and neither tag carries a version to order, so which side is behind cannot be settled from the tags - the served document (the site lane) owns this row and its rule is not rewritten'
                                 % (route, latest.get('tag'), latest.get('file'), reference.get('tag'), reference.get('file')))
                print('SITE-OWNED %s: /latest answers %s, /version serves %s - neither tag carries a version to order, so this row is the served document\'s (the site lane), not the router\'s, and its rule is not rewritten'
                      % (route, latest.get('tag'), reference.get('tag')))
                continue
            # THE GENERATION BEING BEHIND IS NOT THE ROUTER DISAGREEING WITH ITSELF. Measured
            # 2026-12-24: this sweep failed nine rows where /latest named lucid 1.10.158 and orion
            # 0.6.9 while /version served the document generated 16:15:43Z, which said .157 and .6.8 -
            # and the post-deploy readback rolled aethon-dl back for it, twice, on a Worker that was
            # serving the document faithfully. Rolling the Worker back makes that worse: it removes the
            # route that tells the truth about the staleness. So a row where /latest is AHEAD is
            # reported as freshness and never as a failure, and its rule is never retargeted down to
            # the stale document's build.
            if not (write_rules and route in corrected) and lane == FRESHNESS:
                freshness.append('%s: /latest answers %s/%s, which is newer than the build /version serves (%s/%s) - the document is behind the release list, not the router'
                                 % (route, latest.get('tag'), latest.get('file'), reference.get('tag'), reference.get('file')))
                print('FRESHNESS %s: /latest answers %s, /version serves %s - the document is behind, the router is not, and this rule is not retargeted down to it'
                      % (route, latest.get('tag'), reference.get('tag')), file=out)
                continue
            if write_rules and route in corrected:
                # Corrected on an earlier sweep and not deployed yet: the table on disk already names
                # the build /version names, so asking it again cannot agree until the caller deploys.
                # Counting it as a failure here would fail every run that had anything to correct.
                print('CORRECTED %s: already retargeted on an earlier sweep, waiting for the deploy' % route, file=out)
                fixed = True
            elif write_rules:
                try:
                    text = open(write_rules).read()
                    lines = text.split('\n')
                    prefix = '/latest/%s/%s ' % (row['product'], row['os'])
                    hit = next((i for i, l in enumerate(lines) if l.startswith(prefix)), None)
                    if hit is None:
                        failures.append('%s: /version (%s) names %s/%s, %s, and the table has no rule for this route to correct' % (
                            route, source, reference['tag'], reference['file'], note))
                    else:
                        new_line, changed = retarget_rule(lines[hit], reference['tag'], reference['file'])
                        if not changed:
                            failures.append('%s: the table already names %s/%s and /latest answered something else, so the rule is not what answered it' % (
                                route, reference['tag'], reference['file']))
                        else:
                            before = lines[hit]
                            lines[hit] = new_line
                            open(write_rules, 'w').write('\n'.join(lines))
                            corrected.append(route)
                            fixed = True
                            print('CORRECTED %s: %s  ->  %s' % (route, before, new_line), file=out)
                except ValueError as e:
                    failures.append('%s: the rule could not be retargeted (%s)' % (route, e))
            if not fixed:
                failures.append('%s: /version (%s) names %s/%s, %s' % (route, source, reference['tag'], reference['file'], note))
        if row['tag'] != reference['tag'] or row['file'] != reference['file']:
            notes.append('%s: the feed says %s/%s while /version names %s/%s - the feed rebuilds on its own schedule, so this is a feed lag, not a router regression' % (
                route, row['tag'], row['file'], reference['tag'], reference['file']))
    return compared, failures, unreadable, notes, freshness, unordered


def measure(feed_url, worker, pages, attempts, wait, sweeps=3, sweep_wait=20, out=sys.stdout, write_rules=None, corrected_out=None, only=None):
    feed = fetch_json(feed_url)
    products = feed.get('products') or {}
    rows = []
    for product in sorted(products):
        for os_name in sorted(((products[product] or {}).get('platforms') or {})):
            v = (products[product]['platforms'][os_name]) or {}
            rows.append({'product': product, 'os': os_name, 'tag': v.get('tag'), 'file': v.get('file'),
                         'retired': bool(v.get('retired')), 'retired_of': v.get('retired_of')})
    # The successor lookup must see the whole feed even when --only narrows what is measured: a retired
    # row's expectation is the successor's tag, and the successor is a different product.
    by_key_all = {'%s/%s' % (r['product'], r['os']): r for r in rows}
    if only:
        wanted = set(x.strip() for x in only.split(',') if x.strip())
        rows = [r for r in rows if ('%s/%s' % (r['product'], r['os'])) in wanted]
        if not rows:
            print('NOT MEASURED: --only named no route the feed carries (%s)' % only, file=out)
            return 3
    if not rows:
        print('NOT MEASURED: the feed at %s carries no product/platform rows, so no route could be compared' % feed_url, file=out)
        return 3

    compared, failures, unreadable, notes = 0, [], [], []
    corrected = []
    for sweep in range(max(1, sweeps)):
        if sweep:
            print('', file=out)
            print('sweep %d: %d row(s) disagreed on the sweep before. A static rule is uploaded with the'
                  ' deploy and the edge can answer the previous rule for seconds after it, so this sweeps'
                  ' again in %ds before it calls a row stale.' % (sweep + 1, len(failures), sweep_wait), file=out)
            time.sleep(sweep_wait)
        print('', file=out)
        print('== sweep %d of %d' % (sweep + 1, max(1, sweeps)), file=out)
        compared, failures, unreadable, notes, freshness, unordered = one_sweep(rows, worker, pages, attempts, wait, out, write_rules, corrected, by_key_all)
        if not failures:
            break

    print('', file=out)
    for n in notes:
        print('NOTE: ' + n, file=out)
    for u in unreadable:
        print('NOT MEASURED: ' + u, file=out)
    for f in failures:
        print('FAIL: ' + f, file=out)
    for f in freshness:
        print('FRESHNESS: ' + f, file=out)
    for f in unordered:
        print('SITE-OWNED: ' + f, file=out)
    if corrected_out:
        open(corrected_out, 'w').write('\n'.join(corrected) + ('\n' if corrected else ''))
    print('%d row(s) compared: %d agree, %d disagree, %d corrected from the router\'s own answer, %d could not be measured, %d behind the release list, %d the site lane\'s to settle (no version to order), %d feed note(s)' % (
        compared, compared - len(failures) - len(corrected) - len(freshness) - len(unordered), len(failures), len(corrected), len(unreadable), len(freshness), len(unordered), len(notes)), file=out)
    code = verdict_code(failures, unreadable, unordered, freshness)
    if code == 1:
        print('ROUTER-PARITY: FAIL - %d row(s) where /latest and /version disagree in a way that is the router\'s to fix' % len(failures), file=out)
    elif code == 3:
        print('ROUTER-PARITY: NOT MEASURED - %d row(s) could not be read' % len(unreadable), file=out)
    elif code == 4:
        print('GENERATION-UNORDERED: %d row(s) disagree where neither tag carries a version to order, so which side is behind cannot be settled here. That is the served document\'s (the site lane\'s) to settle and is never a reason to rewrite the router; this run still fails on it.' % len(unordered), file=out)
    elif code == 2:
        print('GENERATION-FRESHNESS: BEHIND on %d row(s) - the document is behind the release list. That is the site lane\'s to fix and is never a reason to roll the router back; a rollback would remove the route that tells the truth about the staleness.' % len(freshness), file=out)
    else:
        print('ROUTER-PARITY: PASS - /latest and /version name the same build on every row')
    return code


def self_test():
    """Prove the check can say SAME before it is allowed to say DIFFER."""
    same = {'status': 302, 'tag': 'eon-android-v1.12.16', 'file': 'EON-Android-1.12.16.apk', 'shape': 'github.com', 'why': None}
    older = {'status': 302, 'tag': 'eon-android-v1.12.15', 'file': 'EON-Android-1.12.15.apk', 'shape': 'our /gh path', 'why': None}
    ref = {'tag': 'eon-android-v1.12.16', 'file': 'EON-Android-1.12.16.apk'}
    problems = []
    if not judge(same, ref)[0]:
        problems.append('a row where /latest and /version agree was not called SAME: ' + judge(same, ref)[1])
    ok, note = judge(older, ref)
    if ok:
        problems.append('a /latest that answers the older build was called SAME')
    elif 'eon-android-v1.12.15' not in note:
        problems.append('the disagreement did not name the older build it found: ' + note)
    other_shape = {'status': 302, 'tag': ref['tag'], 'file': ref['file'], 'shape': 'our /gh path', 'why': None}
    if not judge(other_shape, ref)[0]:
        problems.append('the same tag and file behind a different shape was called a disagreement, which it is not')
    missing = {'status': 404, 'tag': None, 'file': None, 'shape': None, 'why': 'no location'}
    if judge(missing, ref)[0]:
        problems.append('a /latest that answered 404 was called SAME')
    if split_location('https://github.com/aethongroup/aethon-desktop/releases/download/eon-android-v1.12.16/EON-Android-1.12.16.apk')[:2] != ('eon-android-v1.12.16', 'EON-Android-1.12.16.apk'):
        problems.append('a github.com release URL was not split into tag and file')
    if split_location('https://aethon-dl.aethongroup.workers.dev/gh/aethongroup/aethon-desktop/eon-android-v1.12.16/EON-Android-1.12.16.apk')[:2] != ('eon-android-v1.12.16', 'EON-Android-1.12.16.apk'):
        problems.append('a /gh URL was not split into tag and file')
    if split_location('https://datum-dl.pages.dev/downloads')[0] is not None:
        problems.append('a URL that is not a release asset was read as one')
    # The correction: a rule is retargeted to the build /version names, and its shape is left alone.
    gh_rule = '/latest/ferry/linux https://github.com/aethongroup/aethon-desktop/releases/download/ferry-va456465/FERRY-va456465-linux-x86_64.AppImage 302'
    new, changed = retarget_rule(gh_rule, 'ferry-v0.1.1', 'FERRY-0.1.1-x86_64.AppImage')
    if not changed:
        problems.append('a rule naming an older tag was reported unchanged')
    if new != '/latest/ferry/linux https://github.com/aethongroup/aethon-desktop/releases/download/ferry-v0.1.1/FERRY-0.1.1-x86_64.AppImage 302':
        problems.append('the retargeted github.com rule is not the one /version names: ' + new)
    own_rule = '/latest/ferry/linux https://aethon-dl.aethongroup.workers.dev/gh/aethongroup/aethon-desktop/ferry-va456465/FERRY-va456465-linux-x86_64.AppImage 302'
    own_new, own_changed = retarget_rule(own_rule, 'ferry-v0.1.1', 'FERRY-0.1.1-x86_64.AppImage')
    if not own_changed or own_new != '/latest/ferry/linux https://aethon-dl.aethongroup.workers.dev/gh/aethongroup/aethon-desktop/ferry-v0.1.1/FERRY-0.1.1-x86_64.AppImage 302':
        problems.append('the retargeted /gh rule changed shape or kept the old build: ' + own_new)
    again, changed_again = retarget_rule(new, 'ferry-v0.1.1', 'FERRY-0.1.1-x86_64.AppImage')
    if changed_again or again != new:
        problems.append('retargeting a rule that already names the answer reported a change')
    for bad in ('/version/* https://aethon-dl.aethongroup.workers.dev/version/:splat 302',
                '/latest/ferry/linux /ferry/linux 302',
                '/latest/ferry/linux https://example.invalid/x/FERRY.AppImage 302'):
        try:
            retarget_rule(bad, 'ferry-v0.1.1', 'FERRY-0.1.1-x86_64.AppImage')
            problems.append('a line this cannot rewrite was rewritten instead of refused: ' + bad)
        except ValueError:
            pass
    # WHICH LANE A DISAGREEMENT BELONGS TO, held to both answers. A hash-tagged row cannot be ordered, so
    # it must never be reported as the router's to fix; a dotted version that is older than /version's
    # build must still be the router's, so the same change cannot become a wider hole.
    hash_latest = {'status': 302, 'tag': 'ident-web-v8b4d220509cc-sf881c667c9f7', 'file': 'ident-v8b4d220509cc-web.zip', 'shape': 'github.com', 'why': None}
    hash_ref = {'tag': 'ident-web-v4eeabd5e8d5f-s4ee37d37edc5', 'file': 'ident-v4eeabd5e8d5f-web.zip'}
    if classify(hash_latest, hash_ref) != UNORDERED:
        problems.append('a hash-tagged row where /latest answers a different build was not put in the site lane\'s bucket: ' + classify(hash_latest, hash_ref))
    # A RULE NAMING A CONTENT HASH BESIDE A VERSIONED RELEASE IS THE ROUTER'S TO CORRECT. Measured
    # 2026-12-12: the table named ferry-va456465 while /version named ferry-v0.1.1, and the retarget that
    # followed is what this sweep exists for. If one hash tag were enough to make a row unorderable, that
    # correction would be switched off for every product whose older builds carry a hash.
    if classify({'status': 302, 'tag': 'ferry-va456465', 'file': 'FERRY-va456465-linux-x86_64.AppImage', 'shape': 'github.com', 'why': None},
                 {'tag': 'ferry-v0.1.1', 'file': 'FERRY-0.1.1-x86_64.AppImage'}) != ROUTER:
        problems.append('a rule naming a content hash beside a versioned release was excused into the site lane\'s bucket')
    if classify(older, ref) != ROUTER:
        problems.append('a /latest that answers an OLDER dotted version was not kept in the router\'s bucket: ' + classify(older, ref))
    if classify(same, ref) != SAME:
        problems.append('a row where /latest and /version agree was not classified SAME: ' + classify(same, ref))
    if classify({'status': 302, 'tag': 'ident-v2.2.99', 'file': 'IDENT-Linux-x64-2.2.99.AppImage', 'shape': 'github.com', 'why': None},
                 {'tag': 'ident-v2.2.98', 'file': 'IDENT-Linux-x64-2.2.98.AppImage'}) != FRESHNESS:
        problems.append('a /latest that answers a NEWER dotted version was not put in the freshness bucket')
    if classify(missing, ref) != ROUTER:
        problems.append('a /latest that answered 404 was excused into the site lane\'s bucket')
    # A SITE BUCKET THAT EXITS 0 IS A HOLE. The bucket must still fail the run, and the code that decides
    # that is one function so this can hold it: 4 on its own, and never 0 - and no other verdict moved.
    if verdict_code([], [], ['x'], []) != 4 or verdict_code([], [], ['x'], ['y']) != 4:
        problems.append('the unordered bucket did not take its own non-zero exit code: %r' % (verdict_code([], [], ['x'], []),))
    if verdict_code([], [], [], []) != 0 or verdict_code(['x'], [], ['y'], ['z']) != 1 \
            or verdict_code([], ['x'], [], []) != 3 or verdict_code([], [], [], ['x']) != 2:
        problems.append('a verdict other than the unordered bucket changed its exit code')
    if problems:
        for p in problems:
            print('self-test FAIL: ' + p)
        return 1
    print('self-test: SAME when /latest and /version agree; DIFFER naming the older build; the same tag and file behind a different shape is not a disagreement; a 404 is a disagreement; both URL shapes split into tag and file; a non-asset URL is refused; a /latest rule is retargeted to the build /version names while keeping its shape, twice is the same as once, and a line this cannot read is refused rather than rewritten; a hash-tagged row that disagrees is the site lane\'s and a dotted older one is still the router\'s; and the site lane\'s bucket exits 4, never 0, while every other verdict keeps its code')
    return 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--feed', default='https://datum-dl.pages.dev/versions.json')
    ap.add_argument('--worker', default='https://aethon-dl.aethongroup.workers.dev')
    ap.add_argument('--pages', default='https://datum-dl.pages.dev')
    ap.add_argument('--attempts', type=int, default=3)
    ap.add_argument('--wait', type=float, default=10)
    ap.add_argument('--sweeps', type=int, default=3)
    ap.add_argument('--sweep-wait', type=float, default=20)
    ap.add_argument('--write-rules', default=None,
                    help='rewrite the /latest rule of every disagreeing row in this _redirects so it names the build /version names')
    ap.add_argument('--corrected-out', default=None,
                    help='write the routes that were corrected here, one per line, so the caller can prove exactly those')
    ap.add_argument('--only', default=None,
                    help='comma-separated product/os routes to check, instead of every row in the feed')
    ap.add_argument('--self-test', action='store_true')
    a = ap.parse_args()
    if a.self_test:
        return self_test()
    return measure(a.feed, a.worker, a.pages, a.attempts, a.wait, a.sweeps, a.sweep_wait, sys.stdout,
                   a.write_rules, a.corrected_out, a.only)


if __name__ == '__main__':
    sys.exit(main())
