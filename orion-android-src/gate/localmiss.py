"""Every file the page asks its own bundle for must be in the bundle.

On 0.5.1 the launcher drew 28 grey squares reading "OR". Nothing in the build
noticed, because nothing asked what the page actually requested: orion-icons.js
builds every tile path at runtime, the bundle carried no assets/ directory, every
request came back ERR_FILE_NOT_FOUND, and the page's own image guard turned each
one into something that looked like a design choice. A picture of that screen
cannot tell a missing icon from an ugly icon, so the gate reads the WebView's own
request log instead (netcapture.py writes it).

The failure that matters is a request to the bundle's own origin that did not
come back. That catches the assets someone enumerated and the ones nobody did.

The absence of the log is a FAIL, not a pass: an empty capture, a capture of a
different page, or a log with no local requests in it means this check did not
run, and a check that did not run cannot be green.
"""
import json
import sys
import urllib.parse
import zipfile

# The page moved to https://appassets.androidplatform.net (a WebView refuses getUserMedia on
# file://), so the bundle's own origin is that host now. The old file:// prefix is kept for an
# APK built before the move, so an older artifact can still be checked.
OWN = 'https://appassets.androidplatform.net/assets/www/'
OWN_LEGACY = 'file:///android_asset/www/'


def own(u):
    return str(u).startswith(OWN) or str(u).startswith(OWN_LEGACY)


def fail(msg):
    print('FAIL: ' + msg)
    raise SystemExit(1)


def bundle_carries(apk, url):
    """Is this request's path inside the APK's assets/www?

    The page declares three rel="icon" links against one version token, so a browser starts one
    fetch and aborts it when it resolves the next declaration. That cancellation is the browser
    doing its job, not a file missing from the bundle - but only the bundle can say which. Returns
    None when the URL is not a path under the bundle, so a caller cannot read "unknown" as "present".
    """
    u = url.split('?')[0].split('#')[0]
    rel = None
    for pre in (OWN, OWN_LEGACY):
        if u.startswith(pre):
            rel = urllib.parse.unquote(u[len(pre):])
            break
    if rel is None:
        return None
    with zipfile.ZipFile(apk) as z:
        return ('assets/www/' + rel) in set(z.namelist())


def main():
    path = sys.argv[1] if len(sys.argv) > 1 else 'ev/netlog.json'
    apk = sys.argv[2] if len(sys.argv) > 2 else None
    try:
        with open(path, encoding='utf-8') as f:
            d = json.load(f)
    except Exception as exc:
        fail('no request log at %s (%s), so the bundle was never checked' % (path, exc))

    page = str(d.get('page') or '')
    if not (page.endswith('/assets/www/index.html') or page.endswith('/android_asset/www/index.html')):
        fail('the request log is of %r, not of the app\'s own page, so it says nothing '
             'about this bundle' % (page or 'nothing'))

    requests = [r for r in (d.get('requests') or []) if own(r.get('url', ''))]
    if not requests:
        fail('the page asked its own bundle for nothing in this capture, which cannot be '
             'true of a loaded page; the capture did not work')

    failed = {}
    for f in d.get('failed') or []:
        u = str(f.get('url') or '')
        if own(u):
            failed[u] = f.get('error') or 'failed'
    for k, v in (d.get('responses') or {}).items():
        u = str(v.get('url') or '')
        if own(u) and int(v.get('status') or 0) >= 400:
            failed.setdefault(u, 'HTTP %s' % v.get('status'))

    # An aborted request is only forgiven when the APK is in hand and carries the file: the browser
    # cancels a superseded icon fetch, but a cancellation whose path is not in the bundle is still
    # a file the page will not get. Without an APK path nothing is forgiven, so an invocation that
    # forgets it stays as strict as it was.
    cancelled = {}
    if apk:
        for u in list(failed):
            if 'ERR_ABORTED' in str(failed[u]):
                if bundle_carries(apk, u):
                    cancelled[u] = failed.pop(u)
                else:
                    failed[u] = str(failed[u]) + ' and the bundle does not carry it'

    if failed:
        print('the page asked for %d files it did not get:' % len(failed))
        for u in sorted(failed):
            print('  %s  %s' % (failed[u], u[len(OWN):] if u.startswith(OWN) else u))
        fail('%d of the %d files the page asked its own bundle for are missing from it'
             % (len(failed), len(requests)))

    if cancelled:
        print('note: %d request(s) the browser cancelled itself (ERR_ABORTED) and %s carries: %s'
              % (len(cancelled), apk, ', '.join(sorted(u[len(OWN):] if u.startswith(OWN) else u
                                                        for u in cancelled))))

    print('PASS: the page asked its own bundle for %d files and got every one'
          % len(requests))


if __name__ == '__main__':
    main()
