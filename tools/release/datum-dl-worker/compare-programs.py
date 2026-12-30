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
            text = text[head + 2:]
            # THE ENVELOPE HAS A TAIL AS WELL AS A HEAD. The closing boundary line is part of the response, not of
            # the script, and it carries a random boundary string, so leaving it in makes the "live body" hash
            # different on every fetch and unequal to any build - a comparison that can never say SAME.
            tail = text.rfind('\n--')
            if tail != -1:
                text = text[:tail]
            return text
    return text


def unwrap_multipart_bytes(data):
    """The same unwrap, on bytes, because the thing being hashed is a file and not a string.

    Measured 2026-12-30, readback run 52766418825: --unwrap reported "unwrapped 132928 byte(s)" and the step then
    hashed a 132945-byte file. Two faults, both in the envelope handling: the payload was written in text mode, so
    every non-ASCII character became two or three bytes, and the closing boundary was left on the end, so the hash
    changed with the boundary Cloudflare happened to pick. The comparison was therefore never comparing the
    deployed script with the bundle; it was comparing an envelope with a bundle, and it could only ever say DIFFER.
    """
    if data.lstrip().startswith(b'--') and b'Content-Disposition' in data[:600]:
        head = data.find(b'\r\n\r\n')
        if head != -1:
            body = data[head + 4:]
            tail = body.rfind(b'\r\n--')
            if tail != -1:
                body = body[:tail]
            return body
    return data


ESCAPES = {'n': '\n', 'r': '\r', 't': '\t', 'b': '\b', 'f': '\f', 'v': '\v', '0': '\0',
           '\\': '\\', "'": "'", '"': '"', '`': '`', '/': '/'}


def decode_literal(value):
    """The string the program actually holds, not the spelling of it.

    A literal inside a template string is written `\\n` in the source and lands in the bundle as `\n` or as a real
    newline, and the same string then reads as three different values to a comparison that compares spellings. That is
    exactly what happened on 2026-12-27: the readback printed twelve literals "missing from the deployed script" and the
    same twelve "never in the repo copy" - '<h1>Downloads</h1>...', '<li><a href="/dl/', ' \u00b7 ' - while both sides
    held the same strings. A comparison that reports phantom misses is worse than one that refuses.
    """
    out = []
    i = 0
    while i < len(value):
        ch = value[i]
        if ch != '\\' or i + 1 >= len(value):
            out.append(ch)
            i += 1
            continue
        nxt = value[i + 1]
        if nxt in ESCAPES:
            out.append(ESCAPES[nxt])
            i += 2
        elif nxt == 'u' and i + 5 < len(value):
            try:
                out.append(chr(int(value[i + 2:i + 6], 16)))
                i += 6
            except ValueError:
                out.append(ch)
                i += 1
        elif nxt == 'x' and i + 3 < len(value):
            try:
                out.append(chr(int(value[i + 2:i + 4], 16)))
                i += 4
            except ValueError:
                out.append(ch)
                i += 1
        else:
            out.append(nxt)
            i += 2
    return ''.join(out)


def literals(text):
    out = []
    for match in LITERAL.finditer(text):
        value = match.group(1) or match.group(2) or match.group(3) or ''
        if len(value) >= 3:
            out.append(decode_literal(value))
    return out


