#!/usr/bin/env python3
"""Every fetcher that reaches the Worker names itself.

WHY THIS EXISTS. Measured 2026-12-24 on the Worker host: after a Cloudflare address, the second largest
bucket was "node" - about 350 requests per runner IP across 310 distinct IPs - and "curl/x.y" was the third.
Neither names a script, so an hour of traffic could not be attributed to the check that caused it, and the
same reading tomorrow would have the same blind spot. Five files were found by hand and named. A hand sweep
does not stay done; this is the rule that keeps it done.

THE TWO EXEMPTIONS, and why they are exemptions rather than laziness:

  * A file that only MENTIONS the host - in a comment, a doc string, a default constant, an error message -
    is not a fetcher. Most of the 88 files under tools/ that name a workers.dev host are this, and flagging
    them would teach everyone to ignore the rule.
  * A PYTHON fetcher is exempt because it does not arrive anonymously: urllib names itself Python-urllib/x.y,
    which is its own bucket in the request table. It is still a bucket rather than a script, so naming those
    is worth doing, but it is a different fix and this lint would be wrong to claim it.

A shell script counts as a fetcher when it runs curl; a JavaScript file when it calls fetch(. The marker for
"it names itself" is the header the request actually carries: user-agent for fetch, -A / --user-agent for curl.

Run it with --self-test first. The fixtures under tools/ci/fixtures/worker-fetchers are the rule's own proof:
one planted file fetches and sets nothing, and the self-test fails if this scanner cannot see it. A rule that
cannot fail is a sentence, not a rule.
"""
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
FIXTURES = os.path.join(HERE, 'fixtures', 'worker-fetchers')
SCAN_ROOT = os.path.join(ROOT, 'tools')
WORKFLOW_ROOT = os.path.join(ROOT, '.github', 'workflows')
SKIP_DIRS = {'node_modules', '.git'}
HOST = 'workers.dev'


WORKER_URL = re.compile(r'https?://[^\s\'"`]*workers\.dev')
ASSIGN = re.compile(r'(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*[\'"`]?(https?://[^\s\'"`]*workers\.dev)')
SH_ASSIGN = re.compile(r'^\s*(?:export\s+)?([A-Za-z_][\w]*)=(\S*workers\.dev\S*)', re.M)


def worker_names(text):
    """The names in this file that hold a Worker address, so a fetch through one of them is a fetch of it."""
    names = set()
    for m in ASSIGN.finditer(text):
        names.add(m.group(1))
    for m in SH_ASSIGN.finditer(text):
        names.add(m.group(1))
    return names


def reaches_worker(line, names):
    if WORKER_URL.search(line):
        return True
    return any(re.search(r'(?<![\w$])' + re.escape(n) + r'(?![\w])', line) for n in names)


def fetch_lines(path, text):
    """The lines in this file that actually ask the Worker, by language.

    Two things are deliberately not a fetch of the Worker: a comment that talks about curl, and a line that
    asks some other host. Both were false positives on the first run of this rule - edge-traffic.mjs reads the
    Cloudflare API and mentions the Worker only in prose, and lane-url.sh explains a mistake in a comment.
    """
    names = worker_names(text)
    out = []
    for ln in text.splitlines():
        stripped = ln.strip()
        if stripped.startswith('#') or stripped.startswith('//') or stripped.startswith('*'):
            continue
        if path.endswith(('.yml', '.yaml')):
            # A workflow asks the Worker with an inline curl, and those calls send curl/x.y - the third
            # largest bucket on the host. Same rule, same marker (-A), different file type.
            if not re.search(r'\bcurl\b', ln):
                continue
        elif path.endswith('.sh'):
            if not re.search(r'\bcurl\b', ln):
                continue
        elif 'fetch(' not in ln:
            continue
        if reaches_worker(ln, names):
            out.append(ln)
    return out


