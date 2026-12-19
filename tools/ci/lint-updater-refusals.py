"""An update check must not call a refusal "offline".

Why: every shipped desktop updater caught its failures and returned one state. A host answering 4xx/5xx -
including a Cloudflare 1027 for an account at its daily ceiling - landed in the same branch as a machine with
no network, so the app told the person it was offline, offered no update, and wrote one line nobody read. Two
days of failed update checks looked exactly like a device that was simply not connected.

The rule: an updater that reads a feed must (1) name a refusal as a refusal carrying its HTTP status, (2) keep
"no network" for network errors only, and (3) retry a refusal rather than remember it. This checks the shape
in the source, because the failure is a shape: the wrong branch is one line, and it compiles.

Usage:
  lint-updater-refusals.py [--self-test] [FILE...]
"""
import glob
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PATTERNS = [
    '*/desk-src/main.js', '*-desk-src/main.js', '*/updater.js', '*-desk-src/updater.js',
    'tools/updater/*.js', '*/src/main/updater.js', '*/AethonUpdate.java', '*/desk-src/updater.cjs',
]
REFUSED = re.compile(r"refused:\s*true|r\.put\(\"refused\"")
STATUS = re.compile(r'status:\s*Number\(st\[1\]\)|r\.put\("status"')
OFFLINE_AFTER_HTTP = re.compile(r'if \(st\)\s*\{[^}]*offline:\s*true')
RETRY = re.compile(r'for \(let i = 1; i <= 3; i\+\+\)|for \(int i = 2; i <= 3')


def check(text):
    bad = []
    if not REFUSED.search(text):
        bad.append('no refusal state: a 4xx/5xx would still be reported as offline')
    if not STATUS.search(text):
        bad.append('the refusal carries no HTTP status, so nothing can say which refusal it was')
    if OFFLINE_AFTER_HTTP.search(text):
        bad.append('an HTTP status still returns offline: true')
    if not RETRY.search(text):
        bad.append('a refusal is not retried, so it is remembered instead of attempted again')
    return bad


def self_test():
    old = """  } catch (e) {
    const msg = String(e && e.message);
    if (/http 404/.test(msg)) return { available: false, noRelease: true };
    return { available: false, offline: true, error: msg };
  }"""
    new = """  } catch (e) {
    const st = /http (\\d{3})/.exec(msg);
    if (st && st[1] === '404') return { available: false, noRelease: true };
    if (st) return { available: false, refused: true, status: Number(st[1]), error: msg };
    return { available: false, offline: true, error: msg };
  }
  async function updateCheck() { for (let i = 1; i <= 3; i++) { } }"""
    ok = True
    if not check(old):
        print('SELF-TEST FAIL: the old shape - every failure reported as offline - passed')
        ok = False
    else:
        print('PASS self-test: the shape that hid two days of refusals is caught: %s' % check(old)[0])
    if check(new):
        print('SELF-TEST FAIL: the fixed shape was reported: %s' % check(new))
        ok = False
    else:
        print('PASS self-test: a refusal with a status and a retry passes')
    return 0 if ok else 1


def main(argv):
    if '--self-test' in argv:
        return self_test()
    files = [a for a in argv if not a.startswith('-')]
    if not files:
        files = sorted({f for p in PATTERNS for f in glob.glob(os.path.join(ROOT, p))})
    findings = 0
    for f in files:
        try:
            text = open(f, encoding='utf-8', errors='replace').read()
        except OSError as e:
            print('COULD-NOT-RUN: %s could not be read (%s)' % (f, e))
            return 3
        # Only a file that DEFINES the check, not one that calls it: cortex/desk-src/main.js calls
        # updater.updateCheck and carries none of the logic, and flagging a caller is a false positive that
        # teaches people to ignore the lint.
        if not re.search(r'function updateCheck|String check\(', text):
            continue
        for why in check(text):
            print('FAIL %s: %s' % (os.path.relpath(f, ROOT), why))
            findings += 1
    if findings:
        print('FAIL: %d updater(s) treat a refusal as offline, or do not retry one' % findings)
        return 1
    print('PASS: every updater names a refusal as a refusal with its status, keeps offline for network errors, '
          'and retries (%d file(s) read)' % len(files))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