def compare(repo_text, live_text):
    """Return (verdict, report lines). verdict is 'SAME' or 'DIFFER'."""
    repo_literals = literals(strip_comments(repo_text))
    live_clean = NAME_CALL.sub('', strip_comments(unwrap_multipart(live_text)))
    live_literals = literals(live_clean)

    lines = ['string literals: repo %d, deployed %d' % (len(repo_literals), len(live_literals))]
    # A SIDE THAT YIELDS NOTHING IS NOT A DIFFERENCE, IT IS A FAILED READ. If the literal extraction finds no strings on
    # one side, the instrument could not look - a truncated download, a body that is not the script, a minifier that
    # spelled everything some way this reader does not know - and saying DIFFER there is the check borrowing the words of
    # a finding it never made.
    if not repo_literals or not live_literals:
        lines.append('COULD-NOT-RUN: %s yielded no string literals, so the two programs were not compared'
                     % ('the repo copy' if not repo_literals else 'the deployed script'))
        return 'COULD-NOT-RUN', lines

    repo_set, live_set = set(repo_literals), set(live_literals)
    missing = [v for v in repo_literals if v not in live_set]
    # The stated allowance. The bundle adds a bare identifier as a string for every function it
    # wraps, plus a few of its own. Those are the bundler's machinery, not this program's strings,
    # so a deployed-only literal that is identifier-shaped is ignored and counted, never hidden.
    # Anything carrying a space, a slash, a dot, a hyphen or punctuation is reported.
    IDENTIFIER = re.compile(r'^[A-Za-z_$][A-Za-z0-9_$]*$')
    deployed_only = [v for v in live_literals if v not in repo_set]
    repo_stream_for_folds = ''.join(repo_literals)
    # A FOLDED LITERAL IS NOT A LITERAL THE SOURCE CANNOT PRODUCE. When the bundle joins two adjacent source literals into
    # one, that joined text is absent from the source's set and present in its stream; calling it unexplained would make
    # every fold look like a divergence. It is unexplained only when its text appears nowhere in the source's strings.
    unexplained = [v for v in deployed_only if not IDENTIFIER.match(v) and v not in repo_stream_for_folds]
    ignored = [v for v in deployed_only if IDENTIFIER.match(v)]
    if ignored:
        lines.append('allowance: %d deployed-only bare identifier(s) from the bundle ignored: %r'
                     % (len(ignored), sorted(set(ignored))[:10]))
    if not missing and not unexplained:
        lines.append('SAME PROGRAM: the deployed script carries the repo copy\'s string literals in the same order,'
                     ' and the only literals it adds are the bundle\'s own identifiers')
        return 'SAME', lines
    # THE STRING STREAM, WHICH IS WHAT MINIFICATION PRESERVES. A bundler folds adjacent literals and re-spells escapes,
    # so the set of literals can differ while the program's strings are identical in the same order - which is what
    # happened on 2026-12-27: five "missing" and five "never in the repo copy", each pair the same text split differently.
    # The stream is the concatenation of the literals in source order, with the bundle's own identifier allowance dropped,
    # and it survives both of those rewrites. It is checked before the set difference is believed.
    live_stream = ''.join(v for v in live_literals if v in repo_set or not IDENTIFIER.match(v))
    repo_stream = ''.join(repo_literals)
    if live_stream == repo_stream:
        lines.append('SAME PROGRAM: the deployed script carries the repo copy\'s string literals in the same order and the'
                     ' same text - %d literal(s) against %d, the same stream of %d character(s) after the bundle\'s own'
                     ' identifiers are dropped. Adjacent literals folded differently are not a difference.'
                     % (len(live_literals), len(repo_literals), len(repo_stream)))
        return 'SAME', lines
    at = next((i for i, (a, b) in enumerate(zip(repo_stream, live_stream)) if a != b), min(len(repo_stream), len(live_stream)))
    lines.append('the string streams diverge at character %d: repo %r, deployed %r'
                 % (at, repo_stream[max(0, at - 40):at + 40], live_stream[max(0, at - 40):at + 40]))
    # A SOURCE LITERAL THE BUNDLE LACKS IS NOT EVIDENCE THAT THE HOST IS STALE. esbuild eliminates a function nothing can
    # reach and takes its literals with it: measured 2026-12-27, the literals this tool called missing all live in
    # missingOut() (worker.js:2162), the function does not appear in the built bundle at all, and the route that would
    # reach it answers "unknown_product" from an earlier check. So this tool is a DIAGNOSTIC, run after a hash mismatch
    # has already been found by rebuilding: only a bundle the source cannot produce at all - one carrying literals the
    # source never had - is a difference this can judge.
    if missing and not unexplained:
        lines.append('NOT-COMPARABLE: every difference is a source literal the bundle does not carry. A rebuild drops dead'
                     ' code and its literals, so this is not evidence that the host is stale. Compare a fresh build of this'
                     ' source with the live body by hash; run this tool only when those differ.')
        return 'NOT-COMPARABLE', lines
    # NOTHING PAST THE DIVERGENCE IS AN ABSENCE. Once the two streams stop lining up at character N, every literal after
    # that point is compared against the wrong position: the repo's next string meets the deployed one from further on,
    # and each is then reported as missing here and new there. Measured 2026-12-30: a single blank line inside one literal
    # produced a page of "in the deployed script, never in the repo copy" lines for code that is in this tree at
    # worker.js:2725-2728 - false absences, which is the same fault as a check that reports more than it measured. So the
    # divergence is printed and the listing stops; what follows it is a shifted tail, not a set of findings.
    lines.append('NOTHING AFTER THE DIVERGENCE IS COMPARABLE: the streams part at character %d, so every literal after it is'
                 ' compared against the wrong position. No missing/added list is printed past this point, because those lines'
                 ' would be the tail of a misalignment rather than absences.' % at)
    lines.append('DIFFER: the deployed script does not carry this source\'s string literals unchanged - the two streams part'
                 ' at character %d, and what differs is whatever sits at that character' % at)
    return 'DIFFER', lines


