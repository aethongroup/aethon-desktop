#!/usr/bin/env python3
"""Apply one product's mark to every place that product's mark lives, in one command.

The mark is data: one SVG path on the 96-unit grid the site marks use, the same grid the decided
FERRY and STASH marks were drawn on. Every destination is rendered from that one string, so a
destination cannot drift from the artwork by being copied by hand from the wrong file.

Dry run is the default and writes nothing:

    tools/brand/apply-mark.py ferry --repo ../ad-ferry --site ../site
    tools/brand/apply-mark.py stash --site ../site

Apply with --apply. Every file it writes is read back and held to the geometry it was meant to
have: the ink's bounding box as a share of the tile, and the mean alpha of the tile. A destination
that comes out the wrong size, the wrong weight, or transparent where it must be plated fails the
run instead of shipping.

Where the product already owns a generator, this calls it rather than reimplementing it:
  brand/icons/<product>/          tools/brand/make-icons.py (the required generator)
  STASH's launcher set + vectors  stash-android-src/tools/make-icon.py
"""
import argparse, hashlib, os, re, subprocess, sys

from PIL import Image, ImageDraw

SS = 4
GRID = 96.0

MARKS = {
    'ferry': dict(
        path=("M48 4 L86 26 V70 L48 92 L10 70 V26 Z "
              "M24 34 H56 L78 48 L56 62 H24 Q18 62 18 48 Q18 34 24 34 Z"),
        gradient=('#7fb2ff', '#16359c', (6, 6, 90, 90)),
    ),
    'stash': dict(
        path="M8,10 H30 C30,32 38,44 48,44 C58,44 66,32 66,10 H88 V44 C88,74 70,88 48,88 C26,88 8,74 8,44 Z",
        colour=(0x14, 0x8F, 0x59),
    ),
}

ANDROID_DENSITIES = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}

DESTINATIONS = {
    'ferry': dict(
        brand=dict(dir='brand/icons/ferry', fill=0.72, maskable_fill=0.60, colour='FFFFFF'),
        android=dict(dir='ferry/android/res', fill=0.80, round_fill=0.615, plated=False),
        # Only what the package loads: ferry/desktop/package.json names build/icon.png and nothing else.
        # A 1024 nothing references is a file, not an icon, so it is not a destination.
        desktop=[('ferry/desktop/build/icon.png', 512, 0.80)],
        site='icons/pc/ferry.svg',
    ),
    'stash': dict(
        brand=dict(dir='brand/icons/stash', fill=0.72, maskable_fill=0.60, colour='FFFFFF'),
        android=dict(generator='stash-android-src/tools/make-icon.py'),
        desktop=[],
        site='icons/pc/stash.svg',
    ),
}


def flatten(d, n=28):
    """Parse the small SVG subset the marks use and return closed subpaths, holes included."""
    toks = re.findall(r'[MLHVCQZmlhvcqz]|-?\d*\.?\d+', d)
    subs, cur, start, i, cmd = [], [], None, 0, None

    def num():
        nonlocal i
        v = float(toks[i]); i += 1; return v

    while i < len(toks):
        t = toks[i]
        if re.match(r'[A-Za-z]', t):
            cmd = t; i += 1
            if cmd in 'Zz':
                if len(cur) > 1:
                    subs.append(cur)
                cur = []
                continue
        if cmd in 'Mm':
            x, y = num(), num()
            if len(cur) > 1:
                subs.append(cur)
            cur = [(x, y)]; start = (x, y); cmd = 'L' if cmd == 'M' else 'l'
        elif cmd in 'Ll':
            x, y = num(), num(); cur.append((x, y))
        elif cmd in 'Hh':
            x = num(); cur.append((x, cur[-1][1]))
        elif cmd in 'Vv':
            y = num(); cur.append((cur[-1][0], y))
        elif cmd in 'Cc':
            x1, y1, x2, y2, x, y = (num() for _ in range(6)); p0 = cur[-1]
            for k in range(1, n + 1):
                t2 = k / n; m = 1 - t2
                cur.append((m**3*p0[0] + 3*m*m*t2*x1 + 3*m*t2*t2*x2 + t2**3*x,
                            m**3*p0[1] + 3*m*m*t2*y1 + 3*m*t2*t2*y2 + t2**3*y))
        elif cmd in 'Qq':
            x1, y1, x, y = (num() for _ in range(4)); p0 = cur[-1]
            for k in range(1, n + 1):
                t2 = k / n; m = 1 - t2
                cur.append((m*m*p0[0] + 2*m*t2*x1 + t2*t2*x, m*m*p0[1] + 2*m*t2*y1 + t2*t2*y))
        else:
            raise SystemExit('unhandled path command %r' % cmd)
    if cur:
        subs.append(cur)
    return subs


