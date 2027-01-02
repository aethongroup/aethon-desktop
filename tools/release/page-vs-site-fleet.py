#!/usr/bin/env python3
"""Can every product's desktop cut pass the page-vs-site comparison at all?

page-vs-site.py answers one question for one leg. This asks it for every product that has a desktop cut, because
that answer goes stale the moment an eighth product exists. Measured 2027-01-02 by hand: NUR and FORGE were both
impossible - display-stamp products whose version.json declared no webVersion and no stamp, so the guard compared
the app's version against the page's stamp and could never pass - while ALHAYAT's document answered 200 and named
nothing at all. NUR's desktop had been two versions behind and nobody had noticed, because a permanently red guard
reads as "no desktop release" and then as capacity.

WHAT THIS FAILS ON, AND WHAT IT DOES NOT. It fails when the comparison is impossible: a display-stamp product whose
document declares neither webVersion nor stamp, or a document that answers and names nothing. It does NOT fail
because a page is stale - a product whose page moved after its last cut is a different problem with a different
fix, and a gate that mixes them teaches people to ignore both.

usage: page-vs-site-fleet.py [--root REPO] [--site-map FILE]
  --site-map is the fixture's door: a JSON object {"product": {"site": "...", "kind": "..."}} replaces what the
  workflows declare, so every case below can be planted without the fleet.
exit 0  every product can pass (stale pages are printed as notes and do not fail it)
exit 1  at least one product's comparison is impossible
exit 2  at least one product's document could not be read or names nothing
"""
import json
import os
import re
import subprocess
import sys
import tempfile
import urllib.request

# A BARE urllib REQUEST IS REFUSED BY THE HOSTS (HTTP 403 from the edge for five of seven products on 2027-01-02),
# which would have read as "every product unmeasurable" - the same shape as a check that passes by not asking.
UA = 'page-vs-site-fleet/1.0 (+aethongroup release gate)'
HERE = os.path.dirname(os.path.abspath(__file__))


def products_from_workflows(root):
    wf = os.path.join(root, '.github', 'workflows')
    out = {}
    uncovered = []
    if not os.path.isdir(wf):
        return out, uncovered
    for name in sorted(os.listdir(wf)):
        if not name.endswith(('.yml', '.yaml')) or name.startswith('retired-'):
            continue
        if 'desktop' not in name:
            continue
        text = open(os.path.join(wf, name), encoding='utf-8', errors='replace').read()
        # ONLY A PRODUCT THAT RUNS THIS COMPARISON CAN FAIL IT. forge-desktop2.yml is a bespoke workflow with its
        # own site check and no page-vs-site call, so counting it made this gate report an impossible comparison
        # for a product that never makes it - a false red, which teaches the same lesson as a false green. A
        # workflow that does not call the shared guard is named as not covered and is not a failure.
        if 'page-vs-site.py' not in text and 'desktop-release.yml' not in text:
            uncovered.append(name)
            continue
        site = None
        # SITE: AS WELL AS site: - forge-desktop2.yml declares its site as an env var, and a scan that only read
        # the workflow-call input reported a fleet of five and quietly omitted the product that was in the hole.
        for m in re.finditer(r'(?:site|SITE):\s*(https?://[^\s\'"]+)', text):
            if 'example.invalid' in m.group(1):
                continue
            site = m.group(1).rstrip('/')
            break
        if not site:
            continue
        k = re.search(r"kind:\s*'?([a-z-]+)'?", text)
        # THE PRODUCT IS THE WHOLE PREFIX, not its first token: alhayat-desktop and alhayat-room-desktop are two
        # products, and keying both on "alhayat" let the second overwrite the first - a fleet check that silently
        # measures one product twice is how a product drops out of the count.
        product = re.sub(r'\.ya?ml$', '', name)
        product = re.sub(r'-desktop2?$', '', product)
        out[product] = {'site': site, 'kind': (k.group(1) if k else ''), 'workflow': name}
    return out, uncovered


def main(argv):
    root = os.path.abspath(os.path.join(HERE, '..', '..'))
    site_map = None
    if '--root' in argv:
        root = argv[argv.index('--root') + 1]
    if '--site-map' in argv:
        site_map = json.load(open(argv[argv.index('--site-map') + 1], encoding='utf-8'))
    uncovered = []
    if site_map is not None:
        products = site_map
    else:
        products, uncovered = products_from_workflows(root)
    if uncovered:
        shown = ', '.join(sorted(uncovered)[:6])
        more = '' if len(uncovered) <= 6 else ' and %d more' % (len(uncovered) - 6)
        print('not covered: %d workflow(s) do not call the shared page comparison, so this gate says nothing about'
              ' them (%s%s)' % (len(uncovered), shown, more))
    if not products:
        print('COULD-NOT-RUN: no product names a site in its desktop workflow, so whether any of them can pass the'
              ' comparison was not measured')
        return 2
    tmp = tempfile.mkdtemp()
    impossible, unmeasurable, ok, stale = [], [], 0, []
    for product, spec in sorted(products.items()):
        site, kind = spec['site'].rstrip('/'), spec.get('kind') or ''
        page = os.path.join(tmp, product + '.html')
        doc = os.path.join(tmp, product + '.json')
        try:
            # '/' AND NOT '/index.html': the hosts answer 308 for the explicit file name and urllib does not
            # follow a 308, so naming the file turned every healthy product into "unmeasurable" - a gate reporting
            # a broken fleet because of how it asked.
            for path, dest in (('/', page), ('/version.json', doc)):
                req = urllib.request.Request(site + path, headers={'User-Agent': UA})
                with urllib.request.urlopen(req, timeout=20) as r:
                    open(dest, 'wb').write(r.read())
        except Exception as exc:
            print('UNMEASURABLE %-14s %s - its page or version.json could not be read (%s)' % (product, site, exc))
            unmeasurable.append(product)
            continue
        out = subprocess.run([sys.executable, os.path.join(HERE, 'page-vs-site.py'), '--page', page, '--site',
                              site, '--kind', kind, '--version-json', doc], capture_output=True, text=True)
        first = (out.stdout or out.stderr).strip().splitlines()[0] if (out.stdout or out.stderr).strip() else ''
        if out.returncode == 0:
            print('ok           %-14s %s' % (product, first[:120]))
            ok += 1
        elif out.returncode == 1:
            print('note         %-14s the page is stale, which this gate does not fail on: %s' % (product, first[:110]))
            stale.append(product)
        elif 'declares none' in first:
            print('IMPOSSIBLE   %-14s %s' % (product, first[:160]))
            impossible.append(product)
        else:
            print('UNMEASURABLE %-14s %s' % (product, first[:160]))
            unmeasurable.append(product)
    print('fleet: %d can pass, %d stale (not a failure), %d impossible, %d unmeasurable'
          % (ok, len(stale), len(impossible), len(unmeasurable)))
    if impossible:
        print('IMPOSSIBLE: %s - a display-stamp product whose document declares no webVersion and no stamp can never'
              ' pass the comparison, so every desktop cut of it is doomed before it starts.' % ', '.join(impossible))
        return 1
    if unmeasurable:
        print('UNMEASURABLE: %s - the document answered and named nothing, or could not be read; a document that'
              ' answers and says nothing is worse than a missing one, because every check concludes "nothing to'
              ' compare" and moves on.' % ', '.join(unmeasurable))
        return 2
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
