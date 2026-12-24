#!/usr/bin/env python3
"""Count a name where a user can read it: text nodes and <title>, never a URL or a comment.

Why: the device gate counted the shipped page with grep, so a hostname inside an href
(datum-dl.pages.dev, datum-legal.pages.dev) read as if the brand were on the screen. The rule is
about what a user sees. A page that draws the name still fails; a page that only points at a host
whose name happens to contain the word does not.

Usage: rendered-name.py PAGE 'datum|داتوم'
Prints one integer and exits 0, or prints COULD-NOT-RUN: ... and exits 3.
"""
import re
import sys
from html.parser import HTMLParser

SKIP = {"script", "style", "noscript", "template"}


class Text(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.depth = 0
        self.parts = []

    def handle_starttag(self, tag, attrs):
        if tag in SKIP:
            self.depth += 1

    def handle_endtag(self, tag):
        if tag in SKIP and self.depth:
            self.depth -= 1

    def handle_data(self, data):
        if self.depth == 0:
            self.parts.append(data)


def main():
    if len(sys.argv) != 3:
        print("COULD-NOT-RUN: usage: rendered-name.py PAGE PATTERN")
        return 3
    path, pattern = sys.argv[1], sys.argv[2]
    try:
        raw = open(path, encoding="utf-8", errors="replace").read()
    except OSError as e:
        print("COULD-NOT-RUN: %s" % e)
        return 3
    p = Text()
    try:
        p.feed(raw)
        p.close()
    except Exception as e:  # a parser that dies must not read as a page with no name
        print("COULD-NOT-RUN: the page could not be parsed: %s" % e)
        return 3
    text = " ".join(p.parts)
    try:
        n = len(re.findall(pattern, text, re.I))
    except re.error as e:
        print("COULD-NOT-RUN: bad pattern %r: %s" % (pattern, e))
        return 3
    print(n)
    return 0


if __name__ == "__main__":
    sys.exit(main())
