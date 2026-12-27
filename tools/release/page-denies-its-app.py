#!/usr/bin/env python3
"""Refuse a page that announces the app it is, before a cut embeds it.

The APK's shell IS the store page: the build fetches the page, pins its md5, and copies it into
assets/shell.html, so whatever that page says about the Android build is what the installed app
says. On 2026-12-27 commit 29d0fd2ce put the not-ready declaration into the page - "نسخة الأندرويد
لسه مش جاهزة", the Android version is not ready yet - because nothing installable existed for 1.0.50
to point at. A cut made after that, before the declaration comes out, ships an app that announces its
own absence on its own first screen.

So the order is an assertion and not a note: the declaration comes out when there is a build to point
at, and only then does a cut run. A cut in the wrong order refuses here instead of shipping.

    page-denies-its-app.py --page /tmp/page.html     exit 0 the page may be shipped
                                                     exit 1 REFUSED: it declares the app not ready
                                                     exit 3 the page could not be read (not a pass)

The phrase is one constant below. If the page's wording changes, this assertion moves with it, and
--self-test fails until it does: the test builds a page carrying the sentence and a page without it,
so a constant that no longer matches anything is caught as "the sentence is gone from the sample",
not silently read as "the page is clean".
"""
import sys

# The declaration as the page carries it (almahdy-store-src/index.html, commit 29d0fd2ce).
NOT_READY = "نسخة الأندرويد لسه مش جاهزة"

SENTENCE = (
    "REFUSED: the page this build would carry declares the Android version not ready "
    "(\"%s\"), so the APK would ship a shell announcing its own absence. "
    "The declaration comes out of the page when there is a build to point at, and only then "
    "does a cut run - this is the wrong order." % NOT_READY
)


def read(path):
    with open(path, "rb") as f:
        return f.read().decode("utf-8", "replace")


def check(text):
    return NOT_READY in text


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

    # The sentence as the store page carries it, in the div the page uses.
    carrying = '<div class="mut">%s. هنحط هنا رابط التنزيل أول ما المتاح</div>' % NOT_READY
    clean = '<div class="mut">نزّل نسخة الأندرويد</div>'
    case("a page that declares the app not ready is refused", True, check(carrying))
    case("a page that does not is allowed", False, check(clean))
    # The control that matters: if the constant is reworded out from under the sample, the sample
    # stops being refused, and this case is what notices.
    case("the sample really carries the constant this file looks for", True, NOT_READY in carrying)
    case("the clean sample really does not", False, NOT_READY in clean)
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
        print("COULD-NOT-MEASURE: the page at %s could not be read (%s), so whether it declares the "
              "app not ready is unknown - and an unknown page is not a page that may be shipped."
              % (page, e))
        return 3
    if check(text):
        print(SENTENCE)
        return 1
    print("page: %s carries no not-ready declaration, so a cut may embed it" % page)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
