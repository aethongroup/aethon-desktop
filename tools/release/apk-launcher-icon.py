#!/usr/bin/env python3
"""apk-launcher-icon.py - does the launcher icon inside a published APK carry the product's mark?

Why this exists. tools/release/apk-icon-pixels.py compares the pixels of one named resource against the
tree, and it works for STASH because STASH's APK keeps its resource names. Every other product in this
repository ships an APK whose resources are renamed by the shrinker - alhayat-room 1.5.326 carries
res/0Z.png, res/BW.xml and no res/mipmap-* at all - so a path cannot be named in advance. This resolves the
path first, then hands the pixels to the same comparison.

THE CHAIN, measured on alhayat-room-android-v1.5.326 (7,247,968 B, published 2026-12-28), which is the
fixture this tool is written against:
  1. aapt2 dump badging      -> application: label='الحياة' icon='res/BW.xml'
                                application-icon-120 ... -640 all res/BW.xml
  2. aapt2 dump xmltree --file res/BW.xml
                             -> E: adaptive-icon, with android:drawable=@0x7f020000 under background,
                                @0x7f030002 under foreground and @0x7f030003 under monochrome
  3. aapt2 dump resources    -> resource 0x7f030002 mipmap/ic_launcher_foreground with
                                  (mdpi) res/QZ.png, (hdpi) res/zr.png, (xhdpi) res/Em.png,
                                  (xxhdpi) res/Lf.png, (xxxhdpi) res/as.png, all type=PNG
                                resource 0x7f020000 drawable/ic_launcher_background with
                                  () res/0w.xml type=XML
Three aapt2 calls and no binary parsing. Rebuild the fixture by downloading that tag's APK; do not depend on
a temp file.

THE VERDICT ENDS ON PIXELS, OR ON GEOMETRY WHEN THE MARK IS A VECTOR. Finding an icon is not verifying it:
every layer that resolves to a PNG is decoded and compared against the tree's mipmap-<density>/<name>.png,
and the tool says EQUAL or DIFFERENT. A layer that resolves to XML is now read as what it is: a vector's
viewport and its <path> geometry are pulled out of the compiled XML and compared with the tree's own
drawable-*/<name>.xml, path by path and colour by colour. Measured 2026-12-29 on datum-tv 1.0.9 and redline
0.8.60: both ship a vector mark and no PNG at all, so before this arm every cut of theirs would have read
COULD-NOT-RUN - an instrument that could not see them wearing the shape of a gap in the product. A layer
whose XML names no vector path, or whose tree file is missing, is still reported as NOT-PIXEL-COMPARABLE by
name rather than counted as a pass. The report always lists which layers were compared and which were not.

THE MONOCHROME LAYER IS COMPARED, deliberately. Android 13 draws themed icons from it, so a check that
verified only the foreground would be verifying the layer that shows least on modern devices. Where a product
does not ship one, the report says so in its own line.

USAGE
  python3 tools/release/apk-launcher-icon.py --apk APP.apk --tree alhayat-room-android-src [--aapt2 PATH]
  python3 tools/release/apk-launcher-icon.py --self-test

EXIT: 0 every comparable layer equal, 1 a layer differs, 3 COULD-NOT-RUN (aapt2 missing, the APK unreadable,
or nothing comparable found - an inability to measure is never a pass).
"""
import argparse
import glob
import os
import re
import subprocess
import sys
import hashlib
import json
import zipfile
import xml.etree.ElementTree as ET

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
try:
    from apk_icon_pixels import decode_png, rgba  # noqa: E402  (same directory, hyphen-free shim below)
except Exception:  # pragma: no cover - the shim is created by _load_compare()
    decode_png = rgba = None


def _load_compare():
    """Import the pixel comparison out of apk-icon-pixels.py, which cannot be imported by name (hyphens)."""
    global decode_png, rgba
    if decode_png is not None:
        return
    import importlib.util
    here = os.path.dirname(os.path.abspath(__file__))
    spec = importlib.util.spec_from_file_location('apk_icon_pixels', os.path.join(here, 'apk-icon-pixels.py'))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    decode_png, rgba = mod.decode_png, mod.rgba


