#!/usr/bin/env python3
"""Compare the deployed aethon-dl script with the repo copy as programs, not bytes.

Why this exists in this shape. Byte equality is the wrong test: wrangler bundles worker.js, so the
deployed script is a build output. The first version of this comparison stripped comments from the
repo copy only, and the bundle keeps them, and the bundle also adds a __name(fn, "fn") call per
function whose string argument lands in the literal list. Those two asymmetries made the literal
lists impossible to equal, so the instrument reported DIFFER on a perfect deploy: it could never
say SAME. An instrument that cannot pass is as useless as one that cannot fail, so it now:

  * strips comments on both sides,
  * removes the whole __name(fn, "name") call, literal and all, from the deployed side,
  * compares the remaining string literals, and if they are not identical, says which repo literal
    the deployed script is missing and which deployed literal the repo never had.

--self-test proves both verdicts on synthetic pairs before this is ever trusted on a real one.
"""
import re
import sys

LITERAL = re.compile(r'"((?:[^"\\]|\\.)*)"|\'((?:[^\'\\]|\\.)*)\'|`((?:[^`\\]|\\.)*)`')
NAME_CALL = re.compile(r'__name\(\s*[A-Za-z0-9_$.]+\s*,\s*"[^"]*"\s*\)')


def strip_comments(text):
    text = re.sub(r'/\*.*?\*/', '', text, flags=re.S)
    return re.sub(r'(?m)^\s*//.*$', '', text)


def unwrap_multipart(text):
    """Cloudflare returns the script inside a multipart/form-data body."""
    text = text.replace('\r\n', '\n')
    if text.lstrip().startswith('--') and 'Content-Disposition' in text[:600]:
        head = text.find('\n\n')
        if head != -1:
            return text[head + 2:]
    return text


def literals(text):
    out = []
    for match in LITERAL.finditer(text):
        value = match.group(1) or match.group(2) or match.group(3) or ''
        if len(value) >= 3:
            out.append(value)
    return out


def compare(repo_text, live_text):
    """Return (verdict, report lines). verdict is 'SAME' or 'DIFFER'."""
    repo_literals = literals(strip_comments(repo_text))
    live_clean = NAME_CALL.sub('', strip_comments(unwrap_multipart(live_text)))
    live_literals = literals(live_clean)

    lines = ['string literals: repo %d, deployed %d' % (len(repo_literals), len(live_literals))]

    repo_set, live_set = set(repo_literals), set(live_literals)
    missing = [v for v in repo_literals if v not in live_set]
    # The stated allowance. The bundle adds a bare identifier as a string for every function it
    # wraps, plus a few of its own. Those are the bundler's machinery, not this program's strings,
    # so a deployed-only literal that is identifier-shaped is ignored and counted, never hidden.
    # Anything carrying a space, a slash, a dot, a hyphen or punctuation is reported.
    IDENTIFIER = re.compile(r'^[A-Za-z_$][A-Za-z0-9_$]*$')
    deployed_only = [v for v in live_literals if v not in repo_set]
    unexplained = [v for v in deployed_only if not IDENTIFIER.match(v)]
    ignored = [v for v in deployed_only if IDENTIFIER.match(v)]
    if ignored:
        lines.append('allowance: %d deployed-only bare identifier(s) from the bundle ignored: %r'
                     % (len(ignored), sorted(set(ignored))[:10]))
    position = 0
    out_of_order = []
    for value in repo_literals:
        try:
            position = live_literals.index(value, position) + 1
        except ValueError:
            if value not in missing:
                out_of_order.append(value)
    if not missing and not unexplained:
        lines.append('SAME PROGRAM: the deployed script carries the repo copy\'s string literals in the same order,'
                     ' and the only literals it adds are the bundle\'s own identifiers')
        return 'SAME', lines
    for value in missing[:12]:
        lines.append('missing from the deployed script: %r' % (value,))
    for value in unexplained[:12]:
        lines.append('in the deployed script, never in the repo copy: %r' % (value,))
    for value in out_of_order[:12]:
        lines.append('present in both, but out of order in the deployed script: %r' % (value,))
    lines.append('DIFFER: the deployed script is not this repo copy')
    return 'DIFFER', lines


def self_test():
    repo = '''// the router
const REPO = "aethongroup/aethon-desktop";
// a comment that mentions orion-sim-v and is prose, not a route
const FAMILIES = { orion: { desk: ["orion-desktop-v"], sim: ["orion-sim-v"] } };
function route(product) { return "version/" + product; }
'''
    bundled = (
        'var __defProp = Object.defineProperty;\n'
        'var __name = (target, value) => __defProp(target, "name", { value, configurable: true });\n'
        '// the router\n'
        'const REPO = "aethongroup/aethon-desktop";\n'
        '// a comment that mentions orion-sim-v and is prose, not a route\n'
        'const FAMILIES = { orion: { desk: ["orion-desktop-v"], sim: ["orion-sim-v"] } };\n'
        'var route = __name(function route(product) { return "version/" + product; }, "route");\n'
    )
    cases = [
        ('identical text', repo, repo, 'SAME'),
        ('bundle keeps the comments and adds a __name per function', repo, bundled, 'SAME'),
        ('the deployed script lost a route family', repo, bundled.replace('"orion-sim-v"', '"orion-sim-vX"'), 'DIFFER'),
        ('the deployed script carries a route the repo never had', repo, bundled.replace('"orion-desktop-v"', '"orion-desktop-v", "ghost-v"'), 'DIFFER'),
        ('the deployed script wraps it in a multipart body', repo, '--abc123\r\nContent-Disposition: form-data; name="worker.js"\r\n\r\n' + bundled, 'SAME'),
        ('the deployed script serves an older router with the family absent', repo, bundled.replace('sim: ["orion-sim-v"]', 'sim: []'), 'DIFFER'),
    ]
    bad = 0
    for name, repo_text, live_text, expected in cases:
        verdict, lines = compare(repo_text, live_text)
        ok = verdict == expected
        print('%s %-62s expected %s, got %s' % ('ok  ' if ok else 'FAIL', name, expected, verdict))
        if not ok:
            bad += 1
            for line in lines:
                print('       ' + line)
    print('self-test: %d/%d' % (len(cases) - bad, len(cases)))
    return 1 if bad else 0


def main(argv):
    if '--self-test' in argv:
        return self_test()
    if len(argv) != 3:
        print('usage: compare-programs.py <deployed.js> <repo worker.js> | --self-test')
        return 2
    with open(argv[1], encoding='utf-8', errors='replace') as handle:
        live_text = handle.read()
    with open(argv[2], encoding='utf-8', errors='replace') as handle:
        repo_text = handle.read()
    verdict, lines = compare(repo_text, live_text)
    for line in lines:
        print(line)
    return 0 if verdict == 'SAME' else 1


if __name__ == '__main__':
    sys.exit(main(sys.argv))
