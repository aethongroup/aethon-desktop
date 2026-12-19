"""A surface may not be hard-coded light outside a theme scope.

Why: ORION shipped three of its four interfaces with their window surfaces hard-coded light - the macOS window,
body, Finder wrapper and main pane on #fff!important with dark ink; GNOME's body on #fafafa with its toolbar and
buttons on #f2f2f2/#fff; Windows' tab strip, command bar, address row and search field on #f6f6f6/#fff. In dark
theme those screens opened as white sheets inside a dark frame. The one that was right, Android, was right only
because its sheet was built on the shell's tokens from the start.

So: a literal light value on a surface or ink property is a finding, unless the rule lives inside a light-theme
scope, inside a print stylesheet, or carries an explicit marker saying it is deliberately theme-independent.

What counts as light: a hex colour whose relative luminance is at or above 0.85 - that catches #fff, #ffffff,
#fafafa, #f6f6f6, #f2f2f2, #f5f5f5, #eee and the near neighbours without listing them.

What counts as a scope: a selector mentioning [data-theme="light"], .light, .theme-light, [data-look] paired with
light, or an @media print / @media screen and (prefers-color-scheme: light) block, or a file whose name says
print.

The marker, for the genuinely theme-independent case (a page that is a printed sheet, a canvas that is always
white): put `theme-independent` in a comment on the same line or the line above.

Usage:
  lint-literal-light-surfaces.py                 # every product tree, grouped by product
  lint-literal-light-surfaces.py --self-test
  lint-literal-light-surfaces.py PATH...         # only these paths
"""
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SKIP_DIRS = {'node_modules', '.git', 'dist', 'build', '.next', 'vendor', 'ev', 'apk-proof-evidence'}
EXTS = ('.css', '.html', '.htm', '.svg')
LIGHT_FLOOR = 0.85
# Surfaces only. A literal white INK (`color:#fff`) is the normal white-on-accent label and is not the defect;
# the defect is a surface painted light with the theme's ink on top of it. Ink literals are counted and reported
# as an advisory, not as a failure, so the gate stays about the thing that broke.
PROPS = ('background', 'background-color', 'background-image', 'fill', 'border-color')
INK = re.compile(r'(?:^|[;{\s])color\s*:\s*([^;}]+)', re.I)
SCOPE = re.compile(r'\[data-theme\s*=\s*["\']?light|\.light\b|\.theme-light|prefers-color-scheme:\s*light|'
                   r'@media\s+print|data-look\s*=\s*["\']?[0-9]+[^\]]*light', re.I)
MARKER = re.compile(r'theme-independent|light-literal-ok', re.I)
DECL = re.compile(r'(?:^|[;{\s])(' + '|'.join(re.escape(p) for p in PROPS) + r')\s*:\s*([^;}]+)', re.I)
HEX = re.compile(r'#([0-9a-fA-F]{3,8})\b')


def luminance(h):
    if len(h) in (3, 4):
        h = ''.join(c * 2 for c in h[:3])
    elif len(h) in (6, 8):
        h = h[:6]
    else:
        return None
    try:
        r, g, b = (int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))
    except ValueError:
        return None
    f = lambda c: c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)


def light_literals(value):
    out = []
    for m in HEX.finditer(value):
        L = luminance(m.group(1))
        if L is not None and L >= LIGHT_FLOOR:
            out.append('#' + m.group(1).lower())
    for word, L in (('white', 1.0), ('snow', 0.99), ('ivory', 0.97), ('whitesmoke', 0.95)):
        if re.search(r'\b' + word + r'\b', value, re.I):
            out.append(word)
    return out


def scan_text(text, label, is_print_file=False, ink_count=None):
    """Findings as (line, selector, property, value) for literals outside a theme scope."""
    if ink_count is None:
        ink_count = [0]
    findings = []
    lines = text.split('\n')
    stack = []          # selector contexts, outermost first
    in_comment = False
    for n, line in enumerate(lines, 1):
        stripped = line.strip()
        if MARKER.search(line) or (n > 1 and MARKER.search(lines[n - 2])):
            continue
        if is_print_file:
            continue
        # close any blocks that ended on this line before reading declarations on it
        opens = line.count('{')
        closes = line.count('}')
        # the selector for a declaration on this line is the innermost open block, or this line's own selector
        sel_here = line.split('{')[0] if opens else ''
        context = ' '.join(stack + ([sel_here] if opens else []))
        scoped = bool(SCOPE.search(context))
        if stripped.startswith('/*') and '*/' not in stripped:
            in_comment = True
        if in_comment:
            if '*/' in stripped:
                in_comment = False
            continue
        if not scoped:
            for m in INK.finditer(line):
                if light_literals(m.group(1).strip()):
                    ink_count[0] += 1
            for m in DECL.finditer(line):
                prop, val = m.group(1).lower(), m.group(2).strip()
                lit = light_literals(val)
                if lit:
                    findings.append((n, context.strip()[:80] or '(no selector)', prop, val[:60], lit))
        for _ in range(opens):
            stack.append(sel_here.strip())
        for _ in range(closes):
            if stack:
                stack.pop()
    return findings


