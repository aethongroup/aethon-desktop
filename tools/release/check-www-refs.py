#!/usr/bin/env python3
"""Every file the packaged page asks for is in the package.

Why this exists: Nur Android 1.0.2 shipped with 192 files stamped nur-web-v94 while the live
deployment was v160 with 300. assets/www/index.html named thirteen scripts and twelve of them were
not in the APK - data/index.js, story-meta.js, norm.js, hifz.js, prayer.js, mushaf-ui.js and the
rest - so the shell painted its own "the content could not load" line and stopped there. Nothing
crashed and nothing was blocked: the app was missing its own content, and no check asked whether the
page it shipped could load. Every check the pipeline had compared the tree to a manifest, and a
manifest describes whatever tree it was cut from, so a partial tree passes every one of them.

This asks the page, not the manifest: every src, every href, every icon the web app manifest names,
and every path the service worker precaches - is that file in the package?

One packaging rule is applied here, and only here: AAPT strips a .gz suffix and stores the
decompressed bytes, so the mirror carries <path>.gz as <path>.bin and the wrapper's asset loader
maps a request for <path>.gz to <path>.gz.bin. A reference to a .gz file therefore resolves to the
.bin name as well.

Usage: check-www-refs.py <web-root-dir> [--page index.html]

Exit 0 only when every reference resolves inside the directory.
Exit 1 when anything is missing, or when the page names nothing at all - an empty answer is not a
pass, it is a check that cannot answer for the package.
Exit 2 when there is no page to check.
"""
import json
import os
import re
import sys
from urllib.parse import urlparse

SKIP_SCHEMES = ('http', 'https', 'data', 'mailto', 'tel', 'javascript', 'blob', 'about', 'chrome')
FILE_RE = re.compile(r'^[A-Za-z0-9_@./+-]+\.(?:js|mjs|css|html|json|webmanifest|png|jpe?g|svg|webp|ico|woff2?|ttf|mp3|m4a|ogg|wav|txt|wasm)$')


def resolve(root, raw):
    """The on-disk path a reference names, or None when it is not a file in the package."""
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
    rel = os.path.normpath(rel)
    if rel.startswith('..'):
        return os.path.join(root, rel)  # outside the root: it cannot be there, and says so
    target = os.path.join(root, rel)
    if os.path.exists(target):
        return target
    # The one packaging rule: a .gz is carried as <path>.bin.
    if rel.endswith('.gz') and os.path.exists(target + '.bin'):
        return target + '.bin'
    return target


def page_refs(html):
    return [m.group(1) for m in re.finditer(r'(?:src|href)\s*=\s*["\']([^"\']+)["\']', html, re.I)]


def manifest_refs(root, html):
    """The icons a web app manifest names, when the page links one."""
    out = []
    for raw in page_refs(html):
        if not raw.strip().endswith('.webmanifest'):
            continue
        target = resolve(root, raw)
        if not target or not os.path.isfile(target):
            continue
        try:
            with open(target, 'r', encoding='utf-8', errors='replace') as fh:
                data = json.load(fh)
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


def service_worker_refs(root):
    """Paths a service worker precaches: string literals that name a file in the package."""
    out = []
    for name in ('sw.js', 'service-worker.js', 'serviceworker.js'):
        target = os.path.join(root, name)
        if not os.path.isfile(target):
            continue
        with open(target, 'r', encoding='utf-8', errors='replace') as fh:
            src = fh.read()
        for m in re.finditer(r'["\']([^"\']{1,200})["\']', src):
            lit = m.group(1)
            if lit.startswith(('http://', 'https://', '//', 'data:')):
                continue
            if FILE_RE.match(lit):
                out.append(lit)
    return out


def check(root, page='index.html'):
    page_path = os.path.join(root, page)
    if not os.path.isdir(root):
        print('NO CHECK: %s is not a directory, so there is no package to read' % root)
        return 2
    if not os.path.isfile(page_path):
        print('NO CHECK: %s is not in %s, so the package has no page to check' % (page, root))
        return 2
    with open(page_path, 'r', encoding='utf-8', errors='replace') as fh:
        html = fh.read()

    groups = [
        ('index.html src/href', page_refs(html)),
        ('web app manifest', manifest_refs(root, html)),
        ('service worker precache', service_worker_refs(root)),
    ]

    failed = False
    for label, refs in groups:
        seen, missing = set(), []
        for raw in refs:
            target = resolve(root, raw)
            if target is None:
                continue
            if raw in seen:
                continue
            seen.add(raw)
            if not os.path.exists(target):
                missing.append(raw)
        total = len(seen)
        if label == 'index.html src/href' and total == 0:
            print('FAIL: %s names no file at all, so this check cannot answer for the package' % page)
            failed = True
            continue
        print('%-26s %d reference(s), %d missing' % (label + ':', total, len(missing)))
        if missing:
            failed = True
            for m in missing:
                print('  MISSING: %s' % m)
    if failed:
        print('FAIL: the package does not carry everything its own page and worker ask for')
        return 1
    print('PASS: the package carries every file its page, manifest and worker ask for')
    return 0


def main(argv):
    if len(argv) < 2:
        print(__doc__)
        return 2
    root = argv[1]
    page = 'index.html'
    if '--page' in argv:
        page = argv[argv.index('--page') + 1]
    return check(root, page)


if __name__ == '__main__':
    sys.exit(main(sys.argv))