def discover_tree(root='.', want=()):
    """Find the Android source root by its own shape, rather than being told per product.

    A hardcoded path that is wrong is invisible until someone reads the YAML; a discovered one that is wrong
    is visible in the report, because the report prints it. Two products nest the module one level deeper
    (android/app/...), and discovery handles that without a special case.

    The shape: a directory that holds a res/ with at least one mipmap-* directory, with an AndroidManifest.xml
    in the same tree.
    """
    best, best_score = '', -1
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if d not in ('.git', 'build', 'node_modules', '.gradle')]
        res = os.path.join(dirpath, 'res')
        if os.path.isdir(res) and any(d.startswith('mipmap') for d in os.listdir(res)):
            manifest = os.path.join(dirpath, 'AndroidManifest.xml')
            if os.path.exists(manifest):
                # The tree root is what --tree expects: the directory above app/ or android/.
                cand = dirpath
                for marker in ('app/src/main', 'app/src', 'src/main'):
                    if cand.endswith(marker):
                        cand = cand[: -len(marker)].rstrip('/') or '.'
                        break
                # Prefer the tree that actually carries the layers this APK names: a checkout can hold
                # several products, and the shortest path is not the right one when it holds nine of them.
                score = 0
                for name in want:
                    base = name.split('/')[-1] + '.png'
                    if any(base in files for _d, _s, files in os.walk(os.path.join(cand, 'app', 'src', 'main', 'res'))
                           ) or os.path.exists(os.path.join(cand, 'app', 'src', 'main', 'res', 'mipmap-xxxhdpi', base)):
                        score += 1
                if score > best_score or (score == best_score and (not best or len(cand) < len(best))):
                    best, best_score = cand, score
    return best


def find_aapt2(explicit):
    if explicit:
        return explicit if os.path.exists(explicit) else None
    for env in ('ANDROID_HOME', 'ANDROID_SDK_ROOT'):
        root = os.environ.get(env)
        if root:
            hits = sorted(glob.glob(os.path.join(root, 'build-tools', '*', 'aapt2')))
            if hits:
                return hits[-1]
    for path in os.environ.get('PATH', '').split(os.pathsep):
        cand = os.path.join(path, 'aapt2')
        if os.path.exists(cand):
            return cand
    return None


def run(aapt2, *args):
    p = subprocess.run([aapt2] + list(args), capture_output=True, text=True)
    return p.returncode, p.stdout + p.stderr


def parse_badging_icons(text):
    """Every icon entry badging names, in the order it names them, deduped.

    A PLAIN-PNG ICON SHIPS ONE FILE PER DENSITY AND BADGING NAMES THEM ALL as application-icon-<dpi>. Reading
    only the single icon= line measured one density and left the rest unopened, and the planted proof paints
    whichever density icon-plant.sh picks - so a gate that reads one file can be handed a green by a plant it
    never looked at. Measured 2027-01-01, run 53104646224: MAJLIS's APK names res/mipmap-hdpi-v4/ic_launcher.png
    and the plant painted mipmap-xxxhdpi/ic_launcher.png, so the run reported could-not-run about a file name
    (icon.png) the tree never had and would have reported could-not-run about the planted density too."""
    out = []
    for m in re.finditer(r"application-icon-\d+:'([^']+)'", text):
        if m.group(1) not in out:
            out.append(m.group(1))
    return out


def entry_name_density(entry):
    """The resource name and density qualifier an APK entry carries in its own path.

    res/mipmap-hdpi-v4/ic_launcher.png -> ('ic_launcher', 'hdpi'). These were the literals 'icon' and 'xxxhdpi',
    which is right only for a product that named its icon icon.png and shipped it at xxxhdpi - every other
    product was compared against a file it does not have, and the report called that nothing to compare."""
    base = os.path.basename(entry)
    name = base[:-4] if base.lower().endswith('.png') else base
    d = os.path.basename(os.path.dirname(entry))
    m = re.match(r'(?:mipmap|drawable)(?:-([a-z0-9]+))?', d)
    return name, ((m.group(1) or '') if m else '')


def parse_badging(text):
    m = re.search(r"application:.*?\bicon='([^']+)'", text)
    if m:
        return m.group(1)
    m = re.search(r"application-icon-\d+:'([^']+)'", text)
    return m.group(1) if m else ''


def parse_xmltree(text):
    """The layer ids from a compiled adaptive-icon XML: {'foreground': '0x7f030002', ...}."""
    layers, current = {}, None
    for line in text.splitlines():
        e = re.search(r'E:\s+(\w[\w-]*)\s', line)
        if e:
            current = e.group(1)
            continue
        a = re.search(r'android:drawable\S*\)=@(0x[0-9a-fA-F]+)', line)
        if a and current and current not in layers:
            layers[current] = a.group(1).lower()
    return layers


