#!/usr/bin/env python3
"""style-contrast.py - does this token set leave the screen readable?

Why this exists: a token set can be applied perfectly and still make the app unusable. The probe set that
proved the runtime style layer in run 49030440732 did exactly that - the Paste button came out white with a
magenta label, the Recent titles went near-invisible, and the Library link washed out - while every check
the gate had said PASS. "The tokens were applied" and "the look can be read" are two different questions,
and this is the second one.

What it measures: the foreground/background pairs the look actually produces, in both modes, and the worst
WCAG contrast ratio among them with the two colours that produced it. Values come from Theme.java's own
defaults (read out of the source, so there is one place they live) overridden by the token set, with the
same rules the app applies: <token> is the dark value and <token>_light the light one, and a token with no
suffix is the value in both modes.

  python3 style-contrast.py <Theme.java> <token-set.json> [--json]

Exit 0 when every pair is readable, 1 when any is not, 2 when the measurement could not be made.
"""
import json
import re
import sys

# The pairs a screen is read through. A pair below its threshold is a screen that stops being legible, and
# the thresholds are WCAG's own: 4.5:1 for text, 3:1 for a large or non-text element.
PAIRS = [
    ("body text on the window", "text", "bgTop", 4.5),
    ("body text on the window's foot", "text", "bgBottom", 4.5),
    ("muted text on the window", "dim", "bgTop", 4.5),
    ("the accent label on its fill", "onAccent", "accent", 4.5),
    ("the accent on the page", "accent", "bgTop", 3.0),
    ("the sheet's card on the window", "sheetBg", "bgTop", 1.0),  # a surface, not text: measured, not judged
]


def srgb_channel(v):
    c = v / 255.0
    return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4


def luminance(rgb):
    r, g, b = rgb
    return 0.2126 * srgb_channel(r) + 0.7152 * srgb_channel(g) + 0.0722 * srgb_channel(b)


def over(fg, bg):
    """A colour with alpha, composited over another colour."""
    a = fg[3] / 255.0
    return tuple(int(round(a * fg[i] + (1 - a) * bg[i])) for i in range(3))


def rgba(v):
    return ((v >> 16) & 0xFF, (v >> 8) & 0xFF, v & 0xFF, (v >> 24) & 0xFF)


def hexof(c):
    return "#%02X%02X%02X" % (c[0], c[1], c[2]) + ("" if c[3] == 255 else "/%02X" % c[3])


def ratio(fg, bg):
    """The worst of the two backdrops: the window sits over a wallpaper nobody controls, so an alpha
    colour is measured over black and over white and the worse ratio is the one reported."""
    worst = None
    for base in ((0, 0, 0), (255, 255, 255)):
        b = over(bg, base + (255,))
        f = over(fg, b + (255,))
        l1, l2 = luminance(f), luminance(b)
        if l1 < l2:
            l1, l2 = l2, l1
        r = (l1 + 0.05) / (l2 + 0.05)
        if worst is None or r < worst:
            worst = r
    return worst


def style_constants(theme_path):
    """The named colours Theme.java refers to as Style.NAME, read from the Style.java beside it.

    WHY THIS IS HERE. Measured 2026-12-29, run 52556079644: the probe read NO text pair out of the theme - every one
    "not in the theme" - because Theme.java's defaults are `tok("text", Style.NIGHT_TEXT, 0xFF0F1113)`, and this reader
    only accepted a literal `0x........` as the dark value. So the theme moved to named constants in Style.java and the
    reader kept its old assumption, which is the same shape as every other blind reader in this fleet: it did not fail,
    it silently measured nothing and said the look was unjudgeable. A constant that cannot be resolved is named in the
    error rather than dropped, because a token silently missing is a pair silently unmeasured.
    """
    import os
    src_path = os.path.join(os.path.dirname(os.path.abspath(theme_path)), 'Style.java')
    if not os.path.exists(src_path):
        return {}, src_path
    src = open(src_path, encoding='utf-8').read()
    consts = {m.group(1): int(m.group(2), 16)
              for m in re.finditer(r'([A-Z][A-Z0-9_]*)\s*=\s*(0x[0-9A-Fa-f]{8})', src)}
    return consts, src_path


