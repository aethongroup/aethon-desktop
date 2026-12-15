#!/usr/bin/env python3
"""engine-floor-check.py - which CSS in a shipped web surface is newer than the engine floor.

The floor is gate-common/engine-floor.json: the oldest WebView an app's page has to render on, with
the Chrome version each CSS feature arrived in. A page that lays out on a new engine and collapses on
an old one is broken for the people who install it, and the only measurement that catches it is a
device - so this reads the floor instead of guessing it.

It reports by default and does not fail. There is existing debt in these files, and a gate that goes
red on inherited debt teaches everyone to ignore it. `--fail` is for when the debt is cleared.

usage:
  python3 tools/release/engine-floor-check.py                 # every Android surface, worst first
  python3 tools/release/engine-floor-check.py --fail          # exit 1 when an enforced surface is over it
  python3 tools/release/engine-floor-check.py --surface ferry # one surface, by directory prefix

What "breaks" means, which is the order this prints in: a property that fails and leaves the surface
visibly wrong or unusable comes first; one that fails to something merely plainer comes last.
"""
import argparse
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
FLOOR = os.path.join(ROOT, 'gate-common', 'engine-floor.json')
ENFORCED = os.path.join(ROOT, 'gate-common', 'engine-floor-enforced.json')

# A surface is anywhere a page ships inside an app, and only those: the engine there is the phone's
# WebView, not a desktop Chromium. A desk-src page runs inside Electron, which brings its own modern
# engine, and a website runs in whatever the visitor has - neither is on this floor.
ANDROID_SURFACES = (
    'ferry/page', 'ferry/android/assets',
    'eon-android-src', 'alhayat-android-src', 'nur-android-src', 'stash-android-src',
    'orion-android-src', 'prism-android-src', 'cortex-android-src',
    'lucid-android-src', 'android/',
)

# What the person sees when the engine does not have it. This is the order the report prints in.
DAMAGE = {
    'inset': (1, 'a positioned overlay sizes to nothing: the scrim covers nothing and the ring or dial '
                 'that should fill its box is a dot. The screen looks broken and taps go through to '
                 'whatever is behind the overlay.'),
    'inset-inline-long': (1, 'the inline inset is ignored, which is the inset failure in one axis: a box placed against the inline edge sits in the other corner.'),
    'inset-inline': (1, 'the inline insets are ignored, which is the inset failure in one axis: the box sizes to nothing along that axis and whatever it was placed against moves to the corner.'),
    'margin-inline-long': (6, 'the inline margin or padding is ignored, so the content sits flush to the screen edge and the two directions stop matching.'),
    'padding-inline-long': (6, 'the inline margin or padding is ignored, so the content sits flush to the screen edge and the two directions stop matching.'),
    'border-inline-long': (6, 'the inline border is not drawn, so a divider or a focus edge is missing.'),
    'aspect-ratio': (2, 'a square box collapses to a zero-height strip, so the dial or the code frame '
                        'is gone and the thing it held is squeezed out of sight.'),
    'color-mix': (3, 'the declaration is dropped and the property falls back to its inherited or '
                     'initial value - most often black text on a dark panel, or a transparent '
                     'background where a filled one was drawn.'),
    'dvh': (4, 'the unit is invalid so the whole declaration is dropped and a full-height panel '
               'becomes content height, leaving the screen short of its bottom edge.'),
    'svh': (4, 'same as dvh.'),
    'lvh': (4, 'same as dvh.'),
    'flex gap': (5, 'every child sits flush against the next: labels touch their values, buttons touch '
                    'each other, and two tap targets can end up adjacent. Usable, visibly unfinished.'),
    ':has': (6, 'the rule does not apply at all, so a state style is missing - a row that should be '
                'highlighted is not. Cosmetic unless the rule was hiding or revealing something.'),
    'margin-inline': (7, 'inline margins and padding are ignored, so content sits flush to the screen '
                         'edge and the two directions stop matching.'),
    'padding-inline': (7, 'same as margin-inline.'),
    'inset-inline': (1, 'the shorthand for the inline insets is ignored, which is the inset failure in '
                        'one axis: the box sizes to nothing along that axis.'),
    'border-inline': (7, 'the inline border is not drawn, so a divider or a focus edge is missing.'),
    ':is': (6, 'the selector does not match, so every rule in that group is lost at once - usually a '
               'whole family of state styles.'),
    ':where': (6, 'same as :is.'),
    '@container': (6, 'container queries never apply, so the layout that depends on the container width '
                      'never switches and the page keeps its widest form on a narrow screen.'),
}

PATTERNS = {
    'inset': r'(?<![\w-])inset\s*:',
    # The logical family is two families, and lumping them was wrong: the longhands arrived in
    # Chrome 69 and the two-value shorthands in 87. A page using margin-inline-start is fine on an
    # engine that has no margin-inline shorthand, so they are counted separately.
    'inset-inline': r'(?<![\w-])inset-inline\s*:',
    'inset-inline-long': r'(?<![\w-])inset-inline-(?:start|end)\s*:',
    'margin-inline': r'(?<![\w-])margin-inline\s*:',
    'margin-inline-long': r'(?<![\w-])margin-inline-(?:start|end)\s*:',
    'padding-inline': r'(?<![\w-])padding-inline\s*:',
    'padding-inline-long': r'(?<![\w-])padding-inline-(?:start|end)\s*:',
    'border-inline': r'(?<![\w-])border-inline\s*:',
    'border-inline-long': r'(?<![\w-])border-inline-(?:start|end)[\w-]*\s*:',
    'aspect-ratio': r'(?<![\w-])aspect-ratio\s*:',
    ':is': r':is\(',
    ':where': r':where\(',
    ':has': r':has\(',
    'flex gap': r'(?<![\w-])gap\s*:',
    'dvh': r'\d(?:dvh|dvw)\b',
    'svh': r'\d(?:svh|svw)\b',
    'lvh': r'\d(?:lvh|lvw)\b',
    'color-mix': r'color-mix\(',
    '@container': r'@container\b',
}