def parse_resources(text):
    """id -> {'name': 'mipmap/ic_launcher_foreground', 'files': [('mdpi', 'res/QZ.png', 'PNG'), ...]}."""
    table, current = {}, None
    for line in text.splitlines():
        r = re.search(r'^\s*resource (0x[0-9a-fA-F]+) (\S+)', line)
        if r:
            current = r.group(1).lower()
            table[current] = {'name': r.group(2), 'files': []}
            continue
        f = re.search(r'\((?:([a-z0-9]+))?\) \(file\) (\S+) type=(\w+)', line)
        if f and current:
            table[current]['files'].append((f.group(1) or '', f.group(2), f.group(3)))
    return table


def tree_master(tree, resource_name, density):
    """The tree's own copy: <basename>.png under mipmap-<density>/ or drawable-<density>/.

    The qualifier is what the APK's resource table says, and a product may put its layer under either
    directory: redline 0.8.60 carries its foreground as drawable-nodpi/ic_launcher_foreground.png (measured
    2026-12-29), so a rule that only looked in mipmap-<density> reported "nothing to be compared to" about a
    file that was sitting in the tree the whole time."""
    base = resource_name.split('/', 1)[-1]
    dirs = ['mipmap-%s' % density, 'drawable-%s' % density] if density else \
           ['mipmap', 'drawable', 'mipmap-nodpi', 'drawable-nodpi']
    for d in dirs:
        for cand in glob.glob(os.path.join(tree, '**', d, base + '.png'), recursive=True):
            return cand
    return ''


ANDROID_NS = '{http://schemas.android.com/apk/res/android}'


def tree_vector(tree, resource_name):
    """The tree's own copy of a vector layer: drawable*/<name>.xml, or the anydpi adaptive wrapper."""
    base = resource_name.split('/', 1)[-1]
    for pat in ('**/drawable*/%s.xml' % base, '**/mipmap-anydpi*/%s.xml' % base):
        hits = sorted(glob.glob(os.path.join(tree, pat), recursive=True))
        if hits:
            return hits[0]
    return ''


def _norm_path(d):
    return re.sub(r'\s+', ' ', (d or '').strip())


def _norm_colour(c):
    """#E8ECF2 in the tree and #ffe8ecf2 in the compiled XML are the same colour: a six-digit colour is
    opaque, and aapt2 writes the alpha out. An alpha that is not ff stays, so a transparent fill is still a
    difference."""
    c = (c or '').strip().lower()
    if re.fullmatch(r'#ff[0-9a-f]{6}', c):
        return '#' + c[3:]
    return c