def names_itself(path, text):
    if path.endswith(('.sh', '.yml', '.yaml')):
        return bool(re.search(r'(?:^|\s)(?:-A\s|--user-agent\s)', text))
    return bool(re.search(r'user-agent', text, re.I))


def scan(root):
    """Every file under root that names the Worker and fetches without naming itself.

    Returns (checked, violations). checked counts the files this rule actually judged, so a scanner that
    looked at nothing cannot pass for a clean tree.
    """
    checked = 0
    violations = []
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS and not d.startswith('.')]
        for fn in filenames:
            path = os.path.join(dirpath, fn)
            rel = os.path.relpath(path, ROOT) if root in (SCAN_ROOT, WORKFLOW_ROOT) else os.path.relpath(path, FIXTURES)
            if path.endswith('.py'):
                continue  # exempt: urllib names itself
            if not path.endswith(('.mjs', '.js', '.sh', '.yml', '.yaml')):
                continue
            try:
                text = open(path, encoding='utf-8', errors='replace').read()
            except OSError:
                continue
            if HOST not in text:
                continue  # exempt: a mention is not a fetcher
            if root == SCAN_ROOT and os.sep + 'fixtures' + os.sep in path + os.sep:
                continue  # exempt: fixtures are other rules' inputs, not the tree's fetchers
            fetches = fetch_lines(path, text)
            if not fetches:
                continue  # exempt: names the host, asks nobody
            checked += 1
            if not names_itself(path, text):
                violations.append((rel, fetches[0].strip()[:120]))
    return checked, violations


def self_test():
    expectations = {
        'unnamed-fetch.mjs': 'violation',
        'named-fetch.mjs': 'clean',
        'mention-only.mjs': 'clean',
        'unnamed-curl.sh': 'violation',
        'named-curl.sh': 'clean',
        'python-fetcher.py': 'clean',
        'unnamed-curl-workflow.yml': 'violation',
        'named-curl-workflow.yml': 'clean',
    }
    failures = 0
    checked, violations = scan(FIXTURES)
    found = {rel for rel, _ in violations}
    for name, want in expectations.items():
        got = 'violation' if name in found else 'clean'
        if got == want:
            print('PASS self-test: %s -> %s' % (name, got))
        else:
            failures += 1
            print('FAIL self-test: %s -> %s (wanted %s)' % (name, got, want))
    # The must-fail property: if the planted unnamed fetchers were not caught, every PASS above is worthless.
    if len(found) >= 1 and 'unnamed-fetch.mjs' in found and 'unnamed-curl.sh' in found:
        print('PASS self-test: the planted unnamed fetchers are caught')
    else:
        failures += 1
        print('FAIL self-test: the planted unnamed fetchers were not caught - this rule cannot fail, so it proves nothing')
    if checked >= 4:
        print('PASS self-test: %d fixture files were judged, so a pass is not a scan that looked at nothing' % checked)
    else:
        failures += 1
        print('FAIL self-test: only %d fixture files with a fetch were judged' % checked)
    return 0 if failures == 0 else 1


def main():
    if '--self-test' in sys.argv:
        return self_test()
    checked, violations = scan(SCAN_ROOT)
    wchecked, wviolations = scan(WORKFLOW_ROOT)
    checked += wchecked
    violations += wviolations
    if not checked:
        print('COULD-NOT-RUN: no file under tools/ names a workers.dev host and fetches, so this rule judged nothing')
        return 3
    for rel, line in violations:
        print('UNNAMED FETCH: %s - it reaches the Worker with no user agent, so the request table can only call it "node" or "curl/x.y": %s' % (rel, line))
    if violations:
        print('\n%d of %d fetchers that reach the Worker do not name themselves.' % (len(violations), checked))
        print('Name the request with the check\'s own name, the way check-apk-pointer.mjs does: a header in fetch, -A in curl.')
        return 1
    print('%d fetchers that reach the Worker name themselves' % checked)
    return 0


if __name__ == '__main__':
    sys.exit(main())
