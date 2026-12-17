#!/usr/bin/env python3
"""Proves that the look a release ships is the look that was picked.

A look in this app is a set of colour tokens. `Theme` answers every colour through one, and a debuggable
build can be pointed at a token file so a look can be photographed without a build per look. A release
ignores that file on purpose - a stray file on someone's phone must not move the shipped look - which means
the shipped look lives in `Theme`'s own defaults.

That is exactly where a pick can quietly go missing: the tokens were applied in a token file, the file was
photographed, the frames looked right, and the release still ships the old defaults. This compares the two
and fails on any difference, so "the release carries direction 3" is a line in a log rather than a hope.

Usage: look-check.py --theme <Theme.java> --style <Style.java> --tokens <look.json>

The token file uses the same names Theme does: `"accent": "#FF2BE08B"` is the dark value and
`"accent_light"` the light one, exactly as the runtime style layer reads them.
Exit 0 = the shipped defaults are this look, 1 = they are not, 2 = the inputs could not be read.
"""
import argparse
import os
import re
import sys


def style_constants(path):
    """The named colour constants Style.java holds, so `tok("accent", Style.ACCENT)` can be resolved."""
    out = {}
    try:
        s = open(path, encoding="utf-8").read()
    except OSError:
        return out
    for m in re.finditer(r"public\s+static\s+final\s+int\s+([A-Z][A-Z0-9_]*)\s*=\s*0x([0-9A-Fa-f]{6,8})", s):
        out[m.group(1)] = int(m.group(2), 16)
    return out


def resolve(arg, consts):
    arg = arg.strip()
    m = re.fullmatch(r"0x([0-9A-Fa-f]{6,8})", arg)
    if m:
        v = int(m.group(1), 16)
        return v | 0xFF000000 if len(m.group(1)) == 6 else v
    m = re.fullmatch(r"Style\.([A-Z][A-Z0-9_]*)", arg)
    if m and m.group(1) in consts:
        return consts[m.group(1)]
    return None


def theme_defaults(path, consts):
    """name -> (dark, light or None) for every tok() call in Theme.java."""
    try:
        s = open(path, encoding="utf-8").read()
    except OSError:
        return None
    out = {}
    for m in re.finditer(r"tok\(\s*\"([A-Za-z0-9_]+)\"\s*,\s*([^)]*)\)", s):
        name = m.group(1)
        args = [a for a in m.group(2).split(",") if a.strip()]
        if not args:
            continue
        dark = resolve(args[0], consts)
        light = resolve(args[1], consts) if len(args) > 1 else None
        if dark is None:
            continue
        out[name] = (dark, light)
    return out


def token_file(path):
    """name -> int, from the same shape the runtime style layer reads."""
    out = {}
    try:
        s = open(path, encoding="utf-8").read()
    except OSError:
        return None
    for m in re.finditer(r"\"([A-Za-z0-9_]+)\"\s*:\s*\"#([0-9A-Fa-f]{6,8})\"", s):
        hexv = m.group(2)
        v = int(hexv, 16)
        out[m.group(1)] = v | 0xFF000000 if len(hexv) == 6 else v
    return out


def main(argv):
    ap = argparse.ArgumentParser()
    ap.add_argument("--theme", required=True)
    ap.add_argument("--style", required=True)
    ap.add_argument("--tokens", required=True)
    ap.add_argument("--quiet", action="store_true")
    a = ap.parse_args(argv)

    consts = style_constants(a.style)
    defaults = theme_defaults(a.theme, consts)
    tokens = token_file(a.tokens)
    if defaults is None or tokens is None:
        print("COULD-NOT-MEASURE %s" % (a.theme if defaults is None else a.tokens))
        return 2
    if not tokens:
        print("COULD-NOT-MEASURE %s names no colour token" % a.tokens)
        return 2

    fails = 0
    checked = 0
    for name, want in sorted(tokens.items()):
        base, is_light = (name[:-6], True) if name.endswith("_light") else (name, False)
        if base not in defaults:
            print("FAIL %s: the look sets it and Theme has no default for it, so the release cannot carry it" % name)
            fails += 1
            continue
        dark, light = defaults[base]
        got = light if (is_light and light is not None) else dark
        checked += 1
        if got != want:
            print("FAIL %s: the look says #%08X and the shipped default is #%08X" % (name, want, got))
            fails += 1
        elif not a.quiet:
            print("PASS %s is #%08X, the value the look names" % (name, want))

    print("RESULT %d token(s) checked, %d not carried by the shipped defaults" % (checked + fails, fails))
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
