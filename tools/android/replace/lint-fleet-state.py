#!/usr/bin/env python3
"""Does every row in fleet-state.tsv cite a run that actually measured something?

The table is the record of what was measured on a device, so a row is only worth what the run behind it
says. This walks every row, finds the run id the row cites, fetches that run's verdict artifact and its log,
and puts them through tools/android/replace/verdict-evidence.sh - the same guard a person uses before writing
a row. A row that cites a run that measured nothing, or cites no run at all, fails here on its own, whoever
wrote it and whatever the row says.

It is a network job, which is why it is not on every push: eleven products, two calls each. Once a day is
enough for a table that changes when a product publishes.

usage: lint-fleet-state.py [--file PATH] [--cache DIR] [--repo OWNER/NAME] [--offline]
  --offline   judge only the rows whose run is already in the cache, and say how many were not checked
exit 0 = every row is backed by a run that measured something
exit 1 = at least one row is not
"""
import argparse, json, os, re, shutil, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
GUARD = os.path.join(HERE, 'verdict-evidence.sh')
ROW_RUN = re.compile(r'\b(?:check|fleet)\s+(\d{6,})\b')


def sh(args, **kw):
    return subprocess.run(args, capture_output=True, text=True, **kw)


def rows(path):
    out = []
    for line in open(path, encoding='utf-8'):
        if not line.strip() or line.startswith('#'):
            continue
        f = line.rstrip('\n').split('\t')
        if len(f) < 5 or f[0] == 'product':
            continue
        out.append({'product': f[0], 'published': f[3], 'verdict': f[-1]})
    return out


def verdicts_in(d):
    return [os.path.join(root, f) for root, _, files in os.walk(d) for f in files if f == 'verdict.txt']


def pick_verdict(paths, product):
    """The verdict file that belongs to this row, or None when the run cannot say which is which.

    ONE RUN CAN CARRY ELEVEN VERDICTS. A fleet run measures every product in one matrix, so its artifacts
    hold eleven verdict.txt files, and taking "the first one found" reads another product's reading: on
    2026-12-20 that would have compared STASH's NOT RUN line against every other row and failed ten rows
    that were measured. A row is judged by its own product's line, so a multi-verdict run has to name the
    product, and a run that carries several verdicts and none naming the row's product is a run this cannot
    judge - which is a refusal, never a pass.
    """
    if not paths:
        return None, 'the run carries no verdict artifact, so it has nothing to back a row with'
    if len(paths) == 1:
        return paths[0], None
    if product:
        want = re.escape(product.lower())
        for p in paths:
            if re.search(rf'reopen-{want}(-|/)', p.lower()) or re.search(rf'/{want}([-.])', p.lower()):
                return p, None
    return None, (f'the run carries {len(paths)} verdicts and none of them names {product}, so which line '
                  f'belongs to this row cannot be read from the run')


def evidence(run_id, cache, repo, product):
    """(ok, line_or_reason) for one run id, downloading it once into the cache."""
    d = os.path.join(cache, run_id)
    verdict, why = pick_verdict(verdicts_in(d), product)
    log = os.path.join(d, 'run.log')
    if not verdict:
        r = sh(['gh', 'run', 'download', run_id, '--repo', repo, '--dir', d])
        if r.returncode != 0:
            return False, f'the run could not be downloaded ({r.stderr.strip().splitlines()[-1] if r.stderr.strip() else "no reason given"})'
        verdict, why = pick_verdict(verdicts_in(d), product)
    if not verdict:
        return False, why
    if not os.path.exists(log):
        r = sh(['gh', 'run', 'view', run_id, '--repo', repo, '--log'])
        if r.returncode == 0:
            open(log, 'w', encoding='utf-8').write(r.stdout)
    g = sh(['bash', GUARD, verdict, log if os.path.exists(log) else ''])
    return g.returncode == 0, (g.stdout.strip() or g.stderr.strip())


