#!/usr/bin/env python3
"""The same two gate-script rules, over every repository in the org instead of one tree.

tools/ci/lint-shared-gate-scripts.py catches a copy inside this repository. It cannot see the copy that
matters most: aethongroup/datumhq vendored tools/release/assert-pages-api.sh from 8 Dec, before that script
grew a require-binaries prelude, so a runner without curl makes its deploy print "DEPLOY FAILED: /api/report
did not answer as an API" about a deploy that was never tested. A per-repo check would have passed forever.

Two rules, the same two:

  cross-repo-copy     a file in another repository whose name is a shared gate script's. Identical or already
                      drifted, it is a copy, and the fix is to call the shared file.
  absent-tool-exit-N  a gate script whose missing-tool branch exits with anything but 3. A missing binary is
                      could-not-run; exit 1 blames the product and exit 0 claims a pass.

It reads each repository's tree and then only the files it has a reason to read, so a scan is a few dozen
API calls rather than a clone of the org. A repository it cannot read is COULD-NOT-RUN naming it, never a
quiet skip: the whole point is that a copy in a repository nobody looked at is invisible.

    GH_TOKEN=... python3 tools/ci/org-gate-scripts.py
    GH_TOKEN=... python3 tools/ci/org-gate-scripts.py --repo aethongroup/datumhq
    python3 tools/ci/org-gate-scripts.py --self-test
"""
import hashlib
import json
import os
import re
import subprocess
import sys

ORG = 'aethongroup'
CANON = 'aethongroup/aethon-desktop'
# Copies whose bytes match the canonical file exactly. Kept out of findings on purpose and printed on
# every run, so a mirror that is real is visible rather than merely unpunished.
NOTES = []
SHARED_DIRS = ('tools/ci/', 'tools/release/', 'gate-common/')
SHARED_EXT = ('.sh', '.py', '.mjs')
EXT = SHARED_EXT
# Helpers whose own body ends in exit 3. A guard that calls one is a guard that exits 3, and the
# rule has to know the helper by name or it reads correct code as a guard that carries on. 'cannot' is
# the one in tools/release/emulator-provenance-gate.sh, and leaving it out made a correct guard a finding.
CNR_HELPERS = ('stop', 'not_measured', 'gate_could_not_run', 'could_not_run', 'unmeasured', 'couldnot',
               'harness_missing')
# Helpers that are called rather than named. 'cannot' is an English word as well as a helper name, and a
# guard whose message says "so the feed cannot be read" was skipped as if it had called it - which made
# two real guards vanish from the scan and their baseline entries go stale. A call is || cannot "...".
CNR_CALL_HELPERS = ('cannot',)
GATE_MARKS = ('COULD-NOT-RUN', 'FAIL:', 'GATE:')
# The words a guard uses to say it could not measure. The rule's question is "did this branch refuse to
# answer", not "did it use one spelling": COULD NOT MEASURE and COULD NOT LOOK are written for a person
# reading a log and read better than the token. A phrasing that means something else - "FAIL: no jq",
# which claims a verdict about the thing being gated - is not here, and still reports.
CNR_PHRASES = ('COULD-NOT-RUN', 'COULD NOT MEASURE', 'COULD NOT LOOK', 'CANNOT MEASURE', 'CANNOT LOOK')


def gh(*args):
    out = subprocess.run(['gh', *args], capture_output=True, text=True)
    if out.returncode != 0:
        raise RuntimeError(out.stderr.strip() or 'gh failed')
    return out.stdout


def wanted(name):
    """Whether a repository path is one a rule reads.

    Workflows are here for the release-token rule alone. The first version of that rule was dead in the org
    scan: the file selection kept tools/ and gate-common/ only, so no workflow path ever reached it and 30
    repositories reported zero - which is also what a clean org reports. It has to be one function, called by
    the real tree reader and by the fixture, or the fixture passes while the real path filters the file out.
    """
    if name.startswith(('.github/workflows/',)) and name.endswith(('.yml', '.yaml')):
        return True
    return name.startswith(('tools/', 'gate-common/')) and name.endswith(EXT)


