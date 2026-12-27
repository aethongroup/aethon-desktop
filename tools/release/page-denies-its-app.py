#!/usr/bin/env python3
"""Refuse a page that denies its app, before a cut embeds it.

The APK's shell IS the store page: the build fetches the page, pins its md5, and copies it into
assets/shell.html, so whatever that page says about the Android build is what the installed app says.
A page that says "there is nothing to install" while a cut is trying to ship one is a contradiction
worth stopping: the app would announce its own absence on its own first screen.

The line this draws is between a page that STATES its availability and a page that READS it:

  * a page that reads the feed (datum-dl's /version/<product>/<os>) may show either the download or
    the not-ready line, because the feed decides - there is nothing written by hand for a person to
    forget to remove, and no wrong order to make;
  * a page that carries the not-ready sentence WITHOUT reading the feed has written that state down
    by hand, and a cut may not embed it;
  * a page that does neither cannot be told apart from either, and an unknown page is not a page that
    may be shipped.

    page-denies-its-app.py --page /tmp/page.html   exit 0 may be shipped (it reads the feed)
                                                   exit 1 REFUSED: a hand-written denial
                                                   exit 3 the page could not be read, or says neither

Measured 2026-12-27: the store page's own card already derives from the feed (readApk/instCard in
index.src.html) and was allowed; the same page with its feed read removed is refused. The earlier
version of this file matched the sentence alone and refused the deriving page too, which would have
stopped every cut for a sentence that is only a template.
"""
import sys

# The declaration as the page renders it when the feed has no build (almahdy-store-src/index.src.html).
NOT_READY = "نسخة الأندرويد لسه مش جاهزة"

# The feed read. This is what makes the page's state derived rather than written: the card asks
# datum-dl which build exists and shows that, or says there is none.
FEED = "datum-dl.pages.dev/version/"

REFUSED = (
    "REFUSED: this page writes down that the Android version is not ready (\"%s\") and does not read "
    "the feed, so a cut made from it would ship a shell announcing its own absence. Let the page read "
    "datum-dl's /version/ endpoint and show the download when the feed has one - then there is nothing "
    "to remember to remove and this refusal cannot be needed." % NOT_READY
)

UNKNOWN = (
    "COULD-NOT-MEASURE: this page carries neither a feed read nor the not-ready sentence, so it cannot "
    "be told apart from a page that denies the app. An unknown page is not a page that may be shipped."
)


def read(path):
    with open(path, "rb") as f:
        return f.read().decode("utf-8", "replace")


def verdict(text):
    """0 = reads the feed, 1 = hand-written denial, 3 = neither."""
    if FEED in text:
        return 0
    if NOT_READY in text:
        return 1
    return 3


def self_test():
    ok = total = 0

    def case(name, want, got):
        nonlocal ok, total
        total += 1
        if got == want:
            ok += 1
            print("PASS self-test: %s" % name)
        else:
            print("FAIL self-test: %s: got %r, wanted %r" % (name, got, want))

    # The shape the store page has: a card that reads the feed and renders either branch.
    deriving = (
        "async function readApk(){const r=await fetch('https://datum-dl.pages.dev/version/almahdy/android')}"
        "function instCard(){b='<div class=\"mut\">%s. هنحط هنا رابط التنزيل أول ما الملف ينزل.</div>'}" % NOT_READY
    )
    # The shape a page must not have: the same sentence, written down, with nothing read.
    hand_written = '<div class="mut">%s. هنحط هنا رابط التنزيل أول ما الملف ينزل.</div>' % NOT_READY
    neutral = '<div class="mut">أهلاً بيك</div>'

    case("a page that reads the feed may render the not-ready branch", 0, verdict(deriving))
    case("a page that writes the denial down and reads nothing is refused", 1, verdict(hand_written))
    case("a page that says neither is could-not-measure, not a pass", 3, verdict(neutral))
    # The controls that keep the above from passing for the wrong reason.
    case("the deriving sample really carries the sentence it is allowed to carry", True, NOT_READY in deriving)
    case("the hand-written sample really carries no feed read", False, FEED in hand_written)
    case("the neutral sample carries neither", True, NOT_READY not in neutral and FEED not in neutral)

    print("self-test: %d/%d" % (ok, total))
    return 0 if ok == total else 1


def main(argv):
    if "--self-test" in argv:
        return self_test()
    page = None
    for i, a in enumerate(argv):
        if a == "--page" and i + 1 < len(argv):
            page = argv[i + 1]
    if not page:
        print("usage: page-denies-its-app.py --page <file> | --self-test", file=sys.stderr)
        return 2
    try:
        text = read(page)
    except OSError as e:
        print("COULD-NOT-MEASURE: the page at %s could not be read (%s), so whether it denies its app is "
              "unknown - and an unknown page is not a page that may be shipped." % (page, e))
        return 3
    v = verdict(text)
    if v == 0:
        print("page: %s reads the feed, so its Android state is derived and a cut may embed it" % page)
        return 0
    print(REFUSED if v == 1 else UNKNOWN)
    return v


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