def product_of(path):
    rel = os.path.relpath(path, ROOT)
    return rel.split(os.sep)[0] if os.sep in rel else '(root)'


def walk(paths):
    for p in paths:
        if os.path.isfile(p):
            yield p
            continue
        for dirpath, dirnames, filenames in os.walk(p):
            dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
            for f in filenames:
                if f.endswith(EXTS):
                    yield os.path.join(dirpath, f)


def self_test():
    ok = True
    plant = '''.win{background:#fff!important;color:#111}
@media print{.x{background:#fff}}
html[data-theme="light"] .win{background:#fafafa}
.ok{background:#fff} /* theme-independent */
.y{background:#0b0b0d}
'''
    f = scan_text(plant, 'plant')
    lines = [x[0] for x in f]
    if 1 not in lines:
        print('SELF-TEST FAIL: a window hard-coded on #fff outside any theme scope was not caught')
        ok = False
    else:
        print('PASS self-test: a surface hard-coded on #fff outside a theme scope is caught, by line')
    if 2 in lines:
        print('SELF-TEST FAIL: a print block was reported, and print is allowed')
        ok = False
    else:
        print('PASS self-test: a print block is left alone')
    if 3 in lines:
        print('SELF-TEST FAIL: a literal inside a light-theme scope was reported, and that is the theme itself')
        ok = False
    else:
        print('PASS self-test: a literal inside [data-theme="light"] is left alone')
    if 4 in lines:
        print('SELF-TEST FAIL: a line marked theme-independent was reported')
        ok = False
    else:
        print('PASS self-test: a line marked theme-independent is left alone')
    if 5 in lines:
        print('SELF-TEST FAIL: a dark surface was reported as light')
        ok = False
    else:
        print('PASS self-test: a dark surface is not a light literal')
    return 0 if ok else 1


def main(argv):
    if '--self-test' in argv:
        return self_test()
    paths = [a for a in argv if not a.startswith('-')] or [ROOT]
    by_product = {}
    ink_total = [0]
    files = 0
    for f in walk(paths):
        try:
            text = open(f, encoding='utf-8', errors='replace').read()
        except OSError as e:
            print('COULD-NOT-RUN: %s could not be read (%s)' % (f, e))
            return 3
        files += 1
        is_print = 'print' in os.path.basename(f).lower()
        found = scan_text(text, f, is_print_file=is_print, ink_count=ink_total)
        if found:
            by_product.setdefault(product_of(f), []).append((f, found))
    total = sum(len(v) for hits in by_product.values() for _, v in hits)
    for product in sorted(by_product, key=lambda p: -sum(len(v) for _, v in by_product[p])):
        hits = by_product[product]
        n = sum(len(v) for _, v in hits)
        print('%s: %d literal light surface(s) in %d file(s)' % (product, n, len(hits)))
        for f, found in sorted(hits)[:6]:
            rel = os.path.relpath(f, ROOT)
            for (line, sel, prop, val, lit) in found[:3]:
                print('  %s:%d  %s { %s: %s }  (%s)' % (rel, line, sel, prop, val, ','.join(lit)))
        if len(hits) > 6:
            print('  ... and %d more file(s) in this product' % (len(hits) - 6))
    if ink_total[0]:
        print('ADVISORY: %d literal light ink declaration(s) (color:#fff and the like) - the normal white-on-accent '
              'label, counted so the number is visible, not a failure' % ink_total[0])
    if total:
        print('FAIL: %d literal light surface(s) across %d product(s), %d file(s) read' % (total, len(by_product), files))
        return 1
    print('PASS: no hard-coded light surface outside a theme scope (%d file(s) read)' % files)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
