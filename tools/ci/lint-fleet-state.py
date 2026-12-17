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


def pick_verdict(d, product):
    """The verdict for THIS product out of a run's artifacts.

    A fleet run carries one artifact per product, so the first verdict.txt found is not this row's: on
    2026-12-15 this lint read STASH's artifact for FORGE and IDENT and judged their rows against it. The
    product name has to select the artifact, and a run that carries none for the product is not evidence for
    it.
    """
    found = []
    for root, _, files in os.walk(d):
        if 'verdict.txt' in files:
            found.append(os.path.join(root, 'verdict.txt'))
    for f in found:
        if product.lower() in f.lower():
            return f
    for f in found:
        try:
            if open(f, encoding='utf-8', errors='replace').read(400).upper().startswith(f'REOPEN {product.upper()} '):
                return f
        except OSError:
            pass
    return found[0] if len(found) == 1 else None


def evidence(run_id, cache, repo, product):
    """(ok, line_or_reason) for one run id, downloading it once into the cache."""
    d = os.path.join(cache, run_id)
    verdict = pick_verdict(d, product) if os.path.isdir(d) else None
    log = os.path.join(d, 'run.log')
    if not verdict:
        r = sh(['gh', 'run', 'download', run_id, '--repo', repo, '--dir', d])
        if r.returncode != 0:
            return False, f'the run could not be downloaded ({r.stderr.strip().splitlines()[-1] if r.stderr.strip() else "no reason given"})'
        verdict = pick_verdict(d, product)
    if not verdict:
        return False, f'the run carries no verdict artifact for {product}, so it has nothing to back this row with'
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
    bad, unchecked = [], 0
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
        ok, why = evidence(rid, a.cache, a.repo, r["product"])
        if not ok:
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
    if bad:
        print()
        for p, why in bad:
            print(f'FAIL {p}: {why}')
        print(f'\nFAIL: {len(bad)} row(s) are not backed by a run that measured something')
        return 1
    print(f'\nPASS: every row is backed by a run that measured something')
    return 0


if __name__ == '__main__':
    sys.exit(main())
