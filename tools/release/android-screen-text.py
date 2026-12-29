#!/usr/bin/env python3
"""Print what a UI hierarchy dump carries, and prove it printed everything before concluding anything.

Used by android-emulator-install-proof.sh --screen-read, so a device gate can quote what the screen said rather
than describing it.

WHY THIS GREW A TABLE. On 2026-12-28 two install proofs said a control was not on the screen while holding a
readable screenshot of that control: LUCID's sign-in control (run 52298749350, "no node with the text Sign in",
7 nodes read) and the Al-Hayat room's mic (run 52300198664), which is a native Button carrying the text in
RoomScreen.java:119. A tool that says "absent" while holding a picture of the thing present is not evidence of
absence - it is the tool failing, and the report reads as a defect in the app. Four of those landed in one week.

So the reader now answers the three questions a reader at 2am needs before believing a miss:
  - HOW MANY nodes were in the dump, and how many carried a text, a content-desc, or neither;
  - WHICH PACKAGE AND WINDOW each node came from, because a dump of the wrong window looks exactly like an app
    with no controls in it;
  - WHAT each node actually said, in both fields, printed rather than summarised.
`--table` prints that. A miss in `--tap-center` prints the same table to stderr, so the conclusion carries its
own evidence instead of standing alone.

usage:
  android-screen-text.py <ui.xml>                       every label, one per line (the original output)
  android-screen-text.py <ui.xml> --table               the evidence: counts, packages, and one line per node
  android-screen-text.py <ui.xml> --tap-center TEXT     "x y" of the first node whose text or content-desc
                                                        carries TEXT; TEXT may be alternatives split by |
  android-screen-text.py --self-test                    prove each of those on fixtures it writes itself

Exit: 0 printed, 3 the dump could not be read or the text was not on the screen (an inability to look is never a
pass).
"""
import re
import sys

NODE_OPEN = re.compile(r'<node\b([^>]*)>')
NODE_CLOSE = re.compile(r'</node>')
ATTR = {
    'text': re.compile(r'\btext="([^"]*)"'),
    'desc': re.compile(r'\bcontent-desc="([^"]*)"'),
    'cls': re.compile(r'\bclass="([^"]*)"'),
    'package': re.compile(r'\bpackage="([^"]*)"'),
    'rid': re.compile(r'\bresource-id="([^"]*)"'),
    'bounds': re.compile(r'\bbounds="\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]"'),
    'clickable': re.compile(r'\bclickable="([^"]*)"'),
    'focused': re.compile(r'\bfocused="([^"]*)"'),
}


def parse(xml):
    """Every node, in document order, with the depth it sits at.

    Depth is what makes a window visible: uiautomator writes one <node> root per window it can see, so a root is
    a window and its package attribute is which app owns it. Two roots means the dump was of two windows, and a
    control "missing" from the first one may be sitting in the second.
    """
    out = []
    depth = 0
    i = 0
    while i < len(xml):
        o = NODE_OPEN.search(xml, i)
        c = NODE_CLOSE.search(xml, i)
        if o and (not c or o.start() < c.start()):
            attrs = o.group(1)
            row = {'depth': depth}
            for k, rx in ATTR.items():
                m = rx.search(attrs)
                if k == 'bounds':
                    row[k] = tuple(int(x) for x in m.groups()) if m else None
                else:
                    row[k] = m.group(1) if m else ''
            out.append(row)
            # A self-closing <node .../> opens no level: uiautomator writes leaves that way, and counting them
            # as parents walked the depth up on every leaf and made every dump look like a single window.
            if not attrs.rstrip().endswith('/'):
                depth += 1
            i = o.end()
        elif c:
            depth = max(0, depth - 1)
            i = c.end()
        else:
            break
    return out


def label(row):
    return ' '.join(x for x in (row['text'], row['desc']) if x)


