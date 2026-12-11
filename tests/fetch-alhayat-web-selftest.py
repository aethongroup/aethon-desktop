#!/usr/bin/env python3
"""Self-test for alhayat-desktop/fetch-alhayat-web.py's reference sweep.

The fetcher reads the files a package must carry from the page's markup. The page also carries
script text that holds sample markup on purpose: the HTML course teaches what a link and a picture
are by showing the tags as the lesson's own text. alhayat-web-2.6.8 shipped that lesson and a regex
over the whole page read five samples as files, refusing a cut whose real references were three and
all present.

Both directions are asserted here, because a guard loosened in one direction is not a guard:
  * a sample string inside script text is not a reference, and does not fail the fetch;
  * a real reference missing from the served tree still fails it, after script text is stripped;
  * a path that appears both in script text and in markup counts once;
  * the app's own index.html served as another page (the fallback) still fails;
  * a page that does not match the pin still fails.
It also asserts the run prints what it counted and what it skipped, so a green says what it looked at.

Run: python3 tests/fetch-alhayat-web-selftest.py
"""
# A cp1252 stdout raises UnicodeEncodeError on the Arabic paths and names these tools print, after the
# work is done and before the record is written. Importing the shared guard keeps the run alive and the
# log readable; tools/ci/lint-utf8-stdout.py fails a new tool that prints non-ASCII text without it.
import sys as _sys
for _stream in (_sys.stdout, _sys.stderr):
    try:
        _stream.reconfigure(encoding='utf-8', errors='backslashreplace')
    except Exception:
        pass
import contextlib
import functools
import re
import hashlib
import http.server
import importlib.util
import io
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import threading

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FETCHER = os.path.join(ROOT, 'alhayat-desktop', 'fetch-alhayat-web.py')
STAMP = 'alhayat-web-selftest'

# The lesson text that 2.6.8 actually ships, in both languages, plus the example pair. Five distinct
# paths come out of these strings; none of them is a file.
LESSON = """<script>
const course = {
  body: {
    ar: ['الرابط <a href="العنوان">نص</a>. الـ href هو مكان الرابط.',
         'الصورة <img src="مكان الصورة" alt="وصف">. الـ alt بيتقرأ لو الصورة مش موجودة.'],
    en: ['A link is <a href="address">text</a>. The href is where it goes.',
         'A picture is <img src="where the picture is" alt="description">.']
  },
  example: {
    ar: ['<a href="https://example.com">افتح الموقع</a>', '<img src="logo.png" alt="شعار المركز">'],
    en: ['<a href="https://example.com">Open the site</a>', '<img src="logo.png" alt="The logo">']
  }
};
</script>"""


def page(extra_markup='', extra_script=''):
    return ('<!doctype html>\n<html><head><meta charset="utf-8">\n'
            '<meta name="build" content="%s">\n'
            '<link rel="manifest" href="manifest.webmanifest">\n'
            '%s</head>\n<body>\n'
            '<p><a id="link-privacy" href="/privacy/">الخصوصية</a> · '
            '<a id="link-terms" href="/terms/">الشروط</a></p>\n'
            '%s\n%s\n</body></html>\n' % (STAMP, extra_markup, LESSON, extra_script)).encode('utf-8')


class Fixture:
    """A served tree on 127.0.0.1, so the fetcher talks to a real HTTP server."""

    def __init__(self, root):
        self.root = root
        handler = functools.partial(Quiet, directory=root)
        self.httpd = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler)
        self.port = self.httpd.server_address[1]
        self.thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)
        self.thread.start()

    @property
    def site(self):
        return 'http://127.0.0.1:%d' % self.port

    def close(self):
        self.httpd.shutdown()
        self.httpd.server_close()


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def write(root, rel, body):
    path = os.path.join(root, rel)
    os.makedirs(os.path.dirname(path) or root, exist_ok=True)
    with open(path, 'wb') as f:
        f.write(body if isinstance(body, bytes) else body.encode('utf-8'))


def run(site, dest, pin=None):
    """Run the fetcher against a fixture, with the pin set to whatever the fixture serves."""
    spec = importlib.util.spec_from_file_location('fetch_alhayat_selftest', FETCHER)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    if pin is None:
        body = _served(site)
        pin = {'sha': hashlib.sha256(body).hexdigest(), 'bytes': len(body), 'stamp': STAMP}
    mod.PINNED_SHA256 = pin['sha']
    mod.PINNED_BYTES = pin['bytes']
    mod.PINNED_STAMP = pin['stamp']
    argv = sys.argv
    sys.argv = ['fetch-alhayat-web.py', site, dest]
    out = io.StringIO()
    code = 0
    try:
        with contextlib.redirect_stdout(out):
            mod.main()
    except SystemExit as e:
        code = e.code if isinstance(e.code, int) else 1
    finally:
        sys.argv = argv
    return code, out.getvalue()


