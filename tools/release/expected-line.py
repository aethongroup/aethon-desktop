#!/usr/bin/env python3
"""The EXPECTED line, written once.

Two checks printed this line from separate copies of the same arithmetic, and on 2026-12-21 both copies
were wrong in the same way: the excluded count was the whole unlisted list, so "12 of 16 ... | 5
excluded" summed to 17. datum-tv was still named as excluded while its only build row was withheld, so
it was not one of the 16 at all. The line got fixed twice because it was written twice, and the second
copy was only found by going looking after fixing the first. This module exists so the next script that
counts the same things calls it instead of writing a third copy.

The rule the line obeys: every product in the denominator is either expected to have a page row or
excluded with a reason, and a product that is excluded and carries no build row today is named rather
than folded into a number it is not part of. A reader must be able to add the numbers up and land on
the same total.

No options. A script that needs a different sentence needs a different function, not a flag.
"""


def expected_line(feed_products, excluded):
    """Return the EXPECTED line for a feed and the products declared off the page.

    feed_products: the products the feed carries at least one build row for.
    excluded: the products declared deliberately off the page, with a reason.
    """
    feed = sorted(set(feed_products))
    off = set(excluded)
    expected = [p for p in feed if p not in off]
    with_rows = sorted(p for p in off if p in set(feed))
    without_rows = sorted(p for p in off if p not in set(feed))
    n = len(feed)
    line = (f"EXPECTED: {len(expected)} of {n} feed product(s) must have a page row | "
            f"{len(with_rows)} of those {n} excluded with a reason")
    if without_rows:
        line += (f" | {len(without_rows)} excluded product(s) carry no build row today: "
                 f"{', '.join(without_rows)}")
    return line


def _counts(feed_products, excluded):
    """The three counts the line is built from, for the test to hold to the arithmetic."""
    feed = set(feed_products)
    off = set(excluded)
    return (len([p for p in feed if p not in off]),
            len([p for p in off if p in feed]),
            len([p for p in off if p not in feed]),
            len(feed))


def self_test():
    bad = []

    # The shape that was wrong: 16 products with build rows, five declared off the page, one of those
    # five (datum-tv) carrying no build row today.
    feed = [f"p{i}" for i in range(12)] + ["datum-tv"] + ["q1", "q2", "q3"]
    line = expected_line(feed, ["datum-tv", "q1", "q2", "q3", "alhayat"])
    want = ("EXPECTED: 12 of 16 feed product(s) must have a page row | "
            "4 of those 16 excluded with a reason | "
            "1 excluded product(s) carry no build row today: alhayat")
    if line != want:
        bad.append(f"the 2026-12-21 shape does not reproduce\n    got  {line!r}\n    want {want!r}")
    if "5 excluded" in line or "| 5 of those" in line:
        bad.append("the line still counts an exclusion that is not in the denominator")

    # The arithmetic closes in every case: expected + excluded-with-rows is the denominator, and no
    # excluded product without a row is ever added to it.
    cases = [
        ([], []),
        (["a"], []),
        (["a", "b"], ["a", "b"]),
        (["a", "b"], ["a"]),
        (["a", "b"], ["z"]),
        (["a", "b", "c"], ["c", "y", "z"]),
        (feed, ["datum-tv", "q1", "q2", "q3", "alhayat"]),
    ]
    for f, e in cases:
        exp, with_rows, without_rows, n = _counts(f, e)
        if exp + with_rows != n:
            bad.append(f"counts do not close for feed={f} excluded={e}: {exp}+{with_rows}!={n}")
        if with_rows + without_rows != len(set(e)):
            bad.append(f"exclusions are lost or invented for feed={f} excluded={e}")
        if without_rows and "carry no build row today" not in expected_line(f, e):
            bad.append(f"an excluded product with no build row went unnamed for feed={f} excluded={e}")
        if not without_rows and "carry no build row today" in expected_line(f, e):
            bad.append(f"a no-build-row sentence printed when there was none for feed={f} excluded={e}")

    # A product with no build row is never part of the denominator, whatever the exclusion list says.
    if " of 0 feed product(s)" not in expected_line([], ["x", "y"]):
        bad.append("an empty feed did not print a zero denominator")

    if bad:
        for b in bad:
            print(f"FAIL {b}")
        print(f"SELFTEST FAILED: {len(bad)} case(s)")
        return 1
    print("SELFTEST OK: the counts close in 7 cases, the 2026-12-21 shape reproduces exactly, an excluded "
          "product with no build row is named, and a product with no build row never enters the denominator")
    return 0


if __name__ == "__main__":
    import sys
    if sys.argv[1:] == ["--self-test"]:
        raise SystemExit(self_test())
    print("usage: expected-line.py --self-test  (this module is called by the checks, not run against the site)")
    raise SystemExit(2)