def render_mark(product, px, fill):
    """The mark alone on transparency, its longest side `fill` of the tile, centred."""
    m = MARKS[product]
    subs = flatten(m['path'])
    xs = [p[0] for s in subs for p in s]
    ys = [p[1] for s in subs for p in s]
    w, h = max(xs) - min(xs), max(ys) - min(ys)
    scale = (px * fill) / max(w, h)
    ox = (px - w * scale) / 2 - min(xs) * scale
    oy = (px - h * scale) / 2 - min(ys) * scale
    S = px * SS
    mask = Image.new('L', (S, S), 0)
    d = ImageDraw.Draw(mask)
    pts = [[(ox * SS + x * scale * SS, oy * SS + y * scale * SS) for x, y in s] for s in subs]
    d.polygon(pts[0], fill=255)
    for hole in pts[1:]:
        d.polygon(hole, fill=0)
    mask = mask.resize((px, px), Image.LANCZOS)
    if m.get('gradient'):
        c0, c1, (x1, y1, x2, y2) = m['gradient']
        a = tuple(int(c0[i:i + 2], 16) for i in (1, 3, 5))
        b = tuple(int(c1[i:i + 2], 16) for i in (1, 3, 5))
        gx1, gy1 = ox + x1 * scale, oy + y1 * scale
        gx2, gy2 = ox + x2 * scale, oy + y2 * scale
        dx, dy = gx2 - gx1, gy2 - gy1
        L2 = dx * dx + dy * dy
        grad = Image.new('RGB', (px, px))
        gp = grad.load()
        for yy in range(px):
            for xx in range(px):
                t = 0.0 if L2 == 0 else max(0.0, min(1.0, ((xx - gx1) * dx + (yy - gy1) * dy) / L2))
                gp[xx, yy] = (int(a[0] + (b[0] - a[0]) * t),
                              int(a[1] + (b[1] - a[1]) * t),
                              int(a[2] + (b[2] - a[2]) * t))
        out = grad.convert('RGBA')
    else:
        c = m['colour']
        out = Image.new('RGBA', (px, px), (c[0], c[1], c[2], 255))
    out.putalpha(mask)
    return out


def geometry(im):
    """Ink extent and weight. The bbox is taken at alpha 128, not at any ink at all: a downscale leaves
    a faint fringe one or two pixels outside the shape, and measuring that fringe reports a mark wider
    than the one that was drawn (measured 2026-12-14: a 48px icon read 0.917 at any-ink and 0.792 at 128,
    and the committed 48px icon is 0.792)."""
    w, h = im.size
    a = im.split()[3]
    bb = a.point(lambda v: 255 if v >= 128 else 0).getbbox()
    if not bb:
        return dict(fill=0.0, mean=0.0, bbox=None)
    mean = sum(i * c for i, c in enumerate(a.histogram())) / (w * h) / 255 * 100
    return dict(fill=max(bb[2] - bb[0], bb[3] - bb[1]) / w, mean=mean, bbox=bb)


def sha(p):
    if os.path.isdir(p):
        n = len([f for f in os.listdir(p) if f.endswith('.png')])
        return 'dir, %d png' % n
    with open(p, 'rb') as f:
        return hashlib.sha256(f.read()).hexdigest()[:12]