class Api:
    """The real thing: gh for the repo list, one tarball per repository for its files.

    A tree call plus a contents call per file was 100+ requests for this repository alone. One archive per
    repository is one request, and the files the rules need are all under tools/ or gate-common/.
    """

    def repos(self):
        return [r['nameWithOwner'] for r in json.loads(
            gh('repo', 'list', ORG, '--limit', '200', '--json', 'nameWithOwner'))]

    def files(self, repo):
        import tarfile
        import tempfile
        # The token goes in a curl config file, not argv: a failed curl prints its argv, and that printed a
        # token into the log the first time this ran.
        fd, path = tempfile.mkstemp(suffix='.tgz')
        cfg = path + '.curl'
        with open(os.open(cfg, os.O_WRONLY | os.O_CREAT, 0o600), 'w') as fh:
            fh.write('header = "Authorization: token %s"\n' % os.environ['GH_TOKEN'])
        try:
            url = 'https://api.github.com/repos/%s/tarball' % repo
            out_run = subprocess.run(['curl', '-sSfL', '-K', cfg, url, '-o', path], capture_output=True)
            if out_run.returncode != 0:
                if gh('api', 'repos/%s' % repo, '--jq', '.size').strip() == '0':
                    return {}          # an empty repository has no gate scripts; that is a measurement
                raise RuntimeError('tarball fetch failed (curl %d) for %s' % (out_run.returncode, url))
            out = {}
            with tarfile.open(path) as tar:
                for m in tar.getmembers():
                    if not m.isfile():
                        continue
                    name = m.name.split('/', 1)[-1]
                    if not wanted(name):
                        continue
                    out[name] = tar.extractfile(m).read().decode('utf-8', 'replace')
            return out
        finally:
            for f in (path, cfg):
                if os.path.exists(f):
                    os.unlink(f)


class Fixture:
    """A fake org, so the rules are proved without a network."""

    def __init__(self, repos):
        self.data = repos

    def repos(self):
        return sorted(self.data)

    def files(self, repo):
        return {k: v for k, v in self.data[repo].items() if wanted(k)}


def canonical_basenames(tree):
    out = {}
    for p in tree:
        if p.startswith(SHARED_DIRS) and p.endswith(SHARED_EXT):
            out.setdefault(p.rsplit('/', 1)[-1], p)
    return out


def absent_tool(path, text):
    """A missing-tool branch that does not end in exit 3, in a script that prints verdicts."""
    found = []
    if not path.endswith('.sh') or not any(m in text for m in GATE_MARKS):
        return found
    lines = text.split('\n')
    for n, line in enumerate(lines, 1):
        s = line.strip().rstrip('\\').strip()
        if s.startswith('#'):
            continue
        if 'require-binaries.sh' in s:
            continue
        elif not re.search(r'command -v [^|]*', s):
            continue
        # A command -v inside a message is not a guard. build-lucid-desktop-linux.sh prints "$_WM is
        # installed at $(command -v "$_WM")" in its could-not-measure line, and the rule read that
        # sentence as a missing-tool branch. Two shapes: the line is an echo/printf, or the call sits in
        # a command substitution. A real guard never looks like either.
        if re.match(r'(echo|printf)\b', s) or re.search(r'\$\(\s*command -v', s):
            continue
        if not re.search(r'no\s+\w|not (found|installed)|missing|cannot measure|could not', s, re.I):
            continue
        window = ' '.join([s] + [x.strip().rstrip('\\').strip() for x in lines[n:n + 3]])
        if any(re.search(r'\b%s\b' % h, window) for h in CNR_HELPERS):
            continue
        if any(re.search(r'\|\|\s*%s\b' % h, window) for h in CNR_CALL_HELPERS):
            continue
        if re.search(r'return\s+(3|"?\$\{?GATE_COULD_NOT_RUN)', window):
            continue
        if any(ph in window for ph in CNR_PHRASES):
            continue
        ex = re.search(r'exit\s+(\d+)', window)
        found.append({'repo': None, 'path': path, 'line': n,
                      'rule': 'absent-tool-no-exit' if ex is None else 'absent-tool-exit-' + ex.group(1),
                      'text': s[:180]})
    return found



