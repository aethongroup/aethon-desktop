#!/usr/bin/env python3
"""A workflow must not put a credential in a remote URL or in .git/config.

WHY. A remote URL carrying a token is written into the clone's .git/config, and a .git/config is copied
by caches, archives and artifact steps without anyone deciding to. Measured 2026-12-22: 24 sites across 18
workflows built a URL as https://x-access-token:$TOKEN@github.com/..., and one more wrote a credential
helper whose body echoed the token - which puts the token in .git/config just as surely, and under a
comment that claimed it never went near a URL.

The two shapes that leave nothing behind: an Authorization header passed with -c on the command line
(tools/release/git-auth.sh), and GIT_ASKPASS for a push.

  python3 tools/release/no-token-in-url.py                 # scan .github/workflows
  python3 tools/release/no-token-in-url.py --fixtures      # prove the scan can fail

Exit 0 clean, 1 a finding, 3 nothing was scanned (a check that walked no file is not a pass).
"""
import argparse, glob, os, re, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))

# A URL whose userinfo is a credential: https://x-access-token:VALUE@github.com, with VALUE either a
# shell variable, a ${{ secrets... }} expression, or a literal.
URL_CRED = re.compile(r'https://[A-Za-z0-9._-]+:(?!//)(\$\{\{[^}]+\}\}|\$[A-Za-z_][A-Za-z0-9_]*|\$\{[^}]+\}|[^"@\s/]+)@')
# A credential helper whose body carries a value: git config credential.helper '!f(){ echo "password=$X"; }'
HELPER_CRED = re.compile(r'credential\.helper[^\n]*password=\S')
# The helper script itself is where the header is built, and it names the user without a value.
ALLOW = {os.path.join(HERE, 'git-auth.sh')}


def scan(paths):
    findings = []
    for path in paths:
        if os.path.abspath(path) in ALLOW:
            continue
        try:
            text = open(path, encoding='utf-8', errors='replace').read()
        except Exception as exc:  # noqa: BLE001
            findings.append((path, 0, 'unreadable: %s' % exc)); continue
        for i, line in enumerate(text.splitlines(), 1):
            if line.lstrip().startswith('#'):
                continue
            if URL_CRED.search(line):
                findings.append((path, i, 'a credential in a remote URL'))
            elif HELPER_CRED.search(line):
                findings.append((path, i, 'a credential helper that carries the token into .git/config'))
    return findings


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--fixtures', action='store_true')
    args = ap.parse_args()
    if args.fixtures:
        bad = 0
        with tempfile.TemporaryDirectory() as td:
            cases = {
                'url-var.yml': 'git clone https://x-access-token:$TOKEN@github.com/o/r.git x\n',
                'url-expr.yml': 'git clone https://x-access-token:${{ secrets.T }}@github.com/o/r.git x\n',
                'url-literal.yml': 'git push https://x-access-token:abc123@github.com/o/r.git HEAD:main\n',
                'helper.yml': 'git config credential.helper \'!f() { echo "password=$T"; }; f\'\n',
                'clean-helper.yml': 'bash "$GITHUB_WORKSPACE/tools/release/git-auth.sh" "$T" push origin HEAD:main\n',
                'clean-url.yml': 'git clone https://github.com/o/r.git x\n',
                'comment.yml': '# never do https://x-access-token:$T@github.com\n',
            }
            expect = {'url-var.yml': 1, 'url-expr.yml': 1, 'url-literal.yml': 1, 'helper.yml': 1,
                      'clean-helper.yml': 0, 'clean-url.yml': 0, 'comment.yml': 0}
            for name, body in cases.items():
                path = os.path.join(td, name)
                open(path, 'w').write(body)
                got = len(scan([path]))
                ok = got == expect[name]
                print('%-4s %-18s expected %d finding(s), got %d' % ('ok' if ok else 'FAIL', name, expect[name], got))
                bad += 0 if ok else 1
        return 1 if bad else 0
    paths = sorted(glob.glob(os.path.join(ROOT, '.github/workflows/*.yml')))
    if not paths:
        print('COULD-NOT-RUN: no workflow was found under .github/workflows, so nothing was scanned')
        return 3
    findings = scan(paths)
    if findings:
        for path, line, what in findings:
            print('%s:%d: %s' % (os.path.relpath(path, ROOT), line, what))
        print('%d finding(s) in %d workflow(s): a credential in a URL or in .git/config lands in every clone '
              'and every cache of one. Use tools/release/git-auth.sh for a clone, push or ls-remote, or '
              'GIT_ASKPASS for a push.' % (len(findings), len({f[0] for f in findings})))
        return 1
    print('clean: %d workflow(s) scanned, no credential in a remote URL or in a credential helper' % len(paths))
    return 0


if __name__ == '__main__':
    sys.exit(main())
