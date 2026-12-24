#!/usr/bin/env python3
"""Contract 17: the evidence directory is uploaded whatever happened, including on a failed boot.

Why this exists. Four dispatches died on the KVM rule with no gate output at all, and the evidence uploader
then had nothing to find - which reads as "the gate produced no evidence" rather than "the host never booted".
An upload step that runs only on success is an upload step that is missing exactly when it is needed, and the
run that needed it looked like a gate with nothing to say.

What this reads: the workflow that drives the gate, and the upload step inside it. The step must
  - be an actions/upload-artifact step,
  - carry `if: always()` (or `if: ${{ always() }}`), and
  - upload the evidence directory the gate writes into (ev-*/, or a path that names ev/).
A workflow whose upload step is conditioned on success, or has no upload step at all, is refused and the step
is named by its heading. A workflow file that is not there is COULD-NOT-RUN (3): this is a check about the
file, and a missing file is not a compliant one.
"""
import re
import sys

UPLOAD = 'actions/upload-artifact'
ALWAYS = re.compile(r'^\s*if:\s*\$?\{?\{?\s*always\(\)')


def steps(text):
    """Every step in the workflow as (heading, list of lines), by its `- name:` or `- uses:` line."""
    out = []
    current = None
    for line in text.splitlines():
        if re.match(r'^\s*-\s+(name|uses):', line):
            if current:
                out.append(current)
            current = [line]
        elif current is not None:
            current.append(line)
    if current:
        out.append(current)
    return out


def check(path):
    try:
        with open(path, encoding='utf-8', errors='replace') as fh:
            text = fh.read()
    except OSError as exc:
        print('COULD-NOT-RUN: the workflow %s could not be read (%s), so the evidence upload was not looked at'
              % (path, exc))
        return 3
    uploads = [s for s in steps(text) if any(UPLOAD in line for line in s)]
    if not uploads:
        print('FAIL: %s has no %s step, so a run that dies before its last check leaves nothing behind'
              % (path, UPLOAD))
        return 1
    bad = 0
    for step in uploads:
        heading = step[0].strip().lstrip('- ').strip()
        body = '\n'.join(step)
        if not any(ALWAYS.match(line) for line in step):
            print('FAIL: the upload step "%s" in %s does not carry `if: always()`, so it does not run when the '
                  'boot or an earlier step fails - which is when the evidence is the only thing left' % (heading, path))
            bad += 1
            continue
        if 'ev-' not in body and 'ev/' not in body:
            print('FAIL: the upload step "%s" in %s does not upload the evidence directory (ev-*/ or ev/), so '
                  'what the gate wrote is not what the run keeps' % (heading, path))
            bad += 1
    if bad:
        print('FAIL: %d upload step(s) in %s do not keep the evidence when the run goes wrong' % (bad, path))
        return 1
    print('%d upload step(s) in %s run with if: always() and carry the evidence directory' % (len(uploads), path))
    return 0


if __name__ == '__main__':
    if len(sys.argv) != 2:
        print('COULD-NOT-RUN: usage: evidence-upload.py <workflow.yml>')
        sys.exit(3)
    sys.exit(check(sys.argv[1]))