# The third rule, and the one that made this file necessary in the other direction: a release write on the
# default token. gh release create asks whether the release already exists before it creates anything, and
# github.token is refused on that read, so the command stops before creating and the red reads like a publish
# failure when it is a token-scope failure. Three lanes lost a run to it on 11 December. This repository's lint
# reads its own tree; a release that moves to its own repository would leave the rule behind, which is the
# direction the fleet is going.
WRITE_CALL = re.compile(r'gh release (create|upload|edit|delete)|gh api[^\n]*releases[^\n]*(--method\s+(POST|PATCH|PUT|DELETE)|-X\s*(POST|PATCH|PUT|DELETE))', re.I)
DEFAULT_TOKEN = re.compile(r'\$\{\{\s*(github\.token|secrets\.GITHUB_TOKEN)\s*\}\}')


def _release_guard_marker():
    """The exemption marker, from the lint that owns it rather than a second copy of the string.

    Two implementations of one rule that disagree is worse than one, because each can be cited to prove the other
    wrong. Measured 2026-12-13: this scan reported almahdy-android.yml's publish job as a release write while
    tools/ci/lint-release-guard.py reported nothing for the same file - the job carries `# release-guard-ok:` on the
    token line with its reason, and only the local lint knew about the marker. One of the two readers was wrong about
    the same file, and it was this one.
    """
    import importlib.util
    import pathlib
    p = pathlib.Path(__file__).with_name('lint-release-guard.py')
    spec = importlib.util.spec_from_file_location('lint_release_guard', p)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod.EXEMPT


EXEMPT = _release_guard_marker()


def token_writes(path, text):
    """Release-writing jobs in a workflow that use the default token."""
    found = []
    if not path.endswith(('.yml', '.yaml')) or '.github/workflows/' not in path:
        return found
    m = re.search(r'^jobs:\s*$', text, re.M)
    if not m:
        return found
    body = text[m.end():]
    starts = [(mm.start(), mm.group(1)) for mm in re.finditer(r'^  ([A-Za-z0-9_-]+):\s*$', body, re.M)]
    for i, (pos, name) in enumerate(starts):
        end = starts[i + 1][0] if i + 1 < len(starts) else len(body)
        job = body[pos:end]
        if not WRITE_CALL.search(job):
            continue
        job_lines = job.split('\n')
        for n, line in enumerate(job_lines, 1):
            t = DEFAULT_TOKEN.search(line)
            if not t:
                continue
            # The marker, checked the way lint-release-guard.py checks it: on the line, or within the three above it.
            # A job that holds the default token without writing a release says so there, with its reason, and this
            # scan has to read the same sentence the local lint reads or the two disagree about the same file.
            if EXEMPT in '\n'.join(job_lines[max(0, n - 4):n]):
                break
            found.append({'repo': None, 'path': path, 'line': n,
                          'rule': 'release-write-on-default-token',
                          'text': 'job %s writes a release with %s' % (name, t.group(1))})
            break
    return found

def scan(api, only=None):
    findings, unreadable, scanned = [], [], 0
    try:
        canon_files = api.files(CANON)
        canon = canonical_basenames(canon_files)
    except Exception as e:
        raise SystemExit('COULD-NOT-RUN: %s could not be read, so there is no canonical set: %s' % (CANON, e))
    repos = api.repos() if not only else [only]
    for repo in repos:
        try:
            files = api.files(repo)
        except Exception as e:
            unreadable.append('%s: %s' % (repo, e))
            continue
        scanned += 1
        for path, text in sorted(files.items()):
            base = path.rsplit('/', 1)[-1]
            if base in canon and repo != CANON:
                # A copy is judged by its bytes, not by its existence. Two carriers agreeing with each other
                # proves nothing - both can hold the same stale row - so the comparison is against the
                # canonical file's own digest: a copy whose digest matches is a verified mirror and is
                # reported as a note; a copy whose digest differs has drifted and is the finding, naming
                # both digests so the drift is visible without opening either file.
                # The canonical repository's own bytes. This read `files.get(canon[base])` - the CURRENT
                # repository's files - so every copy was compared with itself and reported as identical
                # whatever it said. A comparison against the wrong side of the pair always agrees.
                canon_text = canon_files.get(canon[base])
                same = text == canon_text
                if same:
                    NOTES.append('%s %s mirrors %s byte for byte (sha256 %s)' % (repo, path, canon[base], hashlib.sha256(text.encode()).hexdigest()[:16]))
                else:
                    findings.append({'repo': repo, 'path': path, 'line': 0, 'rule': 'cross-repo-copy',
                                     'text': 'a copy of %s that has drifted: sha256 %s here, %s there' % (
                                         canon[base],
                                         hashlib.sha256(text.encode()).hexdigest()[:16],
                                         hashlib.sha256((canon_text or '').encode()).hexdigest()[:16])})
            for f in absent_tool(path, text) + token_writes(path, text):
                f['repo'] = repo
                findings.append(f)
    return findings, unreadable, scanned


