#!/usr/bin/env python3
"""Which products have a device gate, derived from the workflows that write markers.

promote-release.sh writes one of three sentences into a release body: the gate passed on these bytes, this product has
no device gate, or this product has a gate and it did not report. Which one is true is not a matter of memory. It was:
the table of products was hand-typed, and on 2027-01-02 it listed lucid only while nur-android-device.yml had been
calling record-device-gate.sh since the marker step landed - so NUR 1.0.24 published saying it had no device gate,
about a product whose gate had measured it that morning. A record that asserts something nobody measured is the same
defect whether a person or a script writes it.

So: a workflow that calls record-device-gate.sh is a product with a gate. That set comes from the tree. The table says
which of those products must PASS before publishing; this refuses a table that lists a product no workflow gates,
because such a product would refuse every release it has.

usage: check-gate-table.py [--json] [ROOT]      (ROOT defaults to two levels above this script)
exit 0  every listed product has a workflow that writes markers
exit 1  a disagreement, printed with the workflow or the product that causes it
exit 3  the workflows could not be read, so nothing was established either way
"""
import json
import os
import re
import sys

WRITER = 'record-device-gate.sh'
HERE = os.path.dirname(os.path.abspath(__file__))


def main(argv):
    as_json = '--json' in argv
    rest = [a for a in argv[1:] if a != '--json']
    root = rest[0] if rest else os.path.abspath(os.path.join(HERE, '..', '..'))
    wf_dir = os.path.join(root, '.github', 'workflows')
    table_path = os.path.join(HERE, 'device-gate-products.json')
    if not os.path.isdir(wf_dir):
        return say(as_json, 3, 'COULD-NOT-RUN: no %s, so which products have a device gate was not established' % wf_dir)
    try:
        listed = json.load(open(table_path, encoding='utf-8')).get('products', [])
    except Exception as exc:
        return say(as_json, 3, 'COULD-NOT-RUN: %s could not be read (%s)' % (table_path, exc))

    gated = {}
    for name in sorted(os.listdir(wf_dir)):
        if not name.endswith(('.yml', '.yaml')) or name.startswith('retired-'):
            continue
        try:
            text = open(os.path.join(wf_dir, name), encoding='utf-8', errors='replace').read()
        except Exception as exc:
            return say(as_json, 3, 'COULD-NOT-RUN: %s could not be read (%s)' % (name, exc))
        if WRITER not in text:
            continue
        m = re.match(r'([a-z0-9]+)-', name)
        if not m:
            return say(as_json, 1, 'REFUSING: .github/workflows/%s calls %s but its product cannot be read from its name,'
                                   ' so whether that product has a gate was not established' % (name, WRITER))
        gated.setdefault(m.group(1), []).append(name)

    bad = 0
    lines = []
    for product, files in sorted(gated.items()):
        if product in listed:
            lines.append('ok   %-10s writes markers in %s, and must pass before publishing' % (product, ', '.join(files)))
        else:
            lines.append('ok   %-10s writes markers in %s, and publishes without a required verdict - its body must say'
                         ' the gate exists and did not report' % (product, ', '.join(files)))
    for product in sorted(set(listed) - set(gated)):
        lines.append('FAIL %-10s is listed as required, and no workflow in this repository writes a marker for it -'
                     ' such a product would refuse every release it has' % product)
        bad += 1
    if bad:
        lines.append('gate table: %d disagreement(s) between device-gate-products.json and the workflows that write markers' % bad)
        return say(as_json, 1, '\n'.join(lines), {'gated': gated, 'listed': listed, 'disagreements': bad})
    lines.append('gate table: %d product(s) with a gate (%s), %d required to pass before publishing (%s)'
                 % (len(gated), ', '.join(sorted(gated)) or 'none', len(listed), ', '.join(sorted(listed)) or 'none'))
    return say(as_json, 0, '\n'.join(lines), {'gated': gated, 'listed': listed, 'disagreements': 0})


def say(as_json, code, text, payload=None):
    if as_json and payload is not None:
        print(json.dumps(payload))
    else:
        print(text)
    return code


if __name__ == '__main__':
    sys.exit(main(sys.argv))