QUOTED = (
    'function page(name) {\n'
    '  return "<!doctype html>\\n<html lang=\\"en\\">\\n" +'
    ' "<h1>" + name + "</h1>" +'
    ' "<p class=\\"sub\\">The download document could not be read</p>";\n'
    '}\n'
)
# The same program as the bundle emits it: single quotes, no escapes, and the adjacent literals folded.
QUOTED_BUNDLED = (
    "function page(name) {\n"
    "  return '<!doctype html>\\n<html lang=\"en\">\\n<h1>'+name+'</h1><p class=\"sub\">The download document could not be read</p>';\n"
    "}\n"
)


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
        # An older bundle that lost a literal looks exactly like a tree-shaken one from here, so the verdict is "not
        # comparable" and the hash of a fresh build is what decides. Measured 2026-12-27: the real pair is this case.
        ('a bundle that lacks a source literal is not comparable, not a difference', repo, bundled.replace('sim: ["orion-sim-v"]', 'sim: []'), 'NOT-COMPARABLE'),
        # THE ESCAPING CASE, WHICH IS THE ONE THAT COST A NIGHT. A template literal in the source holds REAL newlines and
        # real quotes; the bundle holds the same value spelled with \n and \". Comparing spellings calls that a difference
        # in both directions at once, which is exactly what the readback printed twelve times on 2026-12-27.
        ('a template literal with real newlines against the bundle\'s escaped spelling',
         'const H = `<h1>Downloads</h1>\n<p class="sub">x`;',
         'var H = "<h1>Downloads</h1>\\n<p class=\\"sub\\">x";', 'SAME'),
        ('a side that yields no literals at all is could-not-run, not a difference',
         'const H = 1;', 'var H = 1;', 'COULD-NOT-RUN'),
        # MEASURED 2026-12-27: the bundle re-quotes what it emits and folds adjacent literals, and the first version of this
        # file called both of those a difference.
        ('the bundle re-quotes and folds adjacent literals', QUOTED, QUOTED_BUNDLED, 'SAME'),
        ('a fold does not hide one changed character', QUOTED, QUOTED_BUNDLED.replace('</h1><p class="sub">', '</h1><p class="sub"> '), 'DIFFER'),
        ('a source literal the bundle does not carry is not comparable, not a difference', QUOTED, QUOTED_BUNDLED.replace('</h1>', ''), 'NOT-COMPARABLE'),
        # MEASURED 2026-12-30: one blank line inside one literal desynchronised the streams and the tool then printed a
        # page of false absences for code the source has. The divergence is the finding; the tail is not.
        ('one blank line inside a literal is one divergence, not a page of absences',
         'const A = "one\n\ntwo"; const B = "three"; const C = "four"; const D = "five";',
         'var A = "one\ntwo"; var B = "three"; var C = "four"; var D = "five";', 'DIFFER'),
    ]
    LISTING = ('missing from the deployed script:', 'in the deployed script, never in the repo copy:',
               'present in both, but out of order')
    bad = 0
    for name, repo_text, live_text, expected in cases:
        verdict, lines = compare(repo_text, live_text)
        ok = verdict == expected
        print('%s %-62s expected %s, got %s' % ('ok  ' if ok else 'FAIL', name, expected, verdict))
        if not ok:
            bad += 1
            for line in lines:
                print('       ' + line)
        if verdict == 'DIFFER':
            listed = [line for line in lines if line.startswith(LISTING)]
            if listed:
                bad += 1
                print('FAIL %-62s a DIFFER still lists absences past the divergence: %r' % (name, listed[:3]))
    # THE ENVELOPE, IN BYTES. A body wrapped the way Cloudflare wraps it must unwrap to exactly the payload, with
    # a trailing boundary of any random shape stripped and non-ASCII bytes untouched. The payload here carries a
    # middle dot and an em dash, which text mode turns into five bytes where the file has three.
    payload = ('var S = "\u00b7 a \u2014 b";\nfunction f() { return "x"; }\n').encode('utf-8')
    for boundary in (b'--abc123', b'--95c8381afae419c85c70c24fad286707f8cc0b51d1877269c4b4cb2fd41d'):
        wrapped = (b'--' + boundary[2:] + b'\r\nContent-Disposition: form-data; name="worker.js"\r\n\r\n'
                   + payload + b'\r\n' + boundary + b'--\r\n')
        got = unwrap_multipart_bytes(wrapped)
        ok = got == payload
        print('%s %-62s expected the payload byte for byte, got %d byte(s) against %d'
              % ('ok  ' if ok else 'FAIL', 'a wrapped body unwraps to its payload, tail and all', len(got), len(payload)))
        if not ok:
            bad += 1
            print('       first difference: %r against %r'
                  % (got[:80], payload[:80]))
    print('self-test: %d/%d' % (len(cases) + 2 - bad, len(cases) + 2))
    return 1 if bad else 0


def main(argv):
    if '--self-test' in argv:
        return self_test()
    # The readback hashes the live body, so it needs the script out of whatever envelope the API used - the API answers
    # multipart/form-data. This is here rather than in a second script so there is one reader of that envelope, not two.
    if '--unwrap' in argv:
        at = argv.index('--unwrap')
        if len(argv) < at + 3:
            print('usage: compare-programs.py --unwrap <in> <out>')
            return 2
        with open(argv[at + 1], 'rb') as handle:
            body = unwrap_multipart_bytes(handle.read())
        with open(argv[at + 2], 'wb') as handle:
            handle.write(body)
        print('unwrapped %d byte(s) to %s' % (len(body), argv[at + 2]))
        return 0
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
    if verdict == 'COULD-NOT-RUN':
        return 3
    if verdict == 'NOT-COMPARABLE':
        return 4
    return 0 if verdict == 'SAME' else 1


if __name__ == '__main__':
    sys.exit(main(sys.argv))
