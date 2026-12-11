"""Run the workflow generators and read back what they write.

A generator is a script that emits workflows: tools/mkdesk.py writes the LUCID desktop build files, and
the files do not exist in the tree until someone runs it. A lint that reads only committed workflows reads
yesterday's mistake and misses every product that generator has not emitted yet - and a defect in a
generator is every workflow that will ever come out of it. tools/mkdesk.py emitted a cut whose linux and
win legs both created lucid-desktop-v<VERSION>, and whose checkout took the branch instead of the sha the
run names; both were in the generator, not in any file the sweeps were reading.

GENERATORS holds one entry per generator: the path, the argv that makes it emit, and the directory it
writes into. A generator that cannot be run, or that emits nothing, is an error and not an empty list:
silence from a generator is blindness, and a check that cannot see is not a pass.

    from generator_output import GENERATORS, generator_output
    files, error = generator_output(ROOT)     # files: [(name, text)], error: str or None
"""
import os
import subprocess
import sys
import tempfile

GENERATORS = [
    ('tools/mkdesk.py', ['9.9.9', '999999', 'main', 'aethon/aethon-desktop'], '.github/workflows'),
]


def generator_output(root, generators=None):
    """(files, error). files is [(name, text)] for every workflow each generator writes."""
    out = []
    for rel, argv, subdir in (generators if generators is not None else GENERATORS):
        script = os.path.join(root, rel)
        if not os.path.exists(script):
            return [], '%s is listed as a workflow generator but is not in the tree' % rel
        with tempfile.TemporaryDirectory() as tmp:
            os.makedirs(os.path.join(tmp, subdir), exist_ok=True)
            try:
                r = subprocess.run([sys.executable, script] + argv, cwd=tmp,
                                   capture_output=True, text=True, timeout=120)
            except (OSError, subprocess.SubprocessError) as e:
                return [], '%s could not be run (%s)' % (rel, e.__class__.__name__)
            if r.returncode != 0:
                last = (r.stderr or r.stdout).strip().split('\n')[-1][:160]
                return [], '%s exited %d, so what it would emit is unknown :: %s' % (rel, r.returncode, last)
            wrote = [w for w in sorted(os.listdir(os.path.join(tmp, subdir))) if w.endswith(('.yml', '.yaml'))]
            if not wrote:
                return [], '%s emitted no workflow, so the check on its output proves nothing' % rel
            for w in wrote:
                with open(os.path.join(tmp, subdir, w), encoding='utf-8', errors='replace') as fh:
                    out.append(('%s -> %s' % (rel, w), fh.read()))
    return out, None