def report(findings, unreadable, scanned):
    for n in NOTES:
        print('note             %s' % n)
    for f in findings:
        print('%-16s %s/%s:%s  %s' % (f['rule'], f['repo'], f['path'], f['line'], f['text']))
    for u in unreadable:
        print('COULD-NOT-RUN: %s' % u)
    print('')
    print('scanned %d repository(ies): %d finding(s), %d unreadable' % (scanned, len(findings), len(unreadable)))
    if unreadable:
        return 3
    return 1 if findings else 0


def self_test():
    canon_gate = '#!/bin/sh\nbash tools/ci/require-binaries.sh --no-install curl || { echo "FAIL: no curl"; exit 3; }\n'
    org = {
        CANON: {'tools/release/assert-pages-api.sh': canon_gate, 'tools/ci/require-binaries.sh': '#!/bin/sh\nexit 3\n'},
        'aethongroup/clean': {'tools/deploy.sh': '#!/bin/sh\necho "GATE: ok"\n'},
        'aethongroup/copied': {'tools/release/assert-pages-api.sh': '#!/bin/sh\nset -eu\ncurl "$1"\n'},
        # The same file, byte for byte, in a second repository: a verified mirror, not a finding.
        'aethongroup/mirrored': {'tools/release/assert-pages-api.sh': canon_gate},
        'aethongroup/exit1': {'tools/gate.sh': '#!/bin/sh\ncommand -v magick >/dev/null || { echo "FAIL: no ImageMagick"; exit 1; }\n'},
        'aethongroup/exit3': {'tools/gate.sh': '#!/bin/sh\ncommand -v magick >/dev/null || { echo "COULD-NOT-RUN: no ImageMagick"; exit 3; }\n'},
        # A guard that exits 3 by calling a helper is a guard that exits 3. Until 'cannot' was in
        # CNR_HELPERS this was reported as absent-tool-no-exit.
        'aethongroup/cannothelper': {'tools/gate.sh': '#!/bin/sh\ncannot() { echo "CANNOT MEASURE: $*"; exit 3; }\ncommand -v gh >/dev/null 2>&1 || cannot "gh is not on this machine"\n'},
        # A command -v inside a message is prose, not a guard: this is the line from
        # build-lucid-desktop-linux.sh that the rule used to report.
        'aethongroup/inmessage': {'tools/gate.sh': '#!/bin/sh\n_WM=openbox\necho "COULD NOT MEASURE: $_WM is installed at $(command -v "$_WM") but no window manager is running"\nexit 3\n'},
        # Each accepted phrasing, and the one that must still report: a guard that exits 3 but claims a
        # verdict ("FAIL: no jq") instead of an inability is the shape this rule exists to catch.
        'aethongroup/phrase-measure': {'tools/gate.sh': '#!/bin/sh\ncommand -v jq >/dev/null 2>&1 || { echo "COULD NOT MEASURE: no jq here"; exit 3; }\n'},
        'aethongroup/phrase-look': {'tools/gate.sh': '#!/bin/sh\ncommand -v gh >/dev/null 2>&1 || { echo "COULD NOT LOOK: no gh here"; exit 3; }\n'},
        'aethongroup/phrase-cannot': {'tools/gate.sh': '#!/bin/sh\ncommand -v python3 >/dev/null 2>&1 || { echo "CANNOT MEASURE: python3 is not on this machine"; exit 3; }\n'},
        'aethongroup/phrase-verdict': {'tools/gate.sh': '#!/bin/sh\ncommand -v jq >/dev/null 2>&1 || { echo "FAIL: no jq, so the gate did not pass"; exit 3; }\n'},
    }
    findings, unreadable, scanned = scan(Fixture(org))
    got = sorted((f['repo'].split('/')[-1], f['rule']) for f in findings)
    want = [('copied', 'cross-repo-copy'), ('exit1', 'absent-tool-exit-1'), ('phrase-verdict', 'absent-tool-exit-3')]
    # 'mirrored' is deliberately absent from want: an identical copy is a verified mirror, and only a
    # copy whose digest differs is a finding.
    ok = got == want and not unreadable and scanned == len(org)
    print('  planted org  %s  %s' % (got, 'ok' if ok else 'FAILED (wanted %s)' % want))
    # THE KEY. The same defect re-spelled and re-labelled is the same debt, and a baseline that reads it as
    # new churns every time a lane renames a job or writes the token the other way round. On 2026-12-15 one
    # release-write finding arrived four times as four keys for that reason, and a frozen entry for it read
    # as fixed while its twin read as new.
    a = {'repo': 'aethongroup/x', 'rule': 'release-write-on-default-token',
         'path': '.github/workflows/y.yml', 'line': 10,
         'text': 'job publish writes a release with secrets.GITHUB_TOKEN'}
    b = dict(a, line=99, text='job finalize writes a release with github.token')
    c = dict(a, path='.github/workflows/z.yml')
    key_ok = (key(a) == key(b)) and (key(a) != key(c))
    print('  baseline key  %s  %s' % ('re-spelled and re-labelled is one key, a different file is two',
                                      'ok' if key_ok else 'FAILED'))
    # And an entry written with the old four-field key still reads as the same debt.
    legacy_ok = frozen_key('aethongroup/x|release-write-on-default-token|.github/workflows/y.yml|'
                           'job publish writes a release with secrets.GITHUB_TOKEN') == key(a)
    print('  legacy entry  %s  %s' % ('a frozen line from before this change still matches',
                                      'ok' if legacy_ok else 'FAILED'))
    ok = ok and key_ok and legacy_ok
    print('')
    # The third rule, both directions: a release write on the default token is found, and the same write on
    # RELEASE_TOKEN is not, so the rule cannot be satisfied by flagging every workflow that mentions a release.
    wf_bad = ('jobs:\n  pub:\n    steps:\n      - run: gh release create "$T"\n        env:\n'
              '          GH_TOKEN: ${{ github.token }}\n')
    wf_good = ('jobs:\n  pub:\n    steps:\n      - run: gh release create "$T"\n        env:\n'
               '          GH_TOKEN: ${{ secrets.RELEASE_TOKEN }}\n')
    if len(token_writes('.github/workflows/x.yml', wf_bad)) != 1:
        print('  planted token  expected 1 finding, got 0'); ok = False
    if token_writes('.github/workflows/x.yml', wf_good):
        print('  planted token  the good shape was flagged'); ok = False
    if token_writes('tools/release/x.sh', wf_bad):
        print('  planted token  a shell script was read as a workflow'); ok = False
    # The marker, which the local lint honours and this scan did not: the same job, excused in place with a reason.
    # Without this case the two readers disagree and each can be cited to prove the other wrong.
    wf_excused = ('jobs:\n  pub:\n    steps:\n      - run: gh release create "$T"\n        env:\n'
                  '          GH_TOKEN: ${{ github.token }}   # release-guard-ok: dispatches a rebuild, writes no release\n')
    if token_writes('.github/workflows/x.yml', wf_excused):
        print('  planted token  the release-guard-ok marker was not honoured, so this scan and the local lint disagree'); ok = False
    # Through scan(), because the function being right is not the rule being live. A rule whose file never
    # reaches it reports zero forever, and zero is what a clean org looks like.
    fake = Fixture({CANON: {'tools/release/assert-pages-api.sh': canon_gate},
                    'aethongroup/wf': {'.github/workflows/pub.yml': wf_bad},
                    'aethongroup/wfgood': {'.github/workflows/pub.yml': wf_good}})
    got = [f for f in scan(fake)[0] if f['rule'] == 'release-write-on-default-token']
    if [(f['repo'], f['path']) for f in got] != [('aethongroup/wf', '.github/workflows/pub.yml')]:
        print('  planted token  scan() reported %r, wanted the one workflow that writes on github.token'
              % ([(f['repo'], f['path']) for f in got],)); ok = False
    print('self-test: %s' % ('the copy, the exit 1 and the guard that claims a verdict are found, the clean, '
                             'exit-3, helper-exit-3, message-only and three-phrasing trees are not, and a '
                             'release write on github.token is found while the same write on RELEASE_TOKEN is not, and scan() '
                             'reads a workflow at all'
                             if ok else 'FAILED'))
    return 0 if ok else 1


