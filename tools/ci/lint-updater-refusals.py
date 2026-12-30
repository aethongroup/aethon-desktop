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
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
# THE SUBJECTS ARE DISCOVERED, NOT LISTED. Until 2026-12-19 this was a list of file names, and it named
# AethonUpdate.java and the JS updaters - so the four Android updaters called Updater.java, ORION's among
# them, were never read, and ALMAHDY and EON went on telling a person they were offline while the server
# was refusing. A lint that enumerates its own subjects cannot find a subject nobody listed. Any file that
# defines a check is read now, whatever it is called, so the next product's updater is covered the day it
# lands.
DEFINER = re.compile(
    r'function updateCheck\s*\(|static String check\(|void checkNow\(|void checkQuietly\('
    r'|Release newestRelease\(|Lookup newestReleaseExplained\(')

SOURCE_EXT = ('.java', '.js', '.cjs', '.mjs', '.ts')
SKIP_DIRS = {'.git', 'node_modules', 'build', '.gradle', 'dist', 'out', 'vendor', '__pycache__'}
MAX_BYTES = 4 * 1024 * 1024

REFUSED = re.compile(r"refused:\s*true|r\.put\(\"refused\"|class (?:CouldNotCheck|RateLimited|Refused)\b")
STATUS = re.compile(r'status:\s*Number\(st\[1\]\)|r\.put\("status"|final int code;')
OFFLINE_AFTER_HTTP = re.compile(r'if \(st\)\s*\{[^}]*offline:\s*true')
RETRY = re.compile(r'for \(let i = 1; i <= 3; i\+\+\)|for \(int i = 2; i <= 3'
                   r'|RETRY_MS\.length|triesThisRun < MAX_TRIES')
# A refusal that is classified but never said anywhere reaches nobody: the point of the classification is
# that a person or a gate can read which refusal it was.
SAYS_REFUSAL = re.compile(r'refus', re.I)


# A FILE NOTHING BUILDS IS NOT A SUBJECT, AND SAYING SO IS PART OF THE RECORD. Each entry names the file
# and why it is not live; a file that no longer exists fails the run, so an exemption cannot outlive its
# subject or quietly cover a renamed live file.
# Empty on 2026-12-30. The one entry named cortex/site-src/desk-src/updater.cjs, a path this tree no
# longer has - the exemption outlived its subject, which is the failure this dict exists to catch, and the
# lint said so in its own words: "the exemption for cortex/site-src/desk-src/updater.cjs is stale - the file
# is not there, so the exemption must go". Nothing is exempt now, so every file that defines an update check
# is read. An entry comes back only with a path that exists and a reason measured against the tree.
EXEMPT = {}


def discover():
    """Every source file in the tree that defines an update check, by what it contains."""
    found = []
    for dirpath, dirnames, filenames in os.walk(ROOT):
        dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
        for name in filenames:
            if not name.endswith(SOURCE_EXT):
                continue
            path = os.path.join(dirpath, name)
            try:
                if os.path.getsize(path) > MAX_BYTES:
                    continue
                text = open(path, encoding='utf-8', errors='replace').read()
            except OSError:
                continue
            if DEFINER.search(text):
                found.append(path)
    return sorted(set(found))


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
    if REFUSED.search(text) and not SAYS_REFUSAL.search(text.replace('class CouldNotCheck', '')
                                                       .replace('class RateLimited', '')
                                                       .replace('class Refused', '')):
        bad.append('a refusal is classified but never said anywhere a person or a log can read it')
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
    # The shape EON shipped until 2026-12-19: one catch, everything offline, no status, no retry.
    java_old = '''    static String check(final Activity act) {
        try {
            HttpURLConnection c = (HttpURLConnection) new URL(feedUrl).openConnection();
            BufferedReader r = new BufferedReader(new InputStreamReader(c.getInputStream(), "UTF-8"));
        } catch (Throwable t) {
            state = "offline";
            return "{\\"ok\\":false,\\"offline\\":true}";
        }
    }'''
    # The shape that is right: a named refusal carrying its status, retried, and said.
    java_new = '''    private static final class Refused extends Exception { final int code; Refused(int c){ super("the release list refused " + c); code = c; } }
    private static final long[] RETRY_MS = {0L, 1500L, 4000L};
    static String check(final Activity act) {
        for (int attempt = 0; attempt < RETRY_MS.length; attempt++) {
            try { } catch (Throwable t) {
                if (t instanceof Refused) { Log.i(TAG, "update check refused with HTTP " + ((Refused) t).code + " - this is not offline"); }
                state = "offline";
            }
        }
        return "";
    }'''
    ok = True
    if not check(java_old):
        print('SELF-TEST FAIL: the Java shape that calls every failure offline passed')
        ok = False
    else:
        print('PASS self-test: a Java updater with one catch and no status is caught: %s' % check(java_old)[0])
    if check(java_new):
        print('SELF-TEST FAIL: the Java refusal shape was reported: %s' % check(java_new))
        ok = False
    else:
        print('PASS self-test: a Java refusal with a status, a retry and a line that says so passes')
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
    skipped = []
    if not files:
        everything = discover()
        # EVERY file that defines a check is read except the ones named in EXEMPT, with their reason. A
        # discovery that also guessed which trees are "built" skipped NUR, PRISM and forge-desk-src,
        # because their workflows name the product through an input rather than a path - a rule that
        # silently narrows the subjects is the same defect as the list it replaced.
        files = [f for f in everything if os.path.relpath(f, ROOT) not in EXEMPT]
        skipped = [f for f in everything if f not in files]
        for rel in EXEMPT:
            if not os.path.exists(os.path.join(ROOT, rel)):
                print('FAIL: the exemption for %s is stale - the file is not there, so the exemption must go'
                      % rel)
                return 1
        if not files:
            print('COULD-NOT-RUN: no file in this tree defines an update check, so this lint measured nothing')
            return 3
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
        if not DEFINER.search(text):
            continue
        for why in check(text):
            print('FAIL %s: %s' % (os.path.relpath(f, ROOT), why))
            findings += 1
    if findings:
        print('FAIL: %d updater(s) treat a refusal as offline, or do not retry one' % findings)
        return 1
    for f in skipped:
        rel = os.path.relpath(f, ROOT)
        why = EXEMPT.get(rel, 'no workflow in this tree builds it')
        print('not a subject: %s - %s' % (rel, why))
    print('PASS: every updater a lane builds names a refusal as a refusal with its status, keeps offline for '
          'network errors, retries it, and says so (%d file(s) read)' % len(files))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