def _served(site):
    import urllib.request
    with urllib.request.urlopen(site + '/') as r:
        return r.read()


FAILS = []


def check(name, cond, detail=''):
    if cond:
        print('PASS  %s' % name)
    else:
        print('FAIL  %s%s' % (name, (': ' + detail) if detail else ''))
        FAILS.append(name)


def case_clean(tmp):
    """The shipped shape: three real references in markup, five samples in script text."""
    root = os.path.join(tmp, 'clean')
    write(root, 'index.html', page())
    write(root, 'manifest.webmanifest', '{"name":"alhayat"}\n')
    write(root, 'privacy/index.html', '<html><body>privacy</body></html>\n')
    write(root, 'terms/index.html', '<html><body>terms</body></html>\n')
    fx = Fixture(root)
    try:
        dest = os.path.join(tmp, 'out-clean')
        code, out = run(fx.site, dest)
        check('clean page: the fetch succeeds', code == 0, out.strip().splitlines()[-1] if out else 'no output')
        check('clean page: it prints 3 from markup and 5 skipped',
              'references: 3 from markup, 5 skipped inside script text' in out, out)
        for sample in ('/العنوان', '/مكان الصورة', '/address', '/where the picture is', '/logo.png'):
            check('clean page: %s is named as skipped, not fetched' % sample,
                  ('skipped %-40s inside script text, not markup' % sample) in out, out)
        ident = open(os.path.join(dest, 'build-identity.json'), encoding='utf-8').read()
        paths = [p for p in ('manifest.webmanifest', 'privacy/index.html', 'terms/index.html')]
        check('clean page: the three real references were fetched',
              all('"%s"' % p in ident for p in paths), ident)
        for sample in ('logo.png', 'address', 'where the picture is'):
            check('clean page: %r is not in the packaged tree' % sample,
                  ('"%s"' % sample) not in ident, ident)
    finally:
        fx.close()


def case_missing_real_asset(tmp):
    """Script stripping must not turn a real missing file into a pass."""
    root = os.path.join(tmp, 'missing')
    write(root, 'index.html', page(extra_markup='<link rel="icon" href="missing.png">\n'))
    write(root, 'manifest.webmanifest', '{"name":"alhayat"}\n')
    write(root, 'privacy/index.html', '<html><body>privacy</body></html>\n')
    write(root, 'terms/index.html', '<html><body>terms</body></html>\n')
    fx = Fixture(root)
    try:
        code, out = run(fx.site, os.path.join(tmp, 'out-missing'))
        check('missing real asset: the fetch fails', code != 0, out)
        check('missing real asset: it names the file', '/missing.png' in out and 'HTTP 404' in out, out)
        check('missing real asset: it still reports 4 from markup, 5 skipped',
              'references: 4 from markup, 5 skipped inside script text' in out, out)
        check('missing real asset: the failure is the asset sweep, not the pin',
              'file(s) the page references could not be fetched' in out, out)
    finally:
        fx.close()


def case_both_places(tmp):
    """A path in script text and in markup is one reference, and it is fetched."""
    root = os.path.join(tmp, 'both')
    write(root, 'index.html', page(extra_markup='<link rel="icon" href="logo.png">\n'))
    write(root, 'manifest.webmanifest', '{"name":"alhayat"}\n')
    write(root, 'privacy/index.html', '<html><body>privacy</body></html>\n')
    write(root, 'terms/index.html', '<html><body>terms</body></html>\n')
    write(root, 'logo.png', b'\x89PNG\r\n\x1a\n')
    fx = Fixture(root)
    try:
        dest = os.path.join(tmp, 'out-both')
        code, out = run(fx.site, dest)
        check('both places: the fetch succeeds', code == 0, out)
        check('both places: 4 from markup and 4 skipped, so logo.png is counted once',
              'references: 4 from markup, 4 skipped inside script text' in out, out)
        check('both places: logo.png is not listed as skipped',
              'skipped /logo.png' not in out, out)
        ident = open(os.path.join(dest, 'build-identity.json'), encoding='utf-8').read()
        check('both places: logo.png is fetched exactly once', ident.count('"logo.png"') == 1, ident)
    finally:
        fx.close()


