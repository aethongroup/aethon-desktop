#!/usr/bin/env python3
"""THE GATE STORE IS THE PAGE THIS TREE BUILDS, OR IT IS SEEDED FROM IT.

The gate measures an installed app against a store of its own - a preview Pages project with its own
D1 and KV, whose owner account is the fixture. .github/workflows/almahdy-gate-store.yml is the thing
that builds, deploys and reseeds it, and until now the only way to run it was a person dispatching it
by hand. That made every fix to the page wait on a hand dispatch before it could reach a package:
measured 2026-12-27, the gate store held page dd52aedb with the old update check while the tree built
the fixed page, and no run could close that gap by itself.

The gate store is exempt from the release guard for exactly this reason - "a version must be deployable
there before any release exists for it" - so seeding it from the tree being cut is the designed path,
not a workaround.

This script is that step, and it is inert until somebody turns it on:

  --enabled 0 (the default, and what every run does today)
      read the store, print what it serves beside what the tree builds, dispatch nothing, exit 0.
      The run behaves exactly as it did before this file existed.

  --require-current (what the almahdy-android step passes)
      the step that carries this file's name claims a state: THE GATE STORE HOLDS THIS TREE'S PAGE.
      Measured 2026-12-29 on run 52621935864: the store served eb4edb39 and the tree built 7b25b715,
      the script said so in a sentence, and the step exited 0 - so a green step asserted a state it
      had just reported false, and the run went on to fail two steps later with the same fact. With
      this flag a stale store with seeding off is exit 3 and a named reason: this run cannot measure
      an app against the page it would ship, and seed_gate_store=1 is the way out. The default stays
      inert, because other callers must not start failing runs they were not asked to change.

  --enabled 1
      if the store already serves the tree's version and the tree's page, do nothing and say so;
      otherwise dispatch almahdy-gate-store.yml and wait for the store to serve both.

WHAT IT WILL NOT DO, and why each refusal exists:
  - It will not seed when the store cannot be read. An unreadable store might be a new project or a
    transient failure, and wiping a fixture on a guess is worse than not seeding: a seed that creates
    a new way to get a false reading is worse than no seed.
  - It will not seed when the store already holds the tree's page. A wipe costs a fixture and a
    fifteen-minute deploy, and doing it every run is how a serialised lane becomes a slow one.
  - It will not treat a version match as a page match. The incident this closes had both sides at
    1.0.50 and different bytes.

  python3 tools/release/gate-store-seed.py --self-test
  python3 tools/release/gate-store-seed.py --tree almahdy-store-src --site https://almahdy-store-gate.pages.dev --enabled 0
"""
import argparse
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.request

WORKFLOW = 'almahdy-gate-store.yml'
SEED_WORKFLOW_FILE = '.github/workflows/' + WORKFLOW


# ---------------------------------------------------------------- the decision, as a function
def decide(served_version, served_md5, tree_version, tree_md5, enabled):
    """What this run should do about the gate store, from four facts and one switch.

    Returns one of:
      'current'        the store already serves this tree's version and page - nothing to do
      'disabled'       the store is not current and seeding is off - say so, dispatch nothing
      'seed'           the store is stale and seeding is on - dispatch the gate-store workflow
      'could-not-run'  the store could not be read - refuse to wipe a fixture on a guess
    """
    if not served_version or not served_md5:
        # WITH SEEDING OFF THIS STILL EXITS 0. A step that can fail a run it was not asked to change
        # is not an inert step, and today's behaviour is the thing this must not alter.
        return 'could-not-run' if enabled else 'disabled'
    if served_version == tree_version and served_md5 == tree_md5:
        return 'current'
    if not enabled:
        return 'disabled'
    return 'seed'


def verdict(kind, require_current):
    """The exit code for a decision. Separated from decide() so the mapping is testable without a store.

    'disabled' is 0 for a caller that only asked what the store serves, and 3 for a step whose NAME says
    the store holds this tree's page - a step may not report that state as established when it is not.
    """
    if kind == 'current':
        return 0
    if kind == 'disabled':
        return 3 if require_current else 0
    if kind == 'could-not-run':
        return 3
    return 0


def explain(kind, served_version, served_md5, tree_version, tree_md5):
    """One sentence per outcome, with the four facts in it, so a reader never has to guess which side moved."""
    facts = ('the tree builds %s/%s and the gate store serves %s/%s'
             % (tree_version or 'no version', tree_md5 or 'no page',
                served_version or 'nothing', served_md5 or 'nothing'))
    if kind == 'current':
        return 'the gate store already holds this tree\'s page: %s - nothing seeded' % facts
    if kind == 'disabled':
        if not served_version or not served_md5:
            return ('SEED DISABLED, and the gate store could not be read, so whether it holds this '
                    'tree\'s page is unknown (%s). Nothing was dispatched, and nothing was wiped on a '
                    'guess' % facts)
        return ('SEED DISABLED: %s, so this run embeds a page the tree does not build and the row that '
                'compares them will say so. Nothing was dispatched' % facts)
    if kind == 'seed':
        return 'the gate store is stale: %s - seeding it from this tree' % facts
    return ('COULD-NOT-RUN: the gate store could not be read, so whether it holds this tree\'s page is '
            'unknown and this step will not wipe a fixture on a guess (%s)' % facts)


