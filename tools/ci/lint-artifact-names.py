#!/usr/bin/env python3
"""An artefact's name puts its version before its architecture.

Why: a reader that anchors on the product name - "PRODUCT-<version>" - finds nothing when the architecture
sits where the version should be. FORGE-Linux-amd64-1.0.52.deb was reported as a family nobody could parse
on 2026-12-21, and it was not alone: PRISM and IDENT published the same order. The fleet settled on version
first (CORTEX and LUCID already shipped it), so this check holds every builder config to that order rather
than to a value that happens to be true today.

The rule is about a property, not a spelling: in the name a config produces, the ${version} placeholder comes
before the ${arch} placeholder. A name that carries no ${arch} is not this check's business, and a name that
carries no ${version} is a different defect (the version would not be in the name at all) and is refused too.

  python3 tools/ci/lint-artifact-names.py            check every config under the tree
  python3 tools/ci/lint-artifact-names.py --self-test the check catches the order it was written for
"""
import glob
import json
import os
import sys

CONFIGS = sorted(set(glob.glob('*/desk-src/package.json') + glob.glob('*-desk-src/package.json')))
BASELINE = 'tools/ci/artifact-names-baseline.txt'


def baseline():
    """The names that were already wrong when this check landed.

    A ratchet, not a waiver: a name in here is reported and not refused, and a name that leaves the baseline
    without being fixed is refused, so the list can only shrink. The seven entries that remain all carry no
    ${version} at all, which is a different defect from the order this check was written for, and each of
    those products publishes a version in its name from somewhere other than this config - so the fix is to
    find that place, not to edit a placeholder that never produced the published name.
    """
    out = set()
    try:
        with open(BASELINE) as f:
            for line in f:
                line = line.strip()
                if line and not line.startswith('#'):
                    out.add(tuple(line.split()[:2]))
    except FileNotFoundError:
        pass
    return out


def names_of(path):
    with open(path) as f:
        d = json.load(f)
    b = d.get('build') or {}
    out = {}
    if b.get('artifactName'):
        out['default'] = b['artifactName']
    for k in ('mac', 'linux', 'win', 'nsis', 'dmg', 'deb', 'appImage'):
        v = b.get(k)
        if isinstance(v, dict) and v.get('artifactName'):
            out[k] = v['artifactName']
    return out


def verdict(name):
    """None when the name is fine, or the reason it is not."""
    if '${version}' not in name:
        return 'the name carries no ${version}, so the artefact does not state its version where a machine reads it'
    if '${arch}' in name and name.index('${version}') > name.index('${arch}'):
        return 'the architecture comes before the version, so a reader that anchors on the product name finds no version'
    return None


def self_test():
    cases = [
        ('FORGE-Linux-${arch}-${version}.${ext}', True, 'the order this check was written for'),
        ('PRISM-macOS-${arch}-${version}.${ext}', True, 'the same order on mac'),
        ('IDENT-Linux-x64.${ext}', True, 'a name with no version at all'),
        ('FORGE-Linux-${version}-${arch}.${ext}', False, 'the settled order'),
        ('CORTEX-macOS-${version}-${arch}.${ext}', False, 'the settled order on mac'),
        ('PRISM-Setup-${version}.${ext}', False, 'a name with no architecture'),
    ]
    bad = 0
    for name, should_fail, why in cases:
        got = verdict(name) is not None
        if got != should_fail:
            print(f'FAIL: {name} ({why}): expected {"refused" if should_fail else "accepted"}, got the opposite')
            bad += 1
        else:
            print(f'  ok  {name}: {"refused" if got else "accepted"} - {why}')
    # THE ZERO-CONFIG CASE, PLANTED. A lint with no configs must refuse, not print 0 and exit 0.
    import io as _io, contextlib as _ctx
    buf = _io.StringIO()
    # main() answers --self-test before it reads its configs, so the flag comes out of argv for this call and
    # goes back afterwards: without that this case calls the self-test it is standing in.
    _argv = sys.argv[:]
    sys.argv = [a for a in sys.argv if a != '--self-test']
    try:
        with _ctx.redirect_stdout(buf):
            zero_rc = main([])
    finally:
        sys.argv = _argv
    zero_text = buf.getvalue()
    if zero_rc == 1 and 'found nothing to check' in zero_text:
        print('PASS: a run that checks no config at all refuses instead of passing on nothing')
    else:
        bad += 1
        print(f'FAIL: a run that checks no config exited {zero_rc} and said {zero_text.strip()[:120]!r}')
    print(f'self-test: {len(cases) - bad} of {len(cases)} cases behave, plus the zero-config refusal')
    return 1 if bad else 0


def main(configs=None):
    # AN ARGUMENT THIS SCRIPT DOES NOT KNOW IS REFUSED, NOT IGNORED. On 2026-12-29 a script that took
    # --self-test quietly ran its live check for --selftest, the spelling used elsewhere in the tree: a
    # misspelling produced a green that read like a passing selftest. Both spellings are accepted here, and
    # any other argument that starts with -- stops the script by name. A positional argument is left alone.
    _unknown = [a for a in sys.argv[1:] if a.startswith('--') and a not in ('--self-test', '--selftest')]
    if _unknown:
        print(f'REFUSED: this script does not take {_unknown[0]!r}. It accepts --self-test (or --selftest), and nothing else.')
        sys.exit(2)
    if '--self-test' in sys.argv or '--selftest' in sys.argv:
        return self_test()
    configs = CONFIGS if configs is None else configs
    bad = 0
    checked = 0
    known = baseline()
    for path in configs:
        try:
            names = names_of(path)
        except Exception as e:
            print(f'COULD-NOT-RUN: {path} could not be read ({e}), so its names were not checked')
            bad += 1
            continue
        for key, name in names.items():
            checked += 1
            why = verdict(name)
            if why:
                if (path, key) in known:
                    print(f'  known {path} {key}: {name} - {why} (in the baseline, not counted as new)')
                    continue
                print(f'FAIL: {path} {key}: {name} - {why}')
                bad += 1
            else:
                print(f'  ok  {path} {key}: {name}')
    print(f'{checked} name(s) in {len(configs)} config(s) checked, {bad} refused, {len(known)} in the baseline')
    # A CHECK THAT FOUND NOTHING TO CHECK HAS NOT PASSED. Measured 2026-12-27: run from a tree where the config
    # list resolved to nothing, this lint printed "0 name(s) in 0 config(s) checked" and exited 0 - a green from a
    # check that never looked at a file. The count is the only thing that tells the two apart, so it is a verdict.
    if checked == 0:
        print(f'FAIL: 0 name(s) in {len(configs)} config(s) checked - a lint that found nothing to check has not passed, and an empty answer is not a value')
        return 1
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
