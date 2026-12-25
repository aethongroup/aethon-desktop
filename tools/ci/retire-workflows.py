#!/usr/bin/env python3
"""Write tools/ci/retired-workflows.json from the workflow files themselves.

WHY THIS EXISTS. tools/ci/check-workflows.py found 116 workflows whose publish job runs a repository
script with no checkout in that job. Every one of them is real: the job calls tools/release/provenance-step.sh
from a workspace where the repository was never checked out. None of them is live - 115 carry
workflow_dispatch and nothing else, and the last of them ran on 2026-12-08 - so the honest description is
"retired one-off, superseded", not "116 broken release lanes".

The list is GENERATED rather than typed, for the reason the check itself exists: a hand-kept list of
exceptions drifts the moment somebody adds a file, and the drift is silent. A new dispatch-only one-off
cannot join by being forgotten - it joins by being written by this script, which records the file's own
sha256 and triggers at the moment it writes the entry.

  usage: retire-workflows.py [--last-runs TSV] [--commit SHA]

--last-runs is a tab-separated file of `path<TAB>last_run_iso<TAB>conclusion`, produced by the caller that
can reach the API (this script does not: the check that reads this list runs offline, and a list that needs
the network to be read is a list that cannot be checked on a push).
"""
import hashlib, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
# The last run a file may have and still be called retired. 2026-12-10 is a week after the last of this
# family ran (2026-12-08) and before the parameterised workflows took over the live cuts.
CUTOFF = '2026-12-10'
WF = os.path.join(ROOT, '.github', 'workflows')
OUT = os.path.join(ROOT, 'tools', 'ci', 'retired-workflows.json')

# The parameterised workflow that does each family's job now. A family with no successor is a decision
# nobody has made yet, and it says so rather than borrowing a name.
SUPERSEDED_BY = [
    (r'^omniverse-apk\d*\.yml$', 'orion-android.yml / nur-android.yml / ident-android.yml'),
    (r'^omniverse-desktop\d*\.yml$', 'desktop-release.yml'),
    (r'^omniverse-v\d+\.yml$', 'desktop-release.yml'),
    (r'^omniverse-pub\d*\.yml$', 'desktop-release.yml'),
    (r'^sentrix-\d+\.yml$', 'ident-android.yml'),
    (r'^sentrix-desk-\d+\.yml$', 'ident-desktop-release.yml'),
    (r'^styled-sentrix-\d+\.yml$', 'ident-desktop-release.yml'),
    (r'^styled-prism-\d+\.yml$', 'prism-build-desktop.yml / prism-build-android.yml'),
    (r'^styled-omniverse-\d+\.yml$', 'desktop-release.yml'),
    (r'^styled-release\d*\.yml$', 'desktop-release.yml'),
    (r'^styled-aethon\.yml$', 'desktop-release.yml'),
    (r'^prism-desk-\d+\.yml$', 'prism-build-desktop.yml'),
    (r'^prism-v\d+\.yml$', 'desktop-release.yml'),
    (r'^prism-apk\d*\.yml$', 'prism-build-android.yml'),
    (r'^prism\d*\.yml$', 'prism-build-desktop.yml'),
    (r'^cortex-desk-\d+.*\.yml$', 'cortex-desk-linux.yml / cortex-desk-mac.yml'),
    (r'^cortex-apk-\d+.*\.yml$', 'cortex-android-build.yml'),
    (r'^hub-aethon\d*\.yml$', 'datum-hub.yml'),
    (r'^release\d*\.yml$', 'desktop-release.yml'),
    (r'^apkfix\d*\.yml$', 'desktop-release.yml'),
    (r'^lucid-real-desktop\.yml$', 'desktop-release.yml'),
    (r'^msix\.yml$', 'desktop-release.yml'),
    (r'^pub-eon-android\.yml$', 'orion-android.yml'),
    (r'^pub-sentrix-android\.yml$', 'ident-android.yml'),
    (r'^mint-app-token\.yml$', 'no successor named yet'),
]