# ---------------------------------------------------------------- the real path
def md5_of(path):
    h = hashlib.md5()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def build_tree_page(tree):
    """The page this tree publishes, built in a COPY - build.py writes where it runs."""
    if not os.path.isfile(os.path.join(tree, 'build.py')):
        raise RuntimeError('no build.py in %s, so this tree cannot say what page it publishes' % tree)
    tmp = tempfile.mkdtemp(prefix='gate-seed-')
    copy = os.path.join(tmp, 'tree')
    shutil.copytree(tree, copy, symlinks=True,
                    ignore=shutil.ignore_patterns('.git', 'node_modules', '__pycache__'))
    p = subprocess.run([sys.executable, 'build.py'], cwd=copy, capture_output=True, text=True)
    if p.returncode != 0:
        raise RuntimeError('the tree build failed: %s'
                           % ' | '.join(((p.stdout or '') + (p.stderr or '')).strip().splitlines()[-3:]))
    out = os.path.join(copy, 'index.html')
    version = ''
    try:
        version = json.load(open(os.path.join(copy, 'version.json'), encoding='utf8')).get('version') or ''
    except (OSError, ValueError):
        pass
    return out, version, tmp


UA = 'almahdy-gate-store-seed/1 (+aethongroup/aethon-desktop)'


def get(url, timeout=25):
    """The bytes at a URL, or None. A User-Agent because the store's edge answers urllib's default
    with a 403, and a 403 that reads as "no page" would be an absent store that is not absent."""
    try:
        req = urllib.request.Request(url, headers={'User-Agent': UA, 'Cache-Control': 'no-cache'})
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.read()
    except Exception:
        return None


def read_store(site):
    """(version, page md5) the store serves, or (None, None) when it cannot be read."""
    vdoc = get(site.rstrip('/') + '/version.json')
    version = ''
    if vdoc:
        try:
            version = (json.loads(vdoc.decode('utf8')) or {}).get('version') or ''
        except ValueError:
            version = ''
    page = get(site.rstrip('/') + '/')
    page_md5 = hashlib.md5(page).hexdigest() if page else ''
    return version, page_md5


def dispatch(site, tree_version, tree_md5):
    note = ('seeded by the run that needs it: tree %s, page %s' % (tree_version, tree_md5))
    cmd = ['gh', 'workflow', 'run', WORKFLOW, '--ref', 'main', '-f', 'note=' + note]
    print('dispatching: ' + ' '.join(cmd))
    p = subprocess.run(cmd, capture_output=True, text=True)
    if p.returncode != 0:
        raise RuntimeError('the gate-store dispatch was refused: %s'
                           % ' | '.join(((p.stdout or '') + (p.stderr or '')).strip().splitlines()[-3:]))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--tree', default='almahdy-store-src')
    ap.add_argument('--site', required=False)
    ap.add_argument('--enabled', default='0', help='1 seeds; 0 (default) only reports')
    ap.add_argument('--wait-minutes', type=int, default=25)
    ap.add_argument('--require-current', action='store_true',
                    help='a stale store with seeding off is exit 3, for a step whose name says the store is current')
    ap.add_argument('--self-test', action='store_true')
    a = ap.parse_args()
    if a.self_test:
        return self_test()
    if not a.site:
        print('COULD-NOT-RUN: this step needs --site, the store it is asked about')
        return 3

    enabled = str(a.enabled).strip().lower() in ('1', 'true', 'yes')
    try:
        built, tree_version, tmp = build_tree_page(a.tree)
    except RuntimeError as e:
        print('COULD-NOT-RUN: %s' % e)
        return 3
    try:
        tree_md5 = md5_of(built)
        served_version, served_md5 = read_store(a.site)
        kind = decide(served_version, served_md5, tree_version, tree_md5, enabled)
        print('gate store: ' + explain(kind, served_version, served_md5, tree_version, tree_md5))
        code = verdict(kind, a.require_current)
        if kind == 'disabled' and code == 3:
            print('COULD-NOT-RUN: the gate store does not hold this tree\'s page and seeding is off '
                  '(seed_gate_store=0), so this run cannot measure an app against the page it would '
                  'ship. Nothing was dispatched and nothing was wiped. Re-dispatch with '
                  'seed_gate_store=1 to seed it from this tree.')
            return 3
        if kind in ('current', 'disabled'):
            return code
        if kind == 'could-not-run':
            return code
        dispatch(a.site, tree_version, tree_md5)
        deadline = time.time() + a.wait_minutes * 60
        # What the store served when this step decided to seed it: a timeout has to report a reading that
        # was actually taken, not "nothing", or it reads as though the store answered with no page at all.
        last = (served_version, served_md5)
        while time.time() < deadline:
            time.sleep(15)
            v, m = read_store(a.site)
            if (v, m) != last:
                print('  waiting: the store serves %s/%s' % (v or 'nothing', m or 'nothing'))
                last = (v, m)
            if v == tree_version and m == tree_md5:
                print('SEEDED: the gate store now serves this tree\'s page (%s/%s)' % (v, m))
                return 0
        print('COULD-NOT-RUN: the gate store was dispatched but still serves %s/%s after %d minutes, '
              'not this tree\'s %s/%s - so this run must not measure against it'
              % (last[0] if last else 'nothing', last[1] if last else 'nothing',
                 a.wait_minutes, tree_version, tree_md5))
        return 3
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