SKIP_DIRS = {'node_modules', '.git', '__pycache__', 'dist', 'build', 'out', '.next', 'vendor'}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--fail', action='store_true',
                    help='exit 1 when a surface in engine-floor-enforced.json is over the floor')
    ap.add_argument('--surface', default=None, help='only this directory prefix')
    args = ap.parse_args()

    with open(FLOOR, encoding='utf-8') as fh:
        floor = json.load(fh)
    max_chrome = floor['android_webview']['max_chrome']
    versions = floor['properties']

    surfaces = (args.surface,) if args.surface else ANDROID_SURFACES
    found = []  # (damage, property, since, file, count)
    for dirpath, dirnames, filenames in os.walk(ROOT):
        dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
        for fn in filenames:
            if not fn.endswith(('.css', '.html', '.htm')):
                continue
            path = os.path.join(dirpath, fn)
            rel = os.path.relpath(path, ROOT).replace(os.sep, '/')
            if not rel.startswith(tuple(surfaces)):
                continue
            try:
                text = open(path, encoding='utf-8', errors='ignore').read()
            except OSError:
                continue
            # Comments are not declarations. "status-bar inset:" in a sentence is not an inset.
            text = re.sub(r'/\*.*?\*/', '', text, flags=re.S)
            # A dvh/svh/lvh declaration with the same declaration in vh above it is compliant: a
            # current engine takes the modern line and an old one takes the fallback. Flagging it
            # anyway would mean the fallback could never satisfy this check.
            for unit in ('dvh', 'svh', 'lvh'):
                # A declaration can end at ';' or at the end of its block, and a minified stylesheet is
                # full of the second kind. Matching only ';' is how six dvh declarations with a vh
                # fallback right in front of them were still reported.
                text = re.sub(
                    r'(?<![\w-])([a-z-]+\s*:\s*[^;{}]*?)(\d(?:\.\d+)?)' + unit + r'\b([^;{}]*)[;}]',
                    lambda m: ('}' if m.group(0).endswith('}') else '')
                    if ('%svh' % m.group(2)) in text[max(0, m.start() - 200):m.start()]
                    else m.group(0), text)
            for prop, pattern in PATTERNS.items():
                since = versions.get(prop)
                if since is None or since <= max_chrome:
                    continue
                if prop == 'aspect-ratio':
                    # aspect-ratio is only load-bearing when nothing else gives the box a height. A
                    # rule that already declares a height renders the same on an engine without
                    # aspect-ratio, which is the fallback main asked for and is what ferry.css does.
                    keep = 0
                    for m in re.finditer(pattern, text):
                        start = text.rfind('{', 0, m.start())
                        end = text.find('}', m.end())
                        rule = text[start:end] if start >= 0 and end > start else ''
                        if not re.search(r'(?<![\w-])height\s*:', rule):
                            keep += 1
                    n = keep
                else:
                    n = len(re.findall(pattern, text))
                if n:
                    dmg = DAMAGE.get(prop, (9, 'no note recorded for this one.'))
                    found.append((dmg[0], prop, since, rel, n, dmg[1]))

    if not found:
        print(f'engine floor: Chrome {max_chrome} or older - nothing in the shipped surfaces is newer')
        return 0

    found.sort(key=lambda r: (r[0], -r[4]))
    lo = floor['android_webview'].get('min_chrome')
    band = f'{lo} to {max_chrome}' if lo else f'{max_chrome} or older'
    print(f'engine floor: Chrome {band} (measured, see gate-common/engine-floor.md)')
    print(f'{len(found)} property/file pairs are newer than that, worst first:\n')
    for dmg, prop, since, rel, n, why in found:
        print(f'  {prop} (Chrome {since}, {n}x)  {rel}')
        print(f'      when it fails: {why}')
    # --fail is scoped, and the scope is a file rather than a habit. A gate that goes red on every
    # product's inherited debt teaches everyone to ignore it, so a surface is enforced only once its
    # own sweep has landed, and the list grows one product at a time. Everything else is still
    # printed: the debt is visible, it is just not yet this gate's to block on.
    if args.fail:
        try:
            with open(ENFORCED, encoding='utf-8') as fh:
                enforced = tuple(json.load(fh).get('surfaces') or ())
        except (OSError, ValueError):
            print('COULD-NOT-RUN: %s is missing or unreadable, so nothing is enforced' % ENFORCED)
            return 3
        if not enforced:
            print('COULD-NOT-RUN: %s enforces no surface, so this gate cannot fail' % ENFORCED)
            return 3
        blocking = [r for r in found if r[3].startswith(enforced)]
        print('\nenforced surfaces: ' + ', '.join(enforced))
        print('  %d of %d pair(s) are in them' % (len(blocking), len(found)))
        if blocking:
            print('FAIL: %d pair(s) in an enforced surface are newer than the floor' % len(blocking))
            for dmg, prop, since, rel, n, why in blocking:
                print('  %s (%dx)  %s' % (prop, n, rel))
            return 1
        print('ok: no enforced surface uses CSS newer than the floor')
        return 0
    print('\nThis does not fail the run. It is a list for one decision, not a per-product fix.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