def theme_defaults(path):
    """The token defaults, read out of Theme.java: tok("name", dark[, light]).

    The dark value is either a literal or a Style.NAME constant, and the light value the same - Theme.java uses both
    forms, and a reader that accepts only one of them reads half a theme without saying so.
    """
    src = open(path, encoding="utf-8").read()
    consts, consts_path = style_constants(path)
    value = r'(0x[0-9A-Fa-f]{8}|Style\.[A-Z][A-Z0-9_]*)'
    out = {}
    unresolved = []
    for m in re.finditer(r'tok\("([A-Za-z0-9_]+)"\s*,\s*' + value + r'(?:\s*,\s*' + value + r')?\s*\)', src):
        name, dark, light = m.group(1), m.group(2), m.group(3)

        def num(v):
            if v is None:
                return None
            if v.startswith('0x'):
                return int(v, 16)
            const = v.split('.', 1)[1]
            if const in consts:
                return consts[const]
            unresolved.append('%s (%s not in %s)' % (v, const, consts_path))
            return None

        d = num(dark)
        l = num(light)
        if d is None:
            continue
        out[name] = (d, l)
    if unresolved:
        print('NOTE: these token defaults name a constant this reader could not find, so those tokens were not read: '
              + ', '.join(sorted(set(unresolved))), file=sys.stderr)
    return out


def effective(defaults, tokens, dark):
    """What the app would answer for every token in one mode."""
    out = {}
    for name, (dv, lv) in defaults.items():
        if tokens:
            key = name if dark else name + "_light"
            v = tokens.get(key)
            if v is None:
                v = tokens.get(name)
            if v is not None:
                out[name] = v
                continue
        out[name] = dv if dark else (lv if lv is not None else dv)
    return out


def main():
    if len(sys.argv) < 3:
        print("usage: style-contrast.py <Theme.java> <token-set.json> [--json]", file=sys.stderr)
        return 2
    theme, tokens_path = sys.argv[1], sys.argv[2]
    as_json = "--json" in sys.argv
    try:
        defaults = theme_defaults(theme)
    except OSError as e:
        print("COULD-NOT-MEASURE: %s could not be read (%s), so the pairs a look produces were not measured" % (theme, e))
        return 2
    if not defaults:
        print("COULD-NOT-MEASURE: no tok(\"name\", 0x...) defaults could be read out of %s, so there is nothing to compare a token set against" % theme)
        return 2
    try:
        tokens = json.load(open(tokens_path, encoding="utf-8"))
    except (OSError, ValueError) as e:
        print("COULD-NOT-MEASURE: the token set %s could not be read as JSON (%s)" % (tokens_path, e))
        return 2
    colours = {}
    for k, v in tokens.items():
        if isinstance(v, str) and re.fullmatch(r"#[0-9A-Fa-f]{6,8}", v):
            h = v[1:]
            colours[k] = int(h, 16) | (0xFF000000 if len(h) == 6 else 0)
    name = tokens.get("name") or tokens_path.rsplit("/", 1)[-1]

    rows, worst = [], None
    for dark in (True, False):
        eff = effective(defaults, colours, dark)
        mode = "dark" if dark else "light"
        for label, fg, bg, floor in PAIRS:
            if fg not in eff or bg not in eff:
                rows.append((mode, label, None, floor, "not in the theme"))
                continue
            f, b = rgba(eff[fg]), rgba(eff[bg])
            r = ratio(f, b)
            rows.append((mode, label, r, floor, "%s on %s" % (hexof(f), hexof(b))))
            if floor > 1.0 and (worst is None or r < worst[2]):
                worst = (mode, label, r, floor, "%s on %s" % (hexof(f), hexof(b)))

    if as_json:
        print(json.dumps({"name": name, "rows": [
            {"mode": m, "pair": l, "ratio": (round(r, 2) if r is not None else None), "floor": f, "colours": c}
            for m, l, r, f, c in rows], "worst": ({"mode": worst[0], "pair": worst[1], "ratio": round(worst[2], 2),
                                                   "floor": worst[3], "colours": worst[4]} if worst else None)}))
    else:
        print("=== contrast for '%s'" % name)
        for m, l, r, f, c in rows:
            if r is None:
                print("  %-5s %-32s %s" % (m, l, c))
            else:
                print("  %-5s %-32s %5.2f:1 (floor %.1f) %s" % (m, l, r, f, c))

    if worst is None:
        print("COULD-NOT-MEASURE: no text pair could be read out of the theme, so this look was not judged")
        return 2
    if worst[2] < worst[3]:
        print("REJECTED: '%s' takes %s in %s to %.2f:1 (%s), below the %.1f:1 a person needs to read it"
              % (name, worst[1], worst[0], worst[2], worst[4], worst[3]))
        return 1
    print("PASS: '%s' is readable in both modes; its worst pair is %s in %s at %.2f:1 (%s), floor %.1f:1"
          % (name, worst[1], worst[0], worst[2], worst[4], worst[3]))
    return 0


if __name__ == "__main__":
    sys.exit(main())