def case_fallback(tmp):
    """The app's own index.html served as another page is still refused."""
    root = os.path.join(tmp, 'fallback')
    body = page()
    write(root, 'index.html', body)
    write(root, 'manifest.webmanifest', '{"name":"alhayat"}\n')
    write(root, 'privacy/index.html', body)
    write(root, 'terms/index.html', '<html><body>terms</body></html>\n')
    fx = Fixture(root)
    try:
        code, out = run(fx.site, os.path.join(tmp, 'out-fallback'))
        check('fallback: the fetch fails', code != 0, out)
        check('fallback: it says the site answered the app index.html',
              'the fallback' in out, out)
    finally:
        fx.close()


def case_narrow_stdout(tmp):
    """The run must survive a stdout that cannot encode the paths it prints.

    On 2026-12-11 a Windows runner's cp1252 stdout raised UnicodeEncodeError on the Arabic sample
    paths after the page had been read and before build-identity.json was written, so the leg died
    with "the fetcher exited without saying which files it compared". The log is read as UTF-8
    everywhere it lands; this runs the fetcher as a real process with a deliberately narrow
    PYTHONIOENCODING and expects it to finish.
    """
    root = os.path.join(tmp, 'narrow')
    write(root, 'index.html', page())
    write(root, 'manifest.webmanifest', '{"name":"alhayat"}\n')
    write(root, 'privacy/index.html', '<html><body>privacy</body></html>\n')
    write(root, 'terms/index.html', '<html><body>terms</body></html>\n')
    fx = Fixture(root)
    try:
        body = _served(fx.site)
        src = open(FETCHER, encoding='utf-8').read()
        src = re.sub(r"PINNED_SHA256 = '[^']*'", "PINNED_SHA256 = '%s'" % hashlib.sha256(body).hexdigest(), src, count=1)
        src = re.sub(r'PINNED_BYTES = \d+', 'PINNED_BYTES = %d' % len(body), src, count=1)
        src = re.sub(r"PINNED_STAMP = '[^']*'", "PINNED_STAMP = '%s'" % STAMP, src, count=1)
        patched = os.path.join(tmp, 'narrow-fetcher.py')
        with open(patched, 'w', encoding='utf-8') as f:
            f.write(src)
        dest = os.path.join(tmp, 'out-narrow')
        env = dict(os.environ, PYTHONIOENCODING='ascii', LC_ALL='C', LANG='C')
        r = subprocess.run([sys.executable, patched, fx.site, dest], capture_output=True, env=env)
        out = r.stdout.decode('utf-8', 'replace') + r.stderr.decode('utf-8', 'replace')
        check('narrow stdout: the fetch finishes on a stdout that cannot encode the paths',
              r.returncode == 0, out.strip().splitlines()[-1] if out else 'no output')
        check('narrow stdout: it still reports both counts',
              'references: 3 from markup, 5 skipped inside script text' in out, out)
        check('narrow stdout: build-identity.json was written',
              os.path.exists(os.path.join(dest, 'build-identity.json')), out)
    finally:
        fx.close()


def case_pin(tmp):
    """A page that does not match the pin is still refused."""
    root = os.path.join(tmp, 'pin')
    write(root, 'index.html', page())
    write(root, 'manifest.webmanifest', '{"name":"alhayat"}\n')
    write(root, 'privacy/index.html', '<html><body>privacy</body></html>\n')
    write(root, 'terms/index.html', '<html><body>terms</body></html>\n')
    fx = Fixture(root)
    try:
        code, out = run(fx.site, os.path.join(tmp, 'out-pin'),
                        pin={'sha': '0' * 64, 'bytes': 1, 'stamp': STAMP})
        check('pin: a page that is not the pinned build fails', code != 0, out)
        check('pin: it says the served page did not match the tested build',
              'did not match the tested build' in out, out)
    finally:
        fx.close()


def main():
    if not os.path.exists(FETCHER):
        print('COULD-NOT-RUN: the fetcher is not at %s' % FETCHER)
        return 3
    tmp = tempfile.mkdtemp(prefix='fetch-alhayat-selftest-')
    try:
        case_clean(tmp)
        case_missing_real_asset(tmp)
        case_both_places(tmp)
        case_fallback(tmp)
        case_narrow_stdout(tmp)
        case_pin(tmp)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    print()
    if FAILS:
        print('%d case(s) FAILED: %s' % (len(FAILS), ', '.join(FAILS)))
        return 1
    print('all cases PASS')
    return 0


if __name__ == '__main__':
    sys.exit(main())