def key(f):
    """The file and the rule - not the finding's wording, and not the job's name.

    The key used to carry the finding's text, and the text carries the token's spelling and the job's
    label. On 2026-12-15 that made one defect look like two: the release-write finding frozen as "job
    publish writes a release with secrets.GITHUB_TOKEN" arrived as "job finalize writes a release with
    github.token" and "job publish writes a release with secrets.GITHUB_TOKEN" in a renamed job, so the
    frozen entry read as fixed and the same defect read as new. A debt list is about which file carries
    which defect; the line number is not part of it either, so an insertion above a frozen finding does
    not read as a new one.
    """
    return '%s|%s|%s' % (f['repo'], f['rule'], f['path'])


def frozen_key(line):
    """A baseline entry's identity, so entries written before this change still match.

    The file's own entries keep the wording they were recorded with - a list of history is not rewritten
    to suit a new key - and the comparison reads their identity the same way it reads a live finding's.
    """
    return '|'.join(str(line).split('|')[:3])


def baseline_compare(findings, path, write):
    keys = {key(f): f for f in findings}
    if write:
        with open(path, 'w') as fh:
            json.dump({'note': 'frozen findings from tools/ci/org-gate-scripts.py; a copy is a finding until '
                               'the copy is deleted, so an entry here is a debt, not an amnesty',
                       'findings': sorted(keys)}, fh, indent=1)
            fh.write('\n')
        print('baseline written: %d finding(s) to %s' % (len(keys), path))
        return 0
    try:
        frozen = {frozen_key(x) for x in json.load(open(path))['findings']}
    except FileNotFoundError:
        frozen = set()
    new = [keys[k] for k in sorted(keys) if k not in frozen]
    stale = sorted(frozen - set(keys))
    for n in new:
        print('NEW   %s' % n)
    for st in stale:
        print('STALE %s   (fixed: delete the entry)' % st)
    print('')
    print('baseline: %d frozen, %d new, %d stale' % (len(frozen), len(new), len(stale)))
    if stale:
        print('RESULT: FAIL - a frozen finding is gone, so the baseline is out of date')
        return 1
    if new:
        print('RESULT: FAIL - %d finding(s) beyond the baseline' % len(new))
        return 1
    print('RESULT: PASS - nothing beyond the baseline')
    return 0


def main(argv):
    if '--self-test' in argv:
        return self_test()
    only = None
    if '--repo' in argv:
        only = argv[argv.index('--repo') + 1]
    findings, unreadable, scanned = scan(Api(), only)
    rc = report(findings, unreadable, scanned)
    if '--baseline' in argv:
        path = argv[argv.index('--baseline') + 1]
        base = baseline_compare(findings, path, '--write' in argv)
        # With a baseline, the findings themselves are the frozen debt and are not a failure: the exit code
        # is the baseline comparison's, plus 3 for a repository that could not be read. The first version
        # returned max(rc, base), and since rc is 1 whenever any finding exists, a PASS against the baseline
        # still exited 1 - the job went red on a green result three times before I read the log.
        return 3 if rc == 3 else base
    return rc


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