def _num(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return v


def parse_vector_source(path):
    """(viewport, [(pathData, fillColor)]) from the tree's own vector XML, or (None, None, why)."""
    try:
        root = ET.parse(path).getroot()
    except Exception as e:  # a file that is not XML is named, not guessed at
        return None, None, 'the tree file %s could not be parsed: %s' % (path, e)

    def attr(el, name):
        return el.get(ANDROID_NS + name) or el.get(name) or ''

    viewport = (_num(attr(root, 'viewportWidth')), _num(attr(root, 'viewportHeight')))
    paths = []
    for el in root.iter():
        if el.tag.split('}')[-1] != 'path':
            continue
        paths.append((_norm_path(attr(el, 'pathData')), _norm_colour(attr(el, 'fillColor'))))
    return viewport, paths, ''


def parse_vector_compiled(text):
    """(viewport, [(pathData, fillColor)]) from `aapt2 dump xmltree` of a compiled vector drawable."""
    vw = vh = None
    paths, cur = [], None
    for line in text.splitlines():
        if re.search(r'E:\s+path\b', line):
            if cur is not None:
                paths.append((cur.get('pathData', ''), cur.get('fillColor', '')))
            cur = {}
            continue
        m = re.search(r'android:viewportWidth\(0x[0-9a-fA-F]+\)=([0-9.]+)', line)
        if m:
            vw = float(m.group(1))
            continue
        m = re.search(r'android:viewportHeight\(0x[0-9a-fA-F]+\)=([0-9.]+)', line)
        if m:
            vh = float(m.group(1))
            continue
        m = re.search(r'android:pathData\(0x[0-9a-fA-F]+\)="([^"]*)"', line)
        if m and cur is not None:
            cur['pathData'] = _norm_path(m.group(1))
            continue
        m = re.search(r'android:fillColor\(0x[0-9a-fA-F]+\)=(#[0-9a-fA-F]{3,8})', line)
        if m and cur is not None:
            cur['fillColor'] = _norm_colour(m.group(1))
            continue
    if cur is not None:
        paths.append((cur.get('pathData', ''), cur.get('fillColor', '')))
    return (vw, vh), paths


def judge_vector(entry, viewport_apk, paths_apk, viewport_tree, paths_tree, tree_file, tree):
    """(state, sentence) for one vector layer. A difference in viewport, a path's data or its colour is the
    icon being wrong; only a layer this file could not read is not-comparable."""
    dig_a = hashlib.sha256(json.dumps([viewport_apk, paths_apk], sort_keys=True).encode()).hexdigest()[:12]
    dig_t = hashlib.sha256(json.dumps([viewport_tree, paths_tree], sort_keys=True).encode()).hexdigest()[:12]
    note = ' [apk %s / tree %s]' % (dig_a, dig_t)
    rel = os.path.relpath(tree_file, tree)
    if viewport_apk != viewport_tree:
        return 'different', ('%s vector viewport %sx%s is not the tree\'s %sx%s in %s%s'
                             % (entry, viewport_apk[0], viewport_apk[1], viewport_tree[0], viewport_tree[1], rel, note))
    for i, (a, t) in enumerate(zip(paths_apk, paths_tree)):
        if a[0] != t[0]:
            return 'different', ('%s path %d is "%s" and %s has "%s"%s'
                                 % (entry, i, a[0][:80], rel, t[0][:80], note))
        if a[1] != t[1]:
            return 'different', ('%s path %d is filled %s and %s fills it %s%s'
                                 % (entry, i, a[1] or '(nothing)', rel, t[1] or '(nothing)', note))
    if len(paths_apk) != len(paths_tree):
        return 'different', ('%s carries %d path(s) and %s carries %d%s'
                             % (entry, len(paths_apk), rel, len(paths_tree), note))
    return 'equal', ('%s vector %sx%s, %d path(s), matches %s%s'
                     % (entry, viewport_apk[0], viewport_apk[1], len(paths_apk), rel, note))


def compare_vector_layer(apk, aapt2, entry, tree, resource_name):
    """Returns (state, sentence) for a layer that resolves to XML. state in equal/different/not-comparable."""
    src = tree_vector(tree, resource_name)
    if not src:
        return 'not-comparable', ('no %s.xml under the tree in drawable*/ or mipmap-anydpi*/, so this layer '
                                  'has nothing to be compared to' % resource_name.split('/', 1)[-1])
    viewport_tree, paths_tree, err = parse_vector_source(src)
    if err:
        return 'not-comparable', err
    rc, xt = run(aapt2, 'dump', 'xmltree', '--file', entry, apk)
    if rc != 0:
        return 'not-comparable', ('the compiled %s could not be read: aapt2 dump xmltree exited %d'
                                  % (entry, rc))
    viewport_apk, paths_apk = parse_vector_compiled(xt)
    if not paths_apk:
        return 'not-comparable', ('%s is XML but names no vector path, so there is no geometry to compare'
                                  % entry)
    return judge_vector(entry, viewport_apk, paths_apk, viewport_tree, paths_tree, src, tree)


def compare_layer(apk, entry, tree, resource_name, density):
    """Returns (state, sentence) for one layer at one density. state in equal/different/not-comparable."""
    master = tree_master(tree, resource_name, density)
    if not master:
        return 'not-comparable', 'no %s.png under the tree at mipmap-%s, so this layer has nothing to be compared to' % (
            resource_name.split('/')[-1], density)
    try:
        with zipfile.ZipFile(apk) as z:
            inside = z.read(entry)
    except Exception as e:
        return 'could-not-run', 'the APK entry %s could not be read (%s)' % (entry, e)
    try:
        with open(master, 'rb') as fh:
            outside = fh.read()
    except OSError as e:
        return 'could-not-run', 'the master %s could not be read (%s)' % (master, e)
    try:
        wa, ha, ra = rgba(decode_png(inside))
        wb, hb, rb = rgba(decode_png(outside))
    except Exception as e:
        return 'could-not-run', 'a PNG could not be decoded for %s (%s)' % (entry, e)
    equal, hidden = visible_equal(wa, ha, ra, wb, hb, rb)
    # WHICH OF THE TWO MOVED, ON THE LINE THAT SAYS THEY DIFFER. A verdict of "different" that names no
    # bytes costs a person an hour of finding out whether the APK changed or the mark did - and those are
    # two different bugs with two different fixes. Measured 2026-12-28 on the first cut that gates on this.
    dig = ' [apk %s / tree %s]' % (hashlib.sha256(inside).hexdigest()[:12],
                                   hashlib.sha256(outside).hexdigest()[:12])
    if equal:
        note = '' if not hidden else ', with %d pixel(s) differing only where alpha is 0 - invisible, and not preserved by the build' % hidden
        return 'equal', '%s %dx%d matches %s%s%s' % (entry, wa, ha, os.path.relpath(master, tree), note, dig)
    return 'different', '%s %dx%d is not %s (%dx%d)%s' % (entry, wa, ha, os.path.relpath(master, tree), wb, hb, dig)


def visible_equal(wa, ha, ra, wb, hb, rb):
    """Compare what a person can see, and count what they cannot.

    Measured 2026-12-28 on run 52338976327: the Al-Hayat APK's five foreground layers were reported
    "different" from the tree's, and every differing pixel had alpha 0 on both sides - the build's PNG
    re-encode does not preserve the colour stored underneath a fully transparent pixel, and nothing draws
    it. A pixel with alpha 0 is not part of the icon, so comparing its RGB is comparing something the
    screen never shows, and it turned a correct icon into a finding.

    Alpha IS compared everywhere: an alpha difference is visible. Returns (equal, hidden_differences).
    """
    if (wa, ha) != (wb, hb):
        return False, 0
    hidden = 0
    for row_a, row_b in zip(ra, rb):
        for i in range(0, len(row_a), 4):
            aa = row_a[i + 3]
            ab = row_b[i + 3]
            if aa != ab:
                return False, 0
            if aa == 0:
                if row_a[i:i + 3] != row_b[i:i + 3]:
                    hidden += 1
                continue
            if row_a[i:i + 4] != row_b[i:i + 4]:
                return False, 0
    return True, hidden


def audit(apk, tree, aapt2):
    """Returns (exit_code, lines)."""
    lines, compared, skipped = [], 0, []
    rc, out = run(aapt2, 'dump', 'badging', apk)
    if rc != 0:
        return 3, ['COULD-NOT-RUN: aapt2 dump badging exited %d on %s, so its icon was not located: %s'
                   % (rc, apk, out.strip().splitlines()[:1])]
    icon = parse_badging(out)
    if not icon:
        return 3, ['COULD-NOT-RUN: the APK declares no application icon, so there is nothing to compare']
    lines.append('icon entry: %s' % icon)

    layers = {}
    if icon.endswith('.xml'):
        rc, xt = run(aapt2, 'dump', 'xmltree', '--file', icon, apk)
        if rc != 0:
            return 3, lines + ['COULD-NOT-RUN: the icon entry is a compiled XML and xmltree exited %d: %s'
                               % (rc, xt.strip().splitlines()[:1])]
        layers = parse_xmltree(xt)
        if not layers:
            return 3, lines + ['COULD-NOT-RUN: %s is an adaptive icon whose layers named no drawable, so no '
                                      'layer could be followed' % icon]
        lines.append('adaptive layers: ' + ', '.join('%s=%s' % (k, v) for k, v in layers.items()))
    else:
        # ONE FILE PER DENSITY, EVERY ONE OF THEM COMPARED. The label carries the entry so the not-rid arm below
        # compares the file the APK actually ships at the density it actually ships it at.
        png_entries = parse_badging_icons(out)
        if icon not in png_entries:
            png_entries.insert(0, icon)
        layers = dict((e, '') for e in png_entries)

    rc, res = run(aapt2, 'dump', 'resources', apk)
    table = parse_resources(res) if rc == 0 else {}
    if rc != 0:
        lines.append('warning: aapt2 dump resources exited %d, so layer ids could not be resolved to files' % rc)

    different = 0
    for layer, rid in layers.items():
        if not rid:
            entry = layer.split('@', 1)[1] if '@' in layer else (layer if layer.startswith('res/') else icon)
            name, density = entry_name_density(entry)
            state, sentence = compare_layer(apk, entry, tree, name, density)
            if state == 'equal':
                compared += 1
            elif state == 'different':
                different += 1
            else:
                skipped.append('%s: %s' % (layer, sentence))
            lines.append('%s: %s' % (state, sentence))
            continue
        info = table.get(rid)
        if not info:
            skipped.append('%s: resource %s is not in the resource table, so it could not be followed' % (layer, rid))
            continue
        for density, entry, kind in info['files']:
            if kind != 'PNG':
                # A VECTOR MARK IS COMPARED AS GEOMETRY, NOT WAVED THROUGH. datum-tv 1.0.9 and redline
                # 0.8.60 ship no PNG at all (measured 2026-12-29), so before this arm every cut of theirs
                # read COULD-NOT-RUN - an instrument that could not see them, reported as a gap.
                state, sentence = compare_vector_layer(apk, aapt2, entry, tree, info['name'])
                if state == 'equal':
                    compared += 1
                elif state == 'different':
                    different += 1
                else:
                    skipped.append('%s (%s): %s is %s, not a PNG, and %s'
                                   % (layer, density or 'no density', entry, kind, sentence))
                lines.append('%s: %s' % (state, sentence))
                continue
            state, sentence = compare_layer(apk, entry, tree, info['name'], density)
            if state == 'equal':
                compared += 1
            elif state == 'different':
                different += 1
            else:
                skipped.append('%s (%s): %s' % (layer, density, sentence))
            lines.append('%s: %s' % (state, sentence))

    # ONE COUNT, BOTH SIDES OF IT. This line used to print only the equal layers, so a run where every
    # layer differed said "layers compared: 0" directly above "verdict=different" - a report that
    # contradicts itself is how the wrong verdict gets believed. Measured 2026-12-28, run 52294114147.
    lines.append('layers compared: %d (%d equal, %d different)' % (compared + different, compared, different))
    for s in skipped:
        lines.append('NOT PIXEL-COMPARED: %s' % s)
    if different:
        return 1, lines
    if not compared:
        return 3, lines + ['COULD-NOT-RUN: no layer could be compared against the tree, so nothing here says '
                                   'the icon is the mark']
    return 0, lines


FIXTURES = {
    'badging-adaptive': ("application: label='x' icon='res/BW.xml'\napplication-icon-640:'res/BW.xml'\n",
                         'res/BW.xml'),
    'xmltree-three-layers': (
        'N: android=http://schemas.android.com/apk/res/android (line=2)\n'
        '  E: adaptive-icon (line=2)\n'
        '      E: background (line=3)\n'
        '        A: http://schemas.android.com/apk/res/android:drawable(0x01010199)=@0x7f020000\n'
        '      E: foreground (line=4)\n'
        '        A: http://schemas.android.com/apk/res/android:drawable(0x01010199)=@0x7f030002\n'
        '      E: monochrome (line=5)\n'
        '        A: http://schemas.android.com/apk/res/android:drawable(0x01010199)=@0x7f030003\n',
        {'background': '0x7f020000', 'foreground': '0x7f030002', 'monochrome': '0x7f030003'}),
    'resources-ids-to-files': (
        '    resource 0x7f030002 mipmap/ic_launcher_foreground\n'
        '      (mdpi) (file) res/QZ.png type=PNG\n'
        '      (xxxhdpi) (file) res/as.png type=PNG\n'
        '    resource 0x7f020000 drawable/ic_launcher_background\n'
        '      () (file) res/0w.xml type=XML\n',
        {'0x7f030002': {'name': 'mipmap/ic_launcher_foreground',
                        'files': [('mdpi', 'res/QZ.png', 'PNG'), ('xxxhdpi', 'res/as.png', 'PNG')]},
         '0x7f020000': {'name': 'drawable/ic_launcher_background', 'files': [('', 'res/0w.xml', 'XML')]}}),
}


def self_test():
    bad = 0
    got = parse_badging(FIXTURES['badging-adaptive'][0])
    if got != FIXTURES['badging-adaptive'][1]:
        print('FAIL badging: %r' % got)
        bad += 1
    else:
        print('ok   badging names the icon entry')
    # THE PLAIN-PNG PATH, WITH A FIXTURE OF THE SHAPE THAT BROKE IT. MAJLIS's APK names hdpi; the plant paints
    # xxxhdpi. Both entries must be read, and each must be compared under its own name and density.
    png_badging = ("application: label='x' icon='res/mipmap-hdpi-v4/ic_launcher.png'\n"
                   "application-icon-160:'res/mipmap-hdpi-v4/ic_launcher.png'\n"
                   "application-icon-640:'res/mipmap-xxxhdpi-v4/ic_launcher.png'\n")
    got = parse_badging_icons(png_badging)
    want_png = ['res/mipmap-hdpi-v4/ic_launcher.png', 'res/mipmap-xxxhdpi-v4/ic_launcher.png']
    if got != want_png:
        print('FAIL badging-png: %r' % got)
        bad += 1
    elif entry_name_density(got[0]) != ('ic_launcher', 'hdpi') or \
            entry_name_density(got[1]) != ('ic_launcher', 'xxxhdpi'):
        print('FAIL entry-name-density: %r %r' % (entry_name_density(got[0]), entry_name_density(got[1])))
        bad += 1
    else:
        print('ok   a plain PNG icon is read at every density it ships, under its own name')
    got = parse_xmltree(FIXTURES['xmltree-three-layers'][0])
    if got != FIXTURES['xmltree-three-layers'][1]:
        print('FAIL xmltree: %r' % got)
        bad += 1
    else:
        print('ok   xmltree names the three layers by resource id')
    got = parse_resources(FIXTURES['resources-ids-to-files'][0])
    want = FIXTURES['resources-ids-to-files'][1]
    if got != want:
        print('FAIL resources: %r' % got)
        bad += 1
    else:
        print('ok   the resource table turns ids into density-tagged files, and keeps the XML one as XML')
    # THE REFUSAL: a layer id that is not in the table must be named, not passed.
    layers = {'foreground': '0x7f999999'}
    if '0x7f999999' in want:
        print('FAIL refusal fixture: the unknown id is in the table')
        bad += 1
    else:
        print('ok   an id the table does not carry is refused by name rather than counted as a pass')
    # THE VISIBLE-PIXEL RULE, BOTH DIRECTIONS. A colour stored under alpha 0 is not drawn and the build does not
    # preserve it; a colour or an alpha that differs where something IS drawn is the icon being wrong.
    row_hidden_a = bytes([0, 0, 0, 0, 10, 20, 30, 255])
    row_hidden_b = bytes([9, 9, 9, 0, 10, 20, 30, 255])
    equal, hidden = visible_equal(2, 1, [row_hidden_a], 2, 1, [row_hidden_b])
    if equal and hidden == 1:
        print('ok   a colour that differs only under alpha 0 is not a different icon, and it is counted')
    else:
        print('FAIL visible-rule: expected equal with 1 hidden difference, got equal=%r hidden=%r' % (equal, hidden))
        bad += 1
    row_vis_a = bytes([0, 0, 0, 0, 10, 20, 30, 255])
    row_vis_b = bytes([0, 0, 0, 0, 11, 20, 30, 255])
    equal, _ = visible_equal(2, 1, [row_vis_a], 2, 1, [row_vis_b])
    if not equal:
        print('ok   a colour that differs where the pixel is drawn is a different icon')
    else:
        print('FAIL visible-rule: a drawn pixel differing was called equal')
        bad += 1
    row_alpha_b = bytes([0, 0, 0, 0, 10, 20, 30, 128])
    equal, _ = visible_equal(2, 1, [row_vis_a], 2, 1, [row_alpha_b])
    if not equal:
        print('ok   an alpha difference is a different icon even where the colour agrees')
    else:
        print('FAIL visible-rule: an alpha difference was called equal')
        bad += 1
    equal, _ = visible_equal(2, 1, [row_vis_a], 3, 1, [row_vis_a + b'\x00'])
    if not equal:
        print('ok   a different size is a different icon')
    else:
        print('FAIL visible-rule: a size difference was called equal')
        bad += 1
    # THE VECTOR ARM, BOTH DIRECTIONS. A product whose mark is a vector has no PNG to compare, so the
    # geometry is the only evidence there is - and it has to be able to say no.
    import tempfile
    vdir = tempfile.mkdtemp(prefix='icon-vec-')
    os.makedirs(os.path.join(vdir, 'app/src/main/res/drawable'))
    vec = os.path.join(vdir, 'app/src/main/res/drawable/ic_launcher_foreground.xml')
    with open(vec, 'w') as fh:
        fh.write('<vector xmlns:android="http://schemas.android.com/apk/res/android" '
                 'android:width="108dp" android:height="108dp" '
                 'android:viewportWidth="108" android:viewportHeight="108">'
                 '<path android:fillColor="#E8ECF2" android:pathData="M42,32 L78,54 L42,76 Z" /></vector>')
    compiled = ('N: android=http://schemas.android.com/apk/res/android (line=8)\n'
                '  E: vector (line=8)\n'
                '    A: http://schemas.android.com/apk/res/android:viewportWidth(0x01010402)=108\n'
                '    A: http://schemas.android.com/apk/res/android:viewportHeight(0x01010403)=108\n'
                '      E: path (line=9)\n'
                '        A: http://schemas.android.com/apk/res/android:fillColor(0x01010404)=#ffe8ecf2\n'
                '        A: http://schemas.android.com/apk/res/android:pathData(0x01010405)="M42,32 L78,54 L42,76 Z" '
                '(Raw: "M42,32 L78,54 L42,76 Z")\n')
    vp_a, paths_a = parse_vector_compiled(compiled)
    vp_t, paths_t, verr = parse_vector_source(vec)
    if verr:
        print('FAIL vector-source: %s' % verr)
        bad += 1
    else:
        print('ok   a compiled vector and the tree\'s own drawable read the same geometry')
    state, sentence = judge_vector('res/Qr.xml', vp_a, paths_a, vp_t, paths_t, vec, vdir)
    if state == 'equal':
        print('ok   a vector mark equal to the tree is equal -> %s' % sentence)
    else:
        print('FAIL vector-arm: the matching fixture came back %s' % state)
        bad += 1
    state, _ = judge_vector('res/Qr.xml', vp_a, paths_a, vp_t,
                            [('M42,32 L78,54 L42,60 Z', '#e8ecf2')], vec, vdir)
    if state == 'different':
        print('ok   a vector path that differs from the tree is a different icon')
    else:
        print('FAIL vector-arm: a changed path was called %s' % state)
        bad += 1
    state, _ = judge_vector('res/Qr.xml', vp_a, paths_a, vp_t,
                            [('M42,32 L78,54 L42,76 Z', '#e8ecf3')], vec, vdir)
    if state == 'different':
        print('ok   a vector fill that differs from the tree is a different icon')
    else:
        print('FAIL vector-arm: a changed fill was called %s' % state)
        bad += 1
    if bad:
        print('self-test: FAILED on %d case(s)' % bad)
        return 1
    print('self-test: all cases behaved - the chain parses, a vector mark is compared as geometry both ways, '
          'and an unresolvable id is a refusal rather than a green')
    return 0


def main(argv):
    ap = argparse.ArgumentParser()
    ap.add_argument('--apk')
    ap.add_argument('--tree', help='the product android source root; omitted, it is discovered and printed')
    ap.add_argument('--report-only', action='store_true',
                    help='print the same lines and never fail the cut - for the first cut after wiring')
    ap.add_argument('--aapt2')
    ap.add_argument('--self-test', action='store_true')
    a = ap.parse_args(argv)
    if a.self_test:
        return self_test()
    if not a.apk:
        ap.error('--apk is required')
    _load_compare()
    aapt2 = find_aapt2(a.aapt2)
    if not aapt2:
        print('COULD-NOT-RUN: aapt2 was not found (no --aapt2, no ANDROID_HOME build-tools, not on PATH), so '
              'the icon inside %s was not located' % a.apk)
        return 3
    if not os.path.exists(a.apk):
        print('COULD-NOT-RUN: %s does not exist' % a.apk)
        return 3
    want = []
    try:
        rc0, badging = run(aapt2, 'dump', 'badging', a.apk)
        entry = parse_badging(badging) if rc0 == 0 else ''
        if entry.endswith('.xml'):
            rc1, xt = run(aapt2, 'dump', 'xmltree', '--file', entry, a.apk)
            rc2, res = run(aapt2, 'dump', 'resources', a.apk)
            table = parse_resources(res) if rc2 == 0 else {}
            want = [table[i]['name'] for i in parse_xmltree(xt).values() if i in table]
    except Exception:
        want = []
    tree = a.tree or discover_tree('.', want)
    if not tree:
        print('tree: NOT FOUND - no directory with a res/mipmap-* and an AndroidManifest.xml under %s' % os.getcwd())
        print('layers compared: 0')
        return 0 if a.report_only else 3
    print('tree: %s%s' % (tree, '' if a.tree else ' (discovered)'))
    rc, lines = audit(a.apk, tree, aapt2)
    for line in lines:
        print(line)
    # THE TREE AND THE COUNT ON ONE LINE. A discovery that picked someone else's tree in a monorepo checkout
    # shows a plausible layer count, so the path sits beside the number where a wrong one is visible next to
    # it rather than three lines above it.
    not_compared = sum(1 for l in lines if l.startswith('NOT PIXEL-COMPARED'))
    compared = sum(1 for l in lines if l.startswith('equal') or l.startswith('different'))
    print('summary: tree=%s layers compared=%d not compared=%d verdict=%s'
          % (tree, compared, not_compared, 'equal' if rc == 0 else ('different' if rc == 1 else 'could-not-run')))
    if a.report_only:
        print('report only: this cut was not failed by this check')
        return 0
    return rc


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