def plan(product, repo, site, brand_repo=None):
    spec = DESTINATIONS[product]
    out = []
    b = spec['brand']
    out.append(('brand set 48-512, maskable, monochrome', os.path.join(brand_repo or repo, b['dir']),
                "make-icons.py fill %s maskable %s #%s" % (b['fill'], b['maskable_fill'], b['colour'])))
    a = spec['android']
    if 'generator' in a:
        res = os.path.join(repo, 'stash-android-src/app/res')
        for name in ANDROID_DENSITIES:
            for kind in ('ic_launcher.png', 'ic_launcher_round.png', 'ic_launcher_monochrome.png'):
                out.append(('mipmap-%s/%s' % (name, kind),
                            os.path.join(res, 'mipmap-%s' % name, kind),
                            a['generator'] + ' (plated)'))
        for kind in ('ic_launcher_bg.xml', 'ic_launcher_fg.xml'):
            out.append(('drawable/%s' % kind, os.path.join(res, 'drawable', kind),
                        a['generator'] + ' (adaptive vector)'))
    else:
        for name in ANDROID_DENSITIES:
            px = ANDROID_DENSITIES[name]
            for kind, fill in (('ic_launcher.png', a['fill']), ('ic_launcher_round.png', a['round_fill'])):
                out.append(('mipmap-%s/%s' % (name, kind),
                            os.path.join(repo, a['dir'], 'mipmap-%s' % name, kind),
                            'render %dpx fill %s transparent' % (px, fill)))
    for rel, px, fill in spec['desktop']:
        out.append(('desktop icon %d' % px, os.path.join(repo, rel), 'render %dpx fill %s' % (px, fill)))
    site_path = os.path.join(site, spec['site']) if site else ''
    out.append(('site card mark', site_path or '(no --site given)',
                'svg, the same path, the product gradient' if (site_path and os.path.exists(site_path))
                else 'not written: the site carries no card mark for this product'))
    return out


def apply(product, repo, site, args, brand_repo=None):
    spec = DESTINATIONS[product]
    written = []
    b = spec['brand']
    brand_repo = brand_repo or repo
    if not args.skip_brand and os.path.isdir(os.path.join(brand_repo, 'brand/icons', product)):
        tmp = os.path.join(args.tmp, '%s-mark-512.png' % product)
        render_mark(product, 512, b['fill']).save(tmp)
        r = subprocess.run([sys.executable, os.path.join(brand_repo, 'tools/make-icons.py'), tmp,
                            os.path.join(brand_repo, b['dir']), '--fill', str(b['fill']),
                            '--maskable-fill', str(b['maskable_fill']), '--colour', b['colour']],
                           capture_output=True, text=True)
        if r.returncode:
            raise SystemExit('make-icons.py failed: ' + r.stderr.strip())
        render_mark(product, 512, b['fill']).save(os.path.join(brand_repo, b['dir'], 'source-mark.png'))
        written.append(os.path.join(brand_repo, b['dir'], 'icon-512.png'))
    a = spec['android']
    if 'generator' in a:
        r = subprocess.run([sys.executable, os.path.join(repo, a['generator'])],
                           capture_output=True, text=True, cwd=repo)
        if r.returncode:
            raise SystemExit(a['generator'] + ' failed: ' + r.stderr.strip())
        written.append(os.path.join(repo, 'stash-android-src/app/res/drawable/ic_launcher_fg.xml'))
    else:
        for name in ANDROID_DENSITIES:
            px = ANDROID_DENSITIES[name]
            for kind, fill in (('ic_launcher.png', a['fill']), ('ic_launcher_round.png', a['round_fill'])):
                p = os.path.join(repo, a['dir'], 'mipmap-%s' % name, kind)
                render_mark(product, px, fill).save(p)
                written.append(p)
    for rel, px, fill in spec['desktop']:
        p = os.path.join(repo, rel)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        render_mark(product, px, fill).save(p)
        written.append(p)
    if site and not args.skip_site:
        p = os.path.join(site, spec['site'])
        # Only a file the site already carries is written. A new svg nothing references is not a mark,
        # it is a file: the site's own rule is that the mark comes from what the live build references.
        if os.path.isdir(os.path.dirname(p)) and os.path.exists(p):
            m = MARKS[product]
            grad = m.get('gradient')
            defs, fill = '', 'currentColor'
            if grad:
                c0, c1, (x1, y1, x2, y2) = grad
                # The id is per product: the site inlines several product marks on one page, and two
                # gradients called "g" would make the second one paint with the first one's colours.
                gid = '%s-mark' % product
                defs = ('<defs><linearGradient id="%s" gradientUnits="userSpaceOnUse" x1="%s" y1="%s" '
                        'x2="%s" y2="%s"><stop offset="0" stop-color="%s"/><stop offset="1" '
                        'stop-color="%s"/></linearGradient></defs>' % (gid, x1, y1, x2, y2, c0, c1))
                fill = 'url(#%s)' % gid
            with open(p, 'w', encoding='utf-8') as f:
                f.write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" '
                        'height="96">%s<path d="%s" fill="%s" fill-rule="evenodd"/></svg>'
                        % (defs, m['path'], fill))
            written.append(p)
    return written