# ---------------------------------------------------------------- self-test
def self_test():
    cases = [
        # name, served_version, served_md5, tree_version, tree_md5, enabled, wanted
        ('a store holding this tree\'s page is not seeded',
         '1.0.50', 'aaaa', '1.0.50', 'aaaa', True, 'current'),
        ('a stale store with seeding off dispatches nothing',
         '1.0.50', 'dddd', '1.0.50', 'bbbb', False, 'disabled'),
        ('a stale store with seeding on is seeded',
         '1.0.50', 'dddd', '1.0.50', 'bbbb', True, 'seed'),
        ('the incident\'s shape - same version, different page - is stale, not current',
         '1.0.50', 'dd52aedbd49ecea54c93720407b5686b', '1.0.50', '7a2cea3539d2957fc8b08c233d07b76c', True, 'seed'),
        ('a page that matches under a different version is stale too',
         '1.0.48', 'bbbb', '1.0.50', 'bbbb', True, 'seed'),
        ('an unreadable store is never seeded on a guess',
         '', '', '1.0.50', 'bbbb', True, 'could-not-run'),
        ('an unreadable store with seeding off is reported and changes nothing - the run must behave as it did before this step existed',
         '', '', '1.0.50', 'bbbb', False, 'disabled'),
    ]
    ok = True
    for name, sv, sm, tv, tm, en, want in cases:
        got = decide(sv, sm, tv, tm, en)
        good = got == want
        ok = ok and good
        print('%s %s (got %s, wanted %s)' % ('ok  ' if good else 'BAD ', name, got, want))

    # THE MAPPING FROM A DECISION TO AN EXIT CODE, which is where this file lied on 2026-12-29: the
    # step's name says the store holds this tree's page, and 'disabled' exited 0 while the sentence
    # above it said the store served a different page.
    codes = [
        ('a store that holds this tree\'s page passes, required or not', 'current', True, 0),
        ('a store that holds this tree\'s page passes when not required', 'current', False, 0),
        ('a stale store FAILS the step whose name says it is current', 'disabled', True, 3),
        ('a stale store only reports to a caller that did not require it', 'disabled', False, 0),
        ('an unreadable store fails either way', 'could-not-run', True, 3),
        ('an unreadable store fails a caller that did not require it too', 'could-not-run', False, 3),
        ('a store this run seeded passes', 'seed', True, 0),
    ]
    for name, kind, req, want in codes:
        got = verdict(kind, req)
        good = got == want
        ok = ok and good
        print('%s %s (got %s, wanted %s)' % ('ok  ' if good else 'BAD ', name, got, want))

    # The sentence has to carry the four facts, or a reader cannot tell which side moved.
    line = explain('seed', '1.0.50', 'dddd', '1.0.50', 'bbbb')
    for fact in ('1.0.50', 'dddd', 'bbbb'):
        if fact not in line:
            ok = False
            print('BAD  the seed sentence does not carry %r: %s' % (fact, line))
    if 'dddd' in line and 'bbbb' in line:
        print('ok   the sentence names both pages, so which side moved is readable')
    else:
        ok = False

    # The workflow this step dispatches must exist, or the step would dispatch a name nobody serves.
    here = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    exists = os.path.isfile(os.path.join(here, SEED_WORKFLOW_FILE))
    print('%s the workflow it dispatches exists (%s)' % ('ok  ' if exists else 'BAD ', SEED_WORKFLOW_FILE))
    ok = ok and exists

    print()
    if ok:
        print('all gate-store seed controls pass')
        return 0
    print('THE CONTROLS DO NOT ALL PASS - this step is not trustworthy')
    return 1


if __name__ == '__main__':
    sys.exit(main())
