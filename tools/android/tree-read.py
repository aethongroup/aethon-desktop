#!/usr/bin/env python3
"""Say what a uiautomator dump actually contains, before any assertion uses it.

A tree read has three possible answers and they are not the same finding:

  the page published nothing   - nodes exist and none carries text. On a WebView this is
                                 usually the shell: the app's own comment records the
                                 measurement (run 51389705804, "six nodes, every one of them
                                 shell"), and a gate that reads it as "the app has no
                                 controls" is making a confident false claim about the product.
  the tree could not see       - no file, an unreadable file, or zero nodes.
  the page has content         - at least one node carries text, and an assertion about a
                                 label on it means something.

Only the third may be used by an assertion. The other two are COULD-NOT-RUN and exit 3,
because a measurement that did not happen cannot support a verdict - the same rule as
tools/ci/could-not-run.sh, one layer down.

    python3 tools/android/tree-read.py out/entry.xml [--label "اسمك إيه؟"]

Exit: 0 the page has content, 3 the tree did not give an answer. --self-test drives all
three answers plus a malformed file, because a helper nobody has seen fail is not a helper.
"""
import argparse
import re
import sys

NODE = re.compile(r'<node\b[^>]*>')
TEXT = re.compile(r'\btext="([^"]*)"')
CONTENT = re.compile(r'\bcontent-desc="([^"]*)"')


def read(path):
    """Return (nodes, carrying_text, sample) or raise OSError/ValueError."""
    with open(path, encoding='utf-8', errors='replace') as f:
        xml = f.read()
    if '<hierarchy' not in xml:
        raise ValueError('no <hierarchy> in the file, so it is not a dump')
    nodes = NODE.findall(xml)
    carrying, sample = 0, ''
    for n in nodes:
        t = (TEXT.search(n) or [None, ''])[1] if TEXT.search(n) else ''
        c = (CONTENT.search(n) or [None, ''])[1] if CONTENT.search(n) else ''
        if (t or '').strip() or (c or '').strip():
            carrying += 1
            if not sample:
                sample = (t or c)[:60]
    return len(nodes), carrying, sample


def judge(path, label=None):
    """Print the three-answer sentence. Return the exit code."""
    try:
        nodes, carrying, sample = read(path)
    except FileNotFoundError:
        print('COULD-NOT-RUN: no tree file at %s, so nothing was read about the screen' % path)
        return 3
    except (OSError, ValueError) as e:
        print('COULD-NOT-RUN: the tree at %s could not be read (%s), so nothing is claimed about the screen' % (path, e))
        return 3
    if nodes == 0:
        print('COULD-NOT-RUN: the tree at %s carries no nodes at all, so the screen was not read' % path)
        return 3
    if carrying == 0:
        print('COULD-NOT-RUN: the tree at %s has %d node(s) and NOT ONE carries text or a content description. '
              'That is the shell case: the page published nothing to the accessibility tree, or the tree saw only '
              'the WebView frame. It is not evidence that the screen has no controls.' % (path, nodes))
        return 3
    line = 'tree read: %d node(s), %d carry text, first: %r' % (nodes, carrying, sample)
    if label:
        ok = label in open(path, encoding='utf-8', errors='replace').read()
        line += ' | the label %r is %s' % (label, 'present' if ok else 'NOT in this tree')
    print(line)
    return 0


SELF_TEST = [
    ('a page with content', '<hierarchy><node text="اسمك إيه؟"/><node text=""/></hierarchy>', 0),
    ('the shell: nodes and no text', '<hierarchy><node/><node text=""/></hierarchy>', 3),
    ('zero nodes', '<hierarchy></hierarchy>', 3),
    ('not a dump at all', 'hello', 3),
    ('content description counts as content', '<hierarchy><node content-desc="field:name"/></hierarchy>', 0),
]


def self_test():
    import tempfile, os
    bad = 0
    for label, body, want in SELF_TEST:
        with tempfile.NamedTemporaryFile('w', suffix='.xml', delete=False) as f:
            f.write(body)
            p = f.name
        got = judge(p, None)
        os.unlink(p)
        ok = got == want
        print('%s %s: want %d, got %d' % ('ok  ' if ok else 'FAIL', label, want, got))
        bad += 0 if ok else 1
    got = judge('/tmp/definitely-not-a-tree.xml')
    ok = got == 3
    print('%s a missing file: want 3, got %d' % ('ok  ' if ok else 'FAIL', got))
    bad += 0 if ok else 1
    print('self-test: %d of %d behaved' % (len(SELF_TEST) + 1 - bad, len(SELF_TEST) + 1))
    return 1 if bad else 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('path', nargs='?')
    ap.add_argument('--label')
    ap.add_argument('--self-test', action='store_true')
    a = ap.parse_args()
    if a.self_test:
        return self_test()
    if not a.path:
        print('usage: tree-read.py <dump.xml> [--label TEXT]', file=sys.stderr)
        return 3
    return judge(a.path, a.label)


if __name__ == '__main__':
    sys.exit(main())