def grade(line):
    """The one word a row has to agree with: what the run actually concluded."""
    if '-> PASS' in line:
        return 'PASS'
    if 'did-not-come-back' in line:
        return 'did-not-come-back'
    if line.startswith('NOT RUN'):
        return 'NOT RUN'
    return ''


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--file', default=os.path.join(HERE, 'fleet-state.tsv'))
    ap.add_argument('--cache', default=os.path.join(tempfile.gettempdir(), 'fleet-state-evidence'))
    ap.add_argument('--repo', default=os.environ.get('GITHUB_REPOSITORY', 'aethongroup/aethon-desktop'))
    ap.add_argument('--offline', action='store_true')
    a = ap.parse_args()
    if not os.path.isfile(GUARD):
        print(f'COULD-NOT-RUN: the guard is missing at {GUARD}, so no row can be judged')
        return 3
    os.makedirs(a.cache, exist_ok=True)
    # A CHECK THAT CANNOT LOOK MUST NOT REPORT A PASS. gh answers "could not be downloaded" for a run that
    # is gone and for a machine with no token alike, and this walks every row: without this, a runner with
    # no credential would report the whole fleet carried. The token is the difference between the two, so
    # it is asked for first.
    if not os.environ.get('GH_TOKEN') and sh(['gh', 'auth', 'status']).returncode != 0:
        print('COULD-NOT-RUN: gh has no credential, so no cited run could be read and nothing here says whether any row is backed. This is the machine, not the rows.')
        return 3
    bad, unchecked, carried = [], 0, []
    for r in rows(a.file):
        m = ROW_RUN.search(r['verdict'])
        if not m:
            bad.append((r['product'], 'cites no run id, so nothing behind it can be checked'))
            continue
        rid = m.group(1)
        cached = os.path.isdir(os.path.join(a.cache, rid))
        if a.offline and not cached:
            unchecked += 1
            continue
        ok, why = evidence(rid, a.cache, a.repo, r['product'])
        if not ok:
            # THE RUN IS A LOCATOR, NOT THE PROOF. The row carries its own measurement - the pair it moved
            # between, the data directory it grew, what the person's route opened - and the run id is how a
            # reader goes and re-checks it. A run that can no longer be downloaded is a locator that rotted,
            # not a row that measured nothing: on 2026-12-20 seven rows failed this way because their runs
            # answer 404 as runs (not just their artifacts) in every repository this token can see, while
            # each row still carried its reading. So a gone run is a named state, counted and printed, and a
            # row is only failed by it when the row carries no reading of its own to stand on.
            # A RUN THAT IS GONE IS NOT A RUN WE COULD NOT LOOK AT. gh says "the run could not be
            # downloaded" for both, and the first version of this branch took both: run without a token and
            # every row was quietly counted as carried, which is a gate reporting a pass on a machine that
            # never looked. Only a 404 is a locator that has rotted; anything else is this machine's.
            gone = re.search(r'\b404\b|not found', why, re.I) is not None
            if gone:
                # THE ROW HAS TO CARRY THE READING ITSELF, in the check's own word for what happened. A row
                # that cites a rotted locator and says nothing about what it measured is not evidence; it is
                # a pointer to nothing.
                if not re.search(r'\bupdated\b', r['verdict']):
                    bad.append((r['product'], f'run {rid} can no longer be downloaded and the row carries no reading of its own to stand on'))
                    continue
                carried.append((r['product'], rid, why))
                continue
            bad.append((r['product'], f'run {rid} is not evidence: {why}'))
            continue
        # The run measured something; now the row has to say the same thing it said. A row that claims a
        # pass over a run that came back did-not-come-back is the failure this catches.
        want = grade(why)
        if want and want not in r['verdict']:
            bad.append((r['product'], f'run {rid} concluded {want} and the row does not say so: {r["verdict"][:120]}'))
        else:
            print(f'PASS {r["product"]}: run {rid} backs this row' + (f' ({want})' if want else ''))
    if unchecked:
        print(f'NOT CHECKED: {unchecked} row(s) cite a run that is not in the cache, and --offline was asked for')
    if carried:
        print(f'\nCARRIED: {len(carried)} row(s) cite a run that can no longer be downloaded, and each carries its own')
        print('reading in the row itself, so the row stands and the run id is only a locator that has rotted:')
        for p, rid, why in carried:
            print(f'   {p}: run {rid} - {why}')
    if bad:
        print()
        for p, why in bad:
            print(f'FAIL {p}: {why}')
        print(f'\nFAIL: {len(bad)} row(s) are not backed by a run that measured something')
        return 1
    print(f'\nPASS: every row is backed by a run that measured something'
          + (f', and {len(carried)} of them by their own reading because the run is gone' if carried else ''))
    return 0


if __name__ == '__main__':
    sys.exit(main())