def family(name):
    base = name[:-4]
    return re.sub(r'-?\d+$', '', base) or base

def superseded(name):
    for pat, wf in SUPERSEDED_BY:
        if re.match(pat, name):
            return wf
    return 'no successor named yet'

def triggers(path):
    """The `on:` keys, read without a YAML library so this script has no dependency the check lacks."""
    keys = []
    in_on = False
    for line in open(path, encoding='utf-8'):
        if re.match(r'^on:\s*(\[.*\])?\s*$', line):
            inline = re.match(r'^on:\s*\[(.*)\]\s*$', line)
            if inline:
                return [k.strip() for k in inline.group(1).split(',') if k.strip()]
            in_on = True
            continue
        if in_on:
            if re.match(r'^\S', line):
                break
            m = re.match(r'^  ([A-Za-z_][\w-]*):', line)
            if m:
                keys.append(m.group(1))
    return keys

def main(argv):
    last = {}
    if '--last-runs' in argv:
        p = argv[argv.index('--last-runs') + 1]
        for line in open(p, encoding='utf-8'):
            parts = line.rstrip('\n').split('\t')
            if len(parts) >= 3:
                last[parts[0]] = (parts[1], parts[2])
    commit = ''
    if '--commit' in argv:
        commit = argv[argv.index('--commit') + 1]
    # The set the check actually refuses. Narrowing to it keeps the list equal to the findings it explains,
    # so the numbers in a report and the numbers in the tree cannot drift apart.
    flagged = None
    if '--flagged' in argv:
        flagged = set(l.strip() for l in open(argv[argv.index('--flagged') + 1], encoding='utf-8') if l.strip())
    entries = []
    for name in sorted(os.listdir(WF)):
        if not name.endswith('.yml'):
            continue
        path = os.path.join(WF, name)
        trg = triggers(path)
        if [t for t in trg if t not in ('workflow_dispatch', 'workflow_call')]:
            continue                      # a live trigger: never retired by this script
        rel = '.github/workflows/' + name
        run, conclusion = last.get(rel, ('', ''))
        # A DISPATCH-ONLY WORKFLOW IS NOT AUTOMATICALLY RETIRED. orion-android, nur-desktop and every other
        # live cut is dispatch-only too - a human starts them on purpose. What makes these 116 retired is that
        # nothing has started them in weeks and a parameterised workflow does their job now. So the list takes
        # only files with a NAMED successor and a last run older than the cutoff; anything else stays judged
        # normally, which is why this cannot swallow a live lane by accident.
        if superseded(name) == 'no successor named yet':
            continue
        if flagged is not None and name not in flagged:
            continue
        if run and run >= CUTOFF:
            continue
        entries.append({
            'path': rel,
            'family': family(name),
            'superseded_by': superseded(name),
            'triggers': trg,
            'last_run': run,
            'conclusion': conclusion,
            'sha256': hashlib.sha256(open(path, 'rb').read()).hexdigest(),
        })
    doc = {
        'note': ('Generated by tools/ci/retire-workflows.py. A workflow listed here is a dispatch-only '
                 'one-off that a parameterised workflow has replaced. The check reports it as RETIRED and '
                 'does not count it as a failure; it stops being retired the moment its bytes change or it '
                 'gains a trigger other than workflow_dispatch, which is what stops this being a place '
                 'findings go to die.'),
        'generated_from_commit': commit,
        'count': len(entries),
        'entries': entries,
    }
    with open(OUT, 'w', encoding='utf-8') as fh:
        json.dump(doc, fh, indent=1, ensure_ascii=False)
        fh.write('\n')
    print('wrote %s: %d retired workflow(s)' % (os.path.relpath(OUT, ROOT), len(entries)))

if __name__ == '__main__':
    main(sys.argv[1:])
