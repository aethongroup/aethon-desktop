#!/usr/bin/env python3
"""Does the served script answer from the document it says it answers from?

This is the check that may fail a deploy of the download router, and it is deliberately the only one
that may. It measures one thing: for every product and platform the document carries, the Worker's
answer is the document's row - the same version, the same tag, the same file - and every answer
carries the same generated, staleAfter and stale, whether it was asked for one platform or for the
whole product.

Why it exists. On 2026-12-24 the post-deploy readback rolled aethon-dl back twice for nine rows where
/latest named a newer build than /version. Those rows were not a defect in the Worker: the document
generated at 16:15:43Z said lucid 1.10.157 while 1.10.158 was published, and the Worker was serving
that document faithfully. A check that reports a verdict about the Worker from a fact about the
generation is destructive, and rolling the Worker back makes it worse, because it removes the route
that tells the truth about the staleness. So the two questions are measured separately now: this
script answers "is the Worker faithful to the document", which is fatal; dl-latest-parity.py answers
"is the document behind the release list", which is reported and never rolls anything back.

What it deliberately does not do: it makes no GitHub call, reads the document once, and touches
nothing.

A row that answers WITHOUT generated/staleAfter/stale is not a contradiction, it is a copy older than
the deployed build - the edge can answer one for a minute after a deploy, and a route whose document
read failed answers its last complete copy and says so. Those rows are re-asked a few times and then
reported as DEGRADED. They are fatal only when they are most of the fleet, because a deploy that did
not take looks exactly like that, and no cache window can.

Exit 0 when every route answers its own document row, 1 when a route contradicts the document (or
when most routes answer a copy from before the deployed build), 3 when a route could not be read or
only answered degraded copies (a transport failure is not a defect and must not read as one).
"""
import argparse
import calendar
import json
import sys
import time
import urllib.request

UA = {'User-Agent': 'curl/8.5.0', 'Accept': 'application/json'}
FIELDS = ('generated', 'staleAfter', 'stale')


def fetch_json(url, timeout=30):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode('utf-8', 'replace'))


def stale_of(doc):
    """The document's own verdict, computed the way the Worker computes it: no staleAfter is null."""
    after = (doc or {}).get('staleAfter')
    generated = (doc or {}).get('generated')
    if not after:
        return {'generated': generated, 'staleAfter': None, 'stale': None}
    try:
        at = calendar.timegm(time.strptime(str(after)[:19], '%Y-%m-%dT%H:%M:%S'))
    except ValueError:
        return {'generated': generated, 'staleAfter': after, 'stale': None}
    return {'generated': generated, 'staleAfter': after, 'stale': time.time() > at}


def row_of(doc, product, os_name):
    return ((((doc.get('products') or {}).get(product) or {}).get('platforms') or {}).get(os_name)) or None


def has_fields(answer):
    return isinstance(answer, dict) and all(f in answer for f in FIELDS)


def compare_row(route, answer, row, want):
    """Every field the route answers has to be the document's. Returns a list of complaints."""
    bad = []
    for f in FIELDS:
        if answer.get(f, '<absent>') != want.get(f):
            bad.append('%s answers %s=%r where the document says %r' % (route, f, answer.get(f, '<absent>'), want.get(f)))
    if row is None:
        return bad
    if row.get('state') and row['state'] != 'build':
        # A retired row answers the version layer with the family's own last build and no file: the
        # document's state is the answer's shape, not a contradiction of it.
        if row.get('version') and answer.get('version') != row.get('version'):
            bad.append('%s answers version=%r where the document says %r' % (route, answer.get('version'), row.get('version')))
        return bad
    for f in ('version', 'tag', 'file'):
        if row.get(f) and answer.get(f) != row.get(f):
            bad.append('%s answers %s=%r where the document says %r' % (route, f, answer.get(f), row.get(f)))
    return bad


def ask(url, attempts, wait, out, label):
    """Ask one route until it answers with the freshness fields, or give up and say what came back."""
    answer, err = None, None
    for i in range(max(1, attempts)):
        try:
            answer = fetch_json(url)
        except Exception as e:
            err = str(e)[:90]
            answer = None
        if answer is not None and has_fields(answer):
            return answer, None, None
        if i + 1 < max(1, attempts):
            time.sleep(wait)
    if answer is None:
        return None, err, None
    return answer, None, answer


