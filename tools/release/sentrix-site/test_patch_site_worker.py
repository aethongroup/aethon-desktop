#!/usr/bin/env python3
"""The site-worker patcher's own test: an anchor that legitimately appears twice is replaced twice, and a run
after that is a no-op, because the patcher writes nothing when it cannot be sure.

Run it with python3, no dependencies. The synthetic script is built from the patcher's own anchor list, so this
test keeps working as entries are added: every anchor must be present for a run to succeed, which is the
patcher's contract.
"""
import importlib.util
import os
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
PATCHER = os.path.join(HERE, 'patch-site-worker.py')

spec = importlib.util.spec_from_file_location('patch_site_worker', PATCHER)
patcher = importlib.util.module_from_spec(spec)
spec.loader.exec_module(patcher)

CORTEX = next(e for e in patcher.PATCHES if 'cortex' in e[1])
assert len(CORTEX) == 5 and CORTEX[4] is True, 'the CORTEX entry must carry the all-copies flag'
assert 'omniverse-6av' in CORTEX[1] and 'cortex-datum' in CORTEX[2], 'the CORTEX entry must move the tile'

failures = 0


def check(name, cond, detail=''):
    global failures
    print(('ok   ' if cond else 'FAIL ') + name + ((' - ' + detail) if not cond and detail else ''))
    if not cond:
        failures += 1


def write(text):
    fd, path = tempfile.mkstemp(suffix='.mjs')
    os.close(fd)
    with open(path, 'w', encoding='utf-8') as f:
        f.write(text)
    return path


def run(src, dst):
    r = subprocess.run([sys.executable, PATCHER, src, dst], capture_output=True, text=True)
    return r.returncode, r.stdout + r.stderr


base = ''.join(entry[1] for entry in patcher.PATCHES if entry is not CORTEX)

# 1. two byte-identical copies of the program directory, as the bundle has them: both are replaced
src = write(base + CORTEX[1] + CORTEX[1])
rc, out = run(src, src + '.out')
patched = open(src + '.out', encoding='utf-8').read() if os.path.exists(src + '.out') else ''
check('two copies: exit 0', rc == 0, out)
check('two copies: no dead address survives', 'omniverse-6av' not in patched)
check('two copies: both copies now name cortex-datum', patched.count('cortex-datum.pages.dev') == 2,
      str(patched.count('cortex-datum.pages.dev')))
check('two copies: the count is reported', '(2 copies)' in out, out)

# 2. a second run on the patched output writes the same bytes and says so
rc2, out2 = run(src + '.out', src + '.out2')
check('second run: exit 0', rc2 == 0, out2)
check('second run: already applied', 'already applied' in out2, out2)
check('second run: bytes unchanged', open(src + '.out2', encoding='utf-8').read() == patched)

# 3. one copy still works, because the live bundle may carry only one
one = write(base + CORTEX[1])
rc3, out3 = run(one, one + '.out')
check('one copy: exit 0 and replaced once',
      rc3 == 0 and open(one + '.out', encoding='utf-8').read().count('cortex-datum.pages.dev') == 1, out3)

# 4. a missing anchor is refused and nothing is written
gone = write(base)
rc4, out4 = run(gone, gone + '.out')
check('missing anchor: exit 2 and no output file', rc4 == 2 and not os.path.exists(gone + '.out'), out4)

# 5. an anchor repeated where the entry does not allow it is still refused
dup = write(''.join(e[1] + (e[1] if e is not CORTEX and len(e) < 5 else '') for e in patcher.PATCHES))
rc5, out5 = run(dup, dup + '.out')
check('duplicated anchor without the flag: exit 3 and no output file',
      rc5 == 3 and not os.path.exists(dup + '.out'), out5)

print('site-worker patcher tests: ' + ('PASS' if failures == 0 else '%d FAILED' % failures))
sys.exit(1 if failures else 0)
