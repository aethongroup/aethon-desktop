#!/usr/bin/env python3
"""Everything the shipped app asks for must actually be inside the package.

Why this exists: Nur Android 1.0.2 shipped with 192 files stamped nur-web-v94 while the live
deployment was v160 with 300. assets/www/index.html named thirteen scripts and twelve of them were
not in the APK - data/index.js, story-meta.js, norm.js, hifz.js, prayer.js, mushaf-ui.js and the
rest - so the shell painted its own "the content could not load" line and stopped there. Nothing
crashed and nothing was blocked: the app was missing its own content, and no check asked whether the
page it shipped could load. Every check the pipeline had compared the tree to a manifest, and a
manifest describes whatever tree it was cut from, so a partial tree passes every one of them.

This asks the package itself, three ways:
  1. the page that is really in assets/www - every src, every href, every asset path;
  2. the web app manifest it links - every icon and screenshot that manifest names;
  3. the service worker's precache list - every path the worker promises to cache, because a
     missing one fails its install event and the app never gets an offline shell.
and, when given one, the deployment manifest: every file it names must be in the package.

One packaging rule is applied here, and only here: AAPT strips a .gz suffix and stores the
decompressed bytes, so the mirror carries <path>.gz as <path>.bin and the wrapper's asset loader
maps a request for <path>.gz to <path>.gz.bin. A reference to a .gz therefore resolves to the .bin
name as well, and the manifest comparison compares against the packaged name. A checker without
this rule reports the eight .json.gz files of a correct Nur package as absent.

Usage:
  check-www-refs.py <dir> [--page index.html] [--manifest nur-files.json] [--expect-stamp STAMP]
  check-www-refs.py --apk Nour.apk [--manifest nur-files.json] [--expect-stamp STAMP]

  --apk reads assets/www straight out of the zip; nothing is extracted.

Exit 0 only when every reference resolves and every manifest file is present.
Exit 1 when anything is missing, or when the page names nothing at all - an empty answer is not a
pass, it is a check that cannot answer for the package.
Exit 2 when there is nothing to check (no such directory or APK, no assets/www in it, no page).
"""
import argparse
import json
import os
import re
import sys
import zipfile
from urllib.parse import urlparse

SKIP_SCHEMES = ('http', 'https', 'data', 'mailto', 'tel', 'javascript', 'blob', 'about', 'chrome')
REF_RE = re.compile(r'(?:src|href)\s*=\s*["\']([^"\']+)["\']', re.I)
STAMP_RE = re.compile(r'<meta\s+name=["\']build["\']\s+content=["\']([^"\']+)["\']', re.I)
FILE_RE = re.compile(r'^[A-Za-z0-9_@./+-]+\.(?:js|mjs|css|html|json|webmanifest|png|jpe?g|svg|webp|ico|woff2?|ttf|mp3|m4a|ogg|wav|txt|wasm)$')


class DirPackage(object):
    def __init__(self, root):
        self.root = root
        self.note = 'dir:%s' % root

    def exists(self, rel):
        if os.path.exists(os.path.join(self.root, rel)):
            return True
        return rel.endswith('.gz') and os.path.exists(os.path.join(self.root, rel + '.bin'))

    def read(self, rel):
        with open(os.path.join(self.root, rel), 'rb') as fh:
            return fh.read()

    def count(self):
        n = 0
        for _dirpath, _dirs, files in os.walk(self.root):
            n += len(files)
        return n


class ApkPackage(object):
    def __init__(self, apk, prefix='assets/www/'):
        self.apk = apk
        self.prefix = prefix
        with zipfile.ZipFile(apk) as z:
            self.names = set(n for n in z.namelist() if n.startswith(prefix) and not n.endswith('/'))
        self.rel = set(n[len(prefix):] for n in self.names)
        self.note = 'apk:%s (%s)' % (os.path.basename(apk), prefix.rstrip('/'))

    def exists(self, rel):
        if rel in self.rel:
            return True
        return rel.endswith('.gz') and (rel + '.bin') in self.rel

    def read(self, rel):
        with zipfile.ZipFile(self.apk) as z:
            return z.read(self.prefix + rel)

    def count(self):
        return len(self.rel)


def packaged_name(path):
    """The name a manifest path carries inside the package."""
    return path + '.bin' if path.endswith('.gz') else path


def resolve(raw):
    """The package-relative path a reference names, or None when it is not a file in the package."""
    raw = raw.strip()
    if not raw or raw.startswith('#'):
        return None
    parsed = urlparse(raw)
    if parsed.scheme and parsed.scheme.lower() in SKIP_SCHEMES:
        return None
    if not parsed.scheme and raw.startswith('//'):
        return None
    path = parsed.path
    if not path or path == '/':
        return None
    rel = path.lstrip('/') if path.startswith('/') else path
    return os.path.normpath(rel).replace(os.sep, '/')


def page_refs(html):
    return [m.group(1) for m in REF_RE.finditer(html)]


