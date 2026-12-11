"""Make stdout and stderr safe for the text these tools print.

A Windows runner's stdout is cp1252. Every tool in these repos prints file names, product names and
Arabic paths, and on 2026-12-11 one of them raised UnicodeEncodeError on the Arabic sample paths
*after* it had read the page and *before* it wrote build-identity.json - so a release leg died with
"the fetcher exited without saying which files it compared", which reads like a network failure and
was a printing bug.

Importing this module hardens the streams, so a tool gets the guard by importing the same thing
rather than by remembering:

    import utf8stdio  # noqa: F401  - stdout/stderr are UTF-8 with backslashreplace

Tools whose import path makes that awkward call harden() instead, or do the same two lines by hand;
tools/ci/lint-utf8-stdout.py accepts any of the three and fails a new tool that prints non-ASCII
text with none of them.
"""
import sys


def harden():
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding='utf-8', errors='backslashreplace')
        except Exception:
            # A stream that is not a TextIOWrapper (a pipe wrapper, a test double) cannot be
            # reconfigured, and it is also the case where nothing needs it.
            pass


harden()