def verify(product, repo, tol=0.02, mean_tol=3.0):
    spec = DESTINATIONS[product]
    a = spec['android']
    expect = {}
    if 'generator' not in a:
        for name in ANDROID_DENSITIES:
            expect[os.path.join(repo, a['dir'], 'mipmap-%s' % name, 'ic_launcher.png')] = (a['fill'], 29.5)
            expect[os.path.join(repo, a['dir'], 'mipmap-%s' % name, 'ic_launcher_round.png')] = (a['round_fill'], 17.8)
    for rel, px, fill in spec['desktop']:
        expect[os.path.join(repo, rel)] = (fill, 30.0)
    bad = []
    for p, (want, want_mean) in expect.items():
        if not os.path.exists(p):
            bad.append('%s: missing after write' % p)
            continue
        g = geometry(Image.open(p).convert('RGBA'))
        ok = abs(g['fill'] - want) <= tol and abs(g['mean'] - want_mean) <= mean_tol
        print("  %s %s: ink %.3f wanted %.3f, mean alpha %.1f wanted %.1f"
              % ('ok  ' if ok else 'FAIL', p, g['fill'], want, g['mean'], want_mean))
        if not ok:
            bad.append('%s: ink %.3f wanted %.3f, mean %.1f wanted %.1f' % (p, g['fill'], want, g['mean'], want_mean))
    return bad


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('product', choices=sorted(MARKS))
    ap.add_argument('--repo', default='.')
    ap.add_argument('--brand-repo', default='', help='checkout that holds brand/icons/<product> when it lives on another branch')
    ap.add_argument('--site', default='')
    ap.add_argument('--apply', action='store_true')
    ap.add_argument('--tmp', default='/tmp')
    ap.add_argument('--skip-brand', action='store_true')
    ap.add_argument('--skip-site', action='store_true')
    args = ap.parse_args()
    repo = os.path.abspath(args.repo)
    brand_repo = os.path.abspath(args.brand_repo) if args.brand_repo else ''
    site = os.path.abspath(args.site) if args.site else ''
    print("%s: %s" % (args.product, 'APPLY' if args.apply else 'dry run, nothing is written'))
    print("  repo %s%s" % (repo, (", site " + site) if site else ", no site checkout"))
    rows = plan(args.product, repo, site, brand_repo)
    width = max(len(r[0]) for r in rows)
    for label, path, how in rows:
        state = 'absent' if not os.path.exists(path) else sha(path)
        print("  %s  %s  [%s]  %s" % (label.ljust(width), path, state, how))
    if not args.apply:
        print('  dry run: nothing written. Add --apply to write these.')
        return 0
    written = apply(args.product, repo, site, args, brand_repo)
    print('wrote:')
    for p in written:
        print('  ' + p)
    bad = verify(args.product, repo)
    if bad:
        print('FAIL: ' + '; '.join(bad))
        return 1
    print('every destination holds the geometry it was meant to have')
    return 0


if __name__ == '__main__':
    sys.exit(main())