def manifest_refs(pkg, html):
    """The icons a web app manifest names, when the page links one."""
    out = []
    for raw in page_refs(html):
        rel = resolve(raw)
        if not rel or not rel.endswith('.webmanifest') or not pkg.exists(rel):
            continue
        try:
            data = json.loads(pkg.read(rel).decode('utf-8', 'replace'))
        except Exception:
            continue
        for key in ('icons', 'screenshots', 'shortcuts'):
            for item in data.get(key) or []:
                if isinstance(item, dict):
                    for k in ('src', 'url'):
                        if item.get(k):
                            out.append(item[k])
                    for icon in item.get('icons') or []:
                        if isinstance(icon, dict) and icon.get('src'):
                            out.append(icon['src'])
    return out


def service_worker_refs(pkg):
    """Paths a service worker precaches: string literals that name a file in the package."""
    out = []
    for name in ('sw.js', 'service-worker.js', 'serviceworker.js'):
        if not pkg.exists(name):
            continue
        src = pkg.read(name).decode('utf-8', 'replace')
        for m in re.finditer(r'["\']([^"\']{1,200})["\']', src):
            lit = m.group(1)
            if lit.startswith(('http://', 'https://', '//', 'data:')):
                continue
            if FILE_RE.match(lit):
                out.append(lit)
    return out


def check(pkg, page='index.html', manifest=None, expect_stamp=None):
    print('package   %s' % pkg.note)
    print('files     %d' % pkg.count())
    if not pkg.exists(page):
        print('NO CHECK: %s is not in the package, so there is no page to check' % page)
        return 2
    html = pkg.read(page).decode('utf-8', 'replace')

    stamp = STAMP_RE.search(html)
    stamp_val = stamp.group(1) if stamp else ''
    print('stamp     %s' % (stamp_val or '(none)'))
    if expect_stamp and stamp_val != expect_stamp:
        print('FAIL: the page is stamped %r and this package was supposed to carry %r'
              % (stamp_val, expect_stamp))
        return 1

    groups = [
        ('index.html src/href', page_refs(html)),
        ('web app manifest', manifest_refs(pkg, html)),
        ('service worker precache', service_worker_refs(pkg)),
    ]

    failed = False
    total_refs = 0
    for label, refs in groups:
        seen, missing = set(), []
        for raw in refs:
            rel = resolve(raw)
            if rel is None or raw in seen:
                continue
            seen.add(raw)
            if not pkg.exists(rel):
                missing.append(raw)
        total_refs += len(seen)
        if label == 'index.html src/href' and not seen:
            print('FAIL: %s names no file at all, so this check cannot answer for the package' % page)
            failed = True
            continue
        print('%-26s %d reference(s), %d missing' % (label + ':', len(seen), len(missing)))
        for m in missing:
            print('  MISSING: %s' % m)
        if missing:
            failed = True

    if manifest:
        try:
            with open(manifest, 'r', encoding='utf-8') as fh:
                man = json.load(fh)
            files = man.get('files') or []
        except Exception as exc:
            print('NO CHECK: the manifest %s could not be read: %s' % (manifest, exc))
            return 2
        absent = [e['path'] for e in files if not pkg.exists(packaged_name(e['path']))]
        print('%-26s %d file(s), %d absent' % ('manifest:', len(files), len(absent)))
        for a in absent[:40]:
            print('  ABSENT: %s' % a)
        if absent:
            failed = True

    if failed:
        print('VERDICT   FAIL (%d reference(s) checked)' % total_refs)
        return 1
    print('VERDICT   PASS (%d reference(s) checked, package %d files)' % (total_refs, pkg.count()))
    return 0


def main(argv):
    ap = argparse.ArgumentParser()
    ap.add_argument('root', nargs='?')
    ap.add_argument('--dir', dest='root_opt')
    ap.add_argument('--apk')
    ap.add_argument('--page', default='index.html')
    ap.add_argument('--manifest')
    ap.add_argument('--expect-stamp')
    args = ap.parse_args(argv[1:])

    if args.root and args.root_opt:
        print('NO CHECK: give the directory once, either positionally or with --dir')
        return 2
    args.root = args.root or args.root_opt

    if bool(args.root) == bool(args.apk):
        print('NO CHECK: give exactly one of a directory or --apk')
        return 2
    if args.apk:
        if not os.path.isfile(args.apk):
            print('NO CHECK: no such APK: %s' % args.apk)
            return 2
        try:
            pkg = ApkPackage(args.apk)
        except zipfile.BadZipFile as exc:
            print('NO CHECK: %s is not a zip/APK: %s' % (args.apk, exc))
            return 2
        if pkg.count() == 0:
            print('NO CHECK: %s carries no assets/www, so there is no web package in it' % args.apk)
            return 2
    else:
        if not os.path.isdir(args.root):
            print('NO CHECK: no such directory: %s' % args.root)
            return 2
        pkg = DirPackage(args.root)
        if pkg.count() == 0:
            print('NO CHECK: %s is empty, so there is no package to read' % args.root)
            return 2

    return check(pkg, args.page, args.manifest, args.expect_stamp)


if __name__ == '__main__':
    sys.exit(main(sys.argv))