def measure(document_url, worker, out=sys.stdout, attempts=3, wait=10, only=None):
    doc = fetch_json(document_url)
    want = stale_of(doc)
    products = doc.get('products') or {}
    if not products:
        print('NOT MEASURED: the document at %s carries no products, so no route could be checked' % document_url, file=out)
        return 3
    wanted = set(x.strip() for x in (only or '').split(',') if x.strip())
    print('document: generated %s, staleAfter %s, stale %r' % (want['generated'], want['staleAfter'], want['stale']), file=out)
    print('%-26s %-34s %s' % ('route', 'answer', 'verdict'), file=out)
    print('-' * 104, file=out)

    failures, unreadable, degraded, checked = [], [], [], 0
    for product in sorted(products):
        platforms = ((products[product] or {}).get('platforms') or {})
        if wanted and not any(('%s/%s' % (product, o)) in wanted or product in wanted for o in platforms):
            continue
        agg, err, deg = ask('%s/version/%s' % (worker, product), attempts, wait, out, '/version/' + product)
        if agg is None:
            unreadable.append('/version/%s could not be read (%s)' % (product, err))
        else:
            checked += 1
            bad = []
            if deg is not None:
                degraded.append('/version/%s answered without generated/staleAfter/stale - a copy from before the deployed build' % product)
            else:
                for f in FIELDS:
                    if agg.get(f) != want.get(f):
                        bad.append('/version/%s answers %s=%r where the document says %r' % (product, f, agg.get(f), want.get(f)))
                for os_name in sorted(platforms):
                    sub = (agg.get('platforms') or {}).get(os_name)
                    if sub is None:
                        continue
                    row = platforms[os_name] or {}
                    for f in ('version', 'tag', 'file'):
                        if row.get(f) and sub.get(f) != row.get(f):
                            bad.append('/version/%s: the %s row answers %s=%r where the document says %r' % (product, os_name, f, sub.get(f), row.get(f)))
            print('%-26s %-34s %s' % ('/version/' + product, 'gen=%s' % (agg.get('generated') or '-'), 'OK' if not bad and deg is None else ('DEGRADED' if deg is not None else 'DIFFER')))
            failures.extend(bad)

        for os_name in sorted(platforms):
            route = '%s/%s' % (product, os_name)
            if wanted and route not in wanted and product not in wanted:
                continue
            row = platforms[os_name] or {}
            answer, err, deg = ask('%s/version/%s' % (worker, route), attempts, wait, out, '/version/' + route)
            if answer is None:
                unreadable.append('/version/%s could not be read (%s)' % (route, err))
                continue
            checked += 1
            bad = []
            if deg is not None:
                degraded.append('/version/%s answered without generated/staleAfter/stale - a copy from before the deployed build' % route)
            else:
                bad = compare_row('/version/' + route, answer, row, want)
            print('%-26s %-34s %s' % ('/version/' + route, 'v=%s gen=%s' % (str(answer.get('version') or '-'), answer.get('generated') or '-'), 'OK' if not bad and deg is None else ('DEGRADED' if deg is not None else 'DIFFER')))
            failures.extend(bad)

    print('', file=out)
    for d in degraded:
        print('DEGRADED: ' + d, file=out)
    for u in unreadable:
        print('NOT MEASURED: ' + u, file=out)
    for f in failures:
        print('FAIL: ' + f, file=out)
    print('%d route(s) checked: %d contradict the document, %d answered a copy older than the deployed build, %d could not be read' % (
        checked, len(failures), len(degraded), len(unreadable)), file=out)
    if failures:
        print('WORKER-PARITY: FAIL - the served script is not answering the document it names', file=out)
        return 1
    if checked and len(degraded) * 2 >= checked:
        print('WORKER-PARITY: FAIL - most routes answered without the freshness fields, so the script being served is not the one that was deployed', file=out)
        return 1
    if unreadable or degraded:
        print('WORKER-PARITY: NOT MEASURED - %d route(s) could not be read and %d answered a copy older than the deployed build; the routes that did answer agree with the document' % (len(unreadable), len(degraded)), file=out)
        return 3
    print('WORKER-PARITY: PASS - every route answered its own document row, with the document\'s own generated, staleAfter and stale', file=out)
    return 0


def self_test():
    """Prove the comparison can say SAME before it is allowed to say DIFFER."""
    doc = {'generated': '2026-12-24T16:15:43.623Z', 'staleAfter': '2026-12-24T17:45:43.623Z',
           'products': {'forge': {'platforms': {'windows': {'state': 'build', 'version': '1.0.59', 'tag': 'forge-desktop-v1.0.59', 'file': 'a.exe'}}}}}
    want = {'generated': doc['generated'], 'staleAfter': doc['staleAfter'], 'stale': True}
    same = {'generated': doc['generated'], 'staleAfter': doc['staleAfter'], 'stale': True, 'version': '1.0.59', 'tag': 'forge-desktop-v1.0.59', 'file': 'a.exe'}
    problems = []
    if compare_row('/version/forge/windows', same, row_of(doc, 'forge', 'windows'), want):
        problems.append('a faithful answer was called a contradiction')
    for field, value in (('version', '1.0.60'), ('tag', 'forge-desktop-v1.0.60'), ('file', 'b.exe'), ('stale', False), ('generated', '2026-12-24T15:00:00.000Z'), ('staleAfter', None)):
        wrong = dict(same)
        wrong[field] = value
        if not compare_row('/version/forge/windows', wrong, row_of(doc, 'forge', 'windows'), want):
            problems.append('a changed %s was not noticed' % field)
    absent = dict(same)
    del absent['stale']
    if not compare_row('/version/forge/windows', absent, row_of(doc, 'forge', 'windows'), want):
        problems.append('a missing stale field was not noticed')
    if has_fields(absent):
        problems.append('an answer without stale was called complete')
    if not has_fields(same):
        problems.append('a complete answer was called degraded')
    if problems:
        for p in problems:
            print('self-test FAIL: ' + p)
        return 1
    print('self-test: SAME when the route answers the document row; DIFFER naming the field for a changed version, tag, file, generated, staleAfter or stale, and for a stale field that is absent rather than wrong; DEGRADED recognised as an answer without the freshness fields')
    return 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--document', default='https://datum-dl.pages.dev/versions.json')
    ap.add_argument('--worker', default='https://aethon-dl.aethongroup.workers.dev')
    ap.add_argument('--attempts', type=int, default=3)
    ap.add_argument('--wait', type=float, default=10)
    ap.add_argument('--only', default=None, help='comma-separated products or product/os routes')
    ap.add_argument('--self-test', action='store_true')
    a = ap.parse_args()
    if a.self_test:
        return self_test()
    try:
        return measure(a.document, a.worker, attempts=a.attempts, wait=a.wait, only=a.only)
    except Exception as e:
        print('NOT MEASURED: the document could not be read (%s)' % (str(e)[:120],))
        return 3


if __name__ == '__main__':
    sys.exit(main())
