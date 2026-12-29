#!/usr/bin/env python3
"""Take the module out of what `wrangler pages functions build --outfile` writes.

MEASURED 2026-12-29: wrangler@3's build writes a MULTIPART BODY to the outfile, not a JavaScript module - a
preamble of `Content-Disposition: form-data; name="metadata"` lines, then the module, then a closing
`------formdata-...--` boundary. Uploading that file as a site asset does not fail loudly: Cloudflare serves the
project and the handler never runs, so every missing path answers the page again and the site reads healthy. That
is how the first dashboard upload of this project went wrong, and it is why the deploy path compiles the handler
and parses it here instead of trusting the file wrangler wrote.

The module starts at the first line beginning `var __defProp` and ends at the last boundary line. If either
marker is missing the answer is exit 3 with the reason - a handler that could not be extracted is not a handler,
and shipping the site without one must not look like a success.
"""
import sys


def main(argv):
    if len(argv) != 3:
        print("usage: extract-worker.py <wrangler-outfile> <out.js>", file=sys.stderr)
        return 3
    src, dst = argv[1], argv[2]
    try:
        with open(src, "r", encoding="utf-8", errors="replace") as fh:
            lines = fh.read().split("\n")
    except OSError as exc:
        print("COULD-NOT-MEASURE: the wrangler outfile could not be read (%s)." % exc)
        return 3
    start = next((i for i, line in enumerate(lines) if line.startswith("var __defProp")), None)
    if start is None:
        print("COULD-NOT-MEASURE: no module was found in the wrangler outfile - it carries no `var __defProp` line.")
        print("  first line: %s" % (lines[0][:120] if lines else "<empty>"))
        return 3
    end = len(lines)
    for i in range(len(lines) - 1, start, -1):
        if lines[i].startswith("------formdata-"):
            end = i
            break
    body = "\n".join(lines[start:end]).rstrip() + "\n"
    if len(body) < 1000:
        print("COULD-NOT-MEASURE: the extracted module is %d bytes, too small to be the handler." % len(body))
        return 3
    with open(dst, "w", encoding="utf-8") as fh:
        fh.write(body)
    print("extracted handler: %d bytes -> %s" % (len(body), dst))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