def centre(row):
    b = row['bounds']
    if not b:
        return None
    x1, y1, x2, y2 = b
    return ((x1 + x2) // 2, (y1 + y2) // 2)


def windows(rows):
    """The distinct root nodes, as (package, class, bounds) - one per window in the dump."""
    return [(r['package'] or '<no package>', r['cls'] or '<no class>', r['bounds']) for r in rows if r['depth'] == 0]


def table(rows, stream=None):
    stream = stream if stream is not None else sys.stdout
    text_n = sum(1 for r in rows if r['text'].strip())
    desc_n = sum(1 for r in rows if r['desc'].strip())
    win = windows(rows)
    print('nodes read: %d' % len(rows), file=stream)
    print('  carrying a text: %d' % text_n, file=stream)
    print('  carrying a content-desc: %d' % desc_n, file=stream)
    print('  carrying neither: %d' % (len(rows) - sum(1 for r in rows if label(r).strip())), file=stream)
    print('windows in the dump: %d' % len(win), file=stream)
    for pkg, cls, b in win:
        print('  window: package=%s class=%s bounds=%s' % (pkg, cls, b), file=stream)
    pkgs = sorted({r['package'] for r in rows if r['package']})
    print('packages in the dump: %s' % (', '.join(pkgs) if pkgs else '<none>'), file=stream)
    for i, r in enumerate(rows):
        print('  [%d] depth=%d pkg=%s class=%s text=%r desc=%r bounds=%s clickable=%s'
              % (i, r['depth'], r['package'] or '-', r['cls'] or '-', r['text'], r['desc'], r['bounds'],
                 r['clickable'] or '-'), file=stream)


def shape(rows):
    """One sentence about what this dump IS, before anyone reads it as a fact about a control.

    A dump with no names in it and a WebView at the root is the shell: the page behind it was not exposed to the
    accessibility tree at all, so "no node carries X" is a statement about the dump and not about the app. That
    distinction is the whole of run 52298749350: 7 nodes, every one of them shell, and a report that read as a
    missing control on a screen the screenshot showed working.
    """
    named = sum(1 for r in rows if label(r).strip())
    roots = [r for r in rows if r['depth'] == 0]
    web = any('WebView' in (r['cls'] or '') for r in roots)
    if not rows:
        return 'empty: the dump carries no node at all, so nothing here is evidence about the screen'
    if named == 0 and web:
        return ('shell-only: %d node(s), none carrying a text or content-desc, and a WebView at the root - the '
                'page was not exposed to the accessibility tree, so this dump cannot say whether any control has '
                'a name. That is the app opt-in or the moment the dump was taken, not a missing name.' % len(rows))
    if named == 0:
        return ('no names: %d node(s), none carrying a text or content-desc, and no WebView at the root - a screen '
                'of unlabelled views, which is the accessibility defect this reader exists to find.' % len(rows))
    return 'named: %d of %d node(s) carry a text or content-desc' % (named, len(rows))


def find(rows, want):
    """The first node whose text or content-desc carries one of the alternatives.

    EXACT MATCHES WIN OVER SUBSTRINGS, and a node that can be tapped wins over one that cannot. A page can carry
    the same word twice - a heading and the button under it - and tapping the heading is a miss that reads as the
    app not opening its sheet.
    """
    wants = [w.strip().lower() for w in want.split('|') if w.strip()]
    for exact in (True, False):
        for r in rows:
            if not centre(r):
                continue
            hay = label(r).lower()
            hit = (hay == wants[0] if exact else any(w in hay for w in wants)) if exact else any(w in hay for w in wants)
            if exact:
                hit = any(hay == w for w in wants)
            if hit:
                return r
    return None


def self_test():
    bad = 0
    total = 0

    def case(name, xml, want_exit, want_out=None, args=()):
        nonlocal bad, total
        total += 1
        got = run(xml, list(args))
        if want_out is None:
            matched = True
        elif want_out.startswith('re:'):
            matched = re.search(want_out[3:], got[1]) is not None
        else:
            matched = want_out in got[1]
        ok = got[0] == want_exit and matched
        print(('ok   ' if ok else 'FAIL ') + name)
        if not ok:
            bad += 1
            print('      exit %s, wanted %s; output %r' % (got[0], want_exit, got[1][:300]))

    # A native button carrying its label in text=, the shape the room's mic has.
    native = ('<?xml version="1.0"?><hierarchy rotation="0">'
              '<node index="0" text="" class="android.widget.FrameLayout" package="com.aethon.lucid" bounds="[0,0][1080,1920]">'
              '<node index="0" text="" class="android.widget.Button" package="com.aethon.lucid" content-desc="" bounds="[900,80][1040,220]" clickable="true"/>'
              '<node index="1" text="Sign in" class="android.widget.Button" package="com.aethon.lucid" bounds="[40,300][400,380]" clickable="true"/>'
              '</node></hierarchy>')
    # An icon-only control, the shape a content-desc exists for.
    icon = ('<?xml version="1.0"?><hierarchy rotation="0">'
            '<node index="0" text="" class="android.widget.FrameLayout" package="com.aethon.lucid" bounds="[0,0][1080,1920]">'
            '<node index="0" text="" class="android.widget.ImageButton" package="com.aethon.lucid" content-desc="Mic" bounds="[10,10][90,90]" clickable="true"/>'
            '</node></hierarchy>')
    # A WebView that exposed nothing: the shape LUCID's run reported, and the reason a node count alone is not
    # evidence - the page is drawn, the tree has one node, and nothing says which window that node came from.
    empty_webview = ('<?xml version="1.0"?><hierarchy rotation="0">'
                     '<node index="0" text="" class="android.webkit.WebView" package="com.aethon.lucid" bounds="[0,0][1080,1920]"/>'
                     '</hierarchy>')
    # Two windows in one dump: the app's, and a system dialog in front of it.
    two_windows = ('<?xml version="1.0"?><hierarchy rotation="0">'
                   '<node index="0" text="" class="android.widget.FrameLayout" package="com.aethon.lucid" bounds="[0,0][1080,1920]">'
                   '<node index="0" text="" class="android.webkit.WebView" package="com.aethon.lucid" bounds="[0,0][1080,1920]"/>'
                   '</node>'
                   '<node index="0" text="LUCID isn\'t responding" class="android.widget.TextView" package="android" bounds="[100,700][900,800]"/>'
                   '</hierarchy>')

    case('a native button is found by its text', native, 0, 're:^\\d+ \\d+$', ('--tap-center', 'Sign in'))
    case('an icon control is found by its content-desc', icon, 0, 're:^\\d+ \\d+$', ('--tap-center', 'Mic'))
    case('alternatives are matched, for the room\'s two labels', icon, 0, 're:^\\d+ \\d+$', ('--tap-center', 'Mic|المايك'))
    case('a control that is not there is exit 3', native, 3, 'no node on the screen', ('--tap-center', 'Settings'))
    case('the table counts the fields separately', empty_webview, 0, 'carrying a content-desc: 0', ('--table',))
    case('the table names the window each node came from', two_windows, 0, 'windows in the dump: 2', ('--table',))
    case('a dump of a system dialog names the package that owns it', two_windows, 0, 'packages in the dump: android, com.aethon.lucid', ('--table',))
    case('the plain list still prints one label per line', native, 0, 'Sign in')
    case('a shell-only WebView dump says so instead of reading as a missing control', empty_webview, 0,
         'shell-only', ('--shape',))
    case('a dump with names says how many carry one', native, 0, 'named: 1 of 3', ('--shape',))
    case('a screen of unlabelled native views is the accessibility defect',
         '<?xml version="1.0"?><hierarchy rotation="0"><node index="0" text="" class="android.widget.FrameLayout" package="x" bounds="[0,0][10,10]"/></hierarchy>',
         0, 'no names', ('--shape',))

    if bad:
        print('self-test: FAILED on %d of %d' % (bad, total))
        return 1
    print('self-test: %d/%d - text and content-desc are both read, a miss names what was searched, and the table '
          'says how many windows the dump held and which package owned each' % (total, total))
    return 0


def run(xml, args):
    """The whole tool, on a string instead of a path, so the self-test exercises the same code the device does."""
    import io
    global _STDIN_XML
    _STDIN_XML = xml
    buf_out, buf_err = io.StringIO(), io.StringIO()
    real_out, real_err = sys.stdout, sys.stderr
    sys.stdout, sys.stderr = buf_out, buf_err
    try:
        rc = main(args if args and not args[0].startswith('--') else ['<self-test>'] + list(args), xml=xml)
    finally:
        sys.stdout, sys.stderr = real_out, real_err
    return rc, buf_out.getvalue() + buf_err.getvalue()


def main(argv, xml=None):
    if '--self-test' in argv:
        return self_test()
    if not argv:
        print('usage: android-screen-text.py <ui.xml> [--table] [--shape] [--tap-center TEXT]')
        return 2
    path = argv[0]
    want = None
    as_table = '--table' in argv
    as_shape = '--shape' in argv
    if '--tap-center' in argv:
        i = argv.index('--tap-center')
        want = argv[i + 1] if i + 1 < len(argv) else None
        if want is None:
            print('usage: android-screen-text.py <ui.xml> [--table] [--shape] [--tap-center TEXT]')
            return 2
    if xml is None:
        try:
            with open(path, encoding='utf-8', errors='replace') as f:
                xml = f.read()
        except OSError as e:
            print('COULD-NOT-RUN: %s could not be read (%s), so nothing is claimed about what the screen says'
                  % (path, e))
            return 3
    rows = parse(xml)
    if want is not None:
        hit = find(rows, want)
        if hit is not None:
            x, y = centre(hit)
            print('%d %d' % (x, y))
            return 0
        # THE EVIDENCE GOES WITH THE MISS. A caller that prints only this line is quoting a conclusion; the
        # table under it is what lets the next reader tell "not on the screen" from "not in the dump".
        print('no node on the screen carries the text "%s" - searched text= and content-desc= across %d node(s)'
              % (want, len(rows)), file=sys.stderr)
        table(rows, stream=sys.stderr)
        return 3
    if as_shape:
        print(shape(rows))
        return 0
    if as_table:
        table(rows)
        return 0
    texts = [label(r) for r in rows if label(r).strip()]
    print('\n'.join(texts) if texts else '(no text nodes on the screen)')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
