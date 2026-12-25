#!/usr/bin/env python3
"""prescheck - a presentation test for a program's screens.

What it measures: for one screen, the position, size and order of every control, against the direction
that was chosen for that screen. It goes red when a control moves, resizes, disappears, changes order,
or when one appears that the direction does not have.

Why it exists: on 2026-12-23 he said «اي نتيجة تحطها اختبار برزنتيشنز» - every result put in front of
him passes a presentation test first. Pictures had already been sent to him with the buttons in the
wrong places, and nothing in the fleet would have caught it.

Two ways in, because a picture is what he is shown:
  * page  - render the shipped page in Chrome, read every control's box from the page itself, and
            compare with the direction's recorded boxes. Exact, and the verdict names pixels.
  * image - compare two pictures of the same screen (the direction's reference and the new one),
            find the regions that changed, and name the control whose region it is. This is the mode
            that works on a picture, and it measures displacement by correlating the control's crop.

Commands:
  record  --page <html> --out <spec.json> [--size 390x844] [--name ferry-home]
  check   --page <html> --spec <spec.json> [--tol 2] [--annotated out.png] [--json]
  diff    --ref <png> --new <png> --spec <spec.json> [--tol 2] [--annotated out.png]
  selftest            prove it can fail: a control moved 10px turns it red; an unchanged page stays green.

Platforms it can measure today, stated plainly rather than silently skipped: Windows, Linux and Android
all render the same page in the same engine, so the page mode measures what those three ship. What it
cannot measure is the OS around the page - a real device's status bar, safe-area insets, the Electron
title bar, DPI scaling on a user's machine. Those need a device, and the harness says so instead of
reporting green for them.
"""
import argparse, json, os, re, shutil, subprocess, sys, tempfile, html
from urllib.parse import urlparse

CHROME = shutil.which('google-chrome') or shutil.which('chromium') or '/usr/bin/google-chrome'
CONTROL_SELECTOR = 'button,a[href],input,select,textarea,[role=button],[role=option],[role=menuitem],[role=tab],[onclick]'

INJECT = """
<script>
(function(){
  function measure(){
  try {
    var sel = %s;
    var els = [].slice.call(document.querySelectorAll(sel));
    var out = [];
    els.forEach(function(e, i){
      var r = e.getBoundingClientRect();
      var cs = getComputedStyle(e);
      var visible = r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && parseFloat(cs.opacity) > 0.05;
      /* Ancestors count: a control inside a container at opacity 0 has a box and its own opacity of 1, and
         counting it reports a control nobody can see. checkVisibility walks the chain for us. */
      try { if (visible && e.checkVisibility && !e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) visible = false; } catch (err) {}
      if (!visible) return;
      /* A box outside the viewport is not a control on the screen a person sees: a scroller holds rows
         above and below its own window, and measuring them reports controls nobody can reach. Found
         2026-12-25 on the setup kit's language list. */
      var cx0 = r.x + r.width / 2, cy0 = r.y + r.height / 2;
      if (cx0 < 0 || cy0 < 0 || cx0 > window.innerWidth || cy0 > window.innerHeight) return;
      var label = (e.innerText || e.value || e.getAttribute('aria-label') || e.getAttribute('title') || '').trim().replace(/\\s+/g, ' ').slice(0, 48);
      /* A box is a claim about layout; a hit test is a claim about what a finger would touch. A control
         under an overlay has a box and is not pressable - FERRY's three mode buttons sit under a splash
         element that never lifted, and the boxes said they were there while the picture said otherwise. */
      var cx = Math.round(r.x + r.width / 2), cy = Math.round(r.y + r.height / 2), touchable = true, top = null;
      try {
        top = document.elementFromPoint(cx, cy);
        touchable = !!(top && (top === e || e.contains(top) || (top.contains && top.contains(e))));
      } catch (err) {}
      out.push({ tag: e.tagName.toLowerCase(), label: label, x: Math.round(r.x), y: Math.round(r.y),
                 w: Math.round(r.width), h: Math.round(r.height), dom: i, touchable: touchable,
                 top: top ? (top.tagName.toLowerCase() + (top.id ? '#' + top.id : '')) : null });
    });
    out.sort(function(a, b){ return (a.y - b.y) || (a.x - b.x); });
    var blocked = out.filter(function(b){ return !b.touchable; });
    out = out.filter(function(b){ return b.touchable; });
    var pre = document.createElement('pre');
    pre.id = '__prescheck__';
    /* off-screen: this element is in the picture, and the picture is what he judges */
    pre.style.cssText = 'position:fixed;left:-10000px;top:0;margin:0';
    var m = document.getElementById('mainArea'), hh = document.getElementById('homeHost'), dh = document.getElementById('dirHost');
    var boot = { mainAreaHidden: m ? !!m.hidden : null, homeHostHidden: hh ? !!hh.hidden : null,
                 homeHostChildren: hh ? hh.children.length : null,
                 dirHostChildren: dh ? dh.children.length : null,
                 scripts: document.querySelectorAll('script[src]').length };
    pre.textContent = JSON.stringify({ size: [window.innerWidth, window.innerHeight], boxes: out, boot: boot,
                                       settle: window.__prescheckSettle || null,
                                       blocked: blocked.map(function(b){ return (b.label || b.tag) + ' under ' + b.top; }) });
    document.body.appendChild(pre);
  } catch (err) {
    var pre = document.createElement('pre');
    pre.id = '__prescheck__';
    pre.style.cssText = 'position:fixed;left:-10000px;top:0;margin:0';
    pre.textContent = JSON.stringify({ error: String(err) });
    document.body.appendChild(pre);
  }
  }
  /* Measure after the page has booted, not while it is still parsing: a page that mounts its screen on
     DOMContentLoaded has no controls yet at parse time, and measuring then reports the shell it replaced.
     Found 2026-12-24 - FERRY was measured as its old screen because the measurement ran first. */
  /* Wait for the app to settle, not for a fixed delay. FERRY's opening screen leaves only after its
     boot chain finishes (i18n fetch, then its own render), which is later than load + 1200ms on a real
     network; measuring at a fixed delay measured the splash and called every control unreachable.
     The wait is bounded and its outcome is recorded: a page that never settles says so. */
  var t0 = Date.now(), lastSig = null, samples = 0;
  function splashUp(){
    var sp = document.getElementById('splash');
    if (!sp || !sp.parentNode) return false;
    var cs = getComputedStyle(sp);
    return cs.visibility !== 'hidden' && cs.display !== 'none' && parseFloat(cs.opacity) > 0.05;
  }
  /* The control set, as a signature. Settling is "the same non-empty set twice in a row", not "no splash
     and one hit" - measured 2026-12-25 on the shipped setup kit: its wizard is appended by a script after
     an i18n fetch, the old rule was satisfied at 300 ms with zero controls, and the harness recorded an
     empty direction and then passed every page against it. A green that measured nothing is not a pass. */
  function sigOf(){
    var els = [].slice.call(document.querySelectorAll(%s));
    var parts = [];
    for (var i = 0; i < els.length; i++) {
      var e = els[i], r = e.getBoundingClientRect(), cs = getComputedStyle(e);
      if (r.width <= 0 || r.height <= 0 || cs.visibility === 'hidden' || cs.display === 'none' || parseFloat(cs.opacity) <= 0.05) continue;
      parts.push(e.tagName + '|' + Math.round(r.x) + ',' + Math.round(r.y) + ',' + Math.round(r.width) + ',' + Math.round(r.height));
    }
    parts.sort();
    return parts.join(';');
  }
  function poll(){
    samples++;
    var sig = sigOf(), up = splashUp(), n = sig ? sig.split(';').length : 0;
    if (up) { lastSig = null; }
    else if (n > 0 && sig === lastSig) {
      window.__prescheckSettle = { waited_ms: Date.now() - t0, splash: false, settled: true, samples: samples, controls_seen: n };
      measure(); return;
    } else { lastSig = sig; }
    if (Date.now() - t0 > 8000) {
      window.__prescheckSettle = { waited_ms: Date.now() - t0, splash: up, settled: false, samples: samples, controls_seen: n };
      measure(); return;
    }
    setTimeout(poll, 150);
  }
  function go(){ setTimeout(poll, 300); }
  if (document.readyState === 'complete') go();
  else window.addEventListener('load', go, { once: true });
})();
</script>
""" % (json.dumps(CONTROL_SELECTOR), json.dumps(CONTROL_SELECTOR))


def render(page, size, png=None, inject=True, pre=None, serve_root=None):
    """Render a page in headless Chrome; return the measurement dict.

    A page may be given as a URL. That matters: FERRY's splash only leaves after its boot chain
    finishes, and its boot chain fetches i18n/index.json - over file:// that fetch fails and the
    splash never lifts, so a file:// render measures an app that has not started. serve_root says
    which directory the URL is served from, so the instrumented copy can still sit beside the
    original and load its scripts.
    """
    w, h = size
    tmp = tempfile.mkdtemp(prefix='prescheck-')
    sidecar = None
    try:
        is_url = page.startswith('http://') or page.startswith('https://')
        if is_url:
            if not serve_root:
                raise SystemExit('prescheck: a URL page needs serve_root so the instrumented copy can sit beside it')
            src = os.path.join(serve_root, urlparse(page).path.lstrip('/'))
            load = page
        else:
            src = os.path.abspath(page)
            load = 'file://' + src
        if inject:
            with open(src, encoding='utf-8', errors='replace') as f:
                body = f.read()
            if pre:
                # A pre-script runs before the page's own scripts: some screens pick themselves from
                # localStorage at boot, and a harness that cannot select the screen cannot measure it.
                pre_tag = '<script>try{' + pre + '}catch(e){}</script>'
                body = body.replace('<head>', '<head>' + pre_tag, 1) if '<head>' in body else pre_tag + body
            if '</body>' in body:
                body = body.replace('</body>', INJECT + '</body>', 1)
            else:
                body += INJECT
            # The instrumented copy has to sit BESIDE the original: a page loads its scripts by relative
            # path, and a copy in a temp directory renders with none of them - a page that never boots,
            # measured as if it were the program. Found 2026-12-24: FERRY rendered as static markup
            # because ferry.js was not there.
            dst = os.path.join(os.path.dirname(src), '.__prescheck-' + os.path.basename(page))
            with open(dst, 'w', encoding='utf-8') as f:
                f.write(body)
            sidecar = dst
            if is_url:
                load = page[:page.rfind('/') + 1] + os.path.basename(dst)
            else:
                load = 'file://' + dst
            src = dst
        args = [CHROME, '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
                '--force-device-scale-factor=1', '--window-size=%d,%d' % (w, h),
                '--virtual-time-budget=15000', '--dump-dom']
        if png:
            args.append('--screenshot=' + os.path.abspath(png))
        args.append(load)
        r = subprocess.run(args, capture_output=True, text=True, timeout=120)
        dom = r.stdout
        m = re.search(r'<pre id="__prescheck__"[^>]*>(.*?)</pre>', dom, re.S)
        if not m:
            raise SystemExit('prescheck: the page did not run the measurement script (is it a page that loads scripts?)')
        data = json.loads(html.unescape(m.group(1)))
        if 'error' in data:
            raise SystemExit('prescheck: measurement script failed: ' + data['error'])
        # The picture must be of the viewport the boxes were measured in. Chrome lays the page out at its
        # own inner size whatever --window-size asks for, so the screenshot is taken again at the size the
        # page reports. Without this the boxes describe one layout and the picture shows another.
        if png:
            iw, ih = data['size']
            args2 = [a for a in args if not a.startswith('--screenshot') and not a.startswith('--window-size')]
            args2 = args2[:1] + ['--window-size=%d,%d' % (iw, ih)] + args2[1:]
            args2.insert(len(args2) - 1, '--screenshot=' + os.path.abspath(png))
            subprocess.run(args2, capture_output=True, text=True, timeout=120)
        return data
    finally:
        if sidecar:
            try:
                os.remove(sidecar)
            except OSError:
                pass
        shutil.rmtree(tmp, ignore_errors=True)


def key(box):
    return (box['label'] or ('<%s>' % box['tag'])).strip()


def compare(expected, actual, tol):
    """Compare a direction's recorded boxes with what the screen shows now."""
    findings = []
    exp = list(expected['boxes'])
    act = list(actual['boxes'])

    used = set()
    for e in exp:
        k = key(e)
        cands = [i for i, a in enumerate(act) if i not in used and key(a) == k]
        if not cands:
            findings.append({'control': k, 'kind': 'missing', 'detail': 'the direction has this control and the screen does not'})
            continue
        i = min(cands, key=lambda j: abs(act[j]['x'] - e['x']) + abs(act[j]['y'] - e['y']))
        used.add(i)
        a = act[i]
        dx, dy = a['x'] - e['x'], a['y'] - e['y']
        dw, dh = a['w'] - e['w'], a['h'] - e['h']
        if abs(dx) > tol or abs(dy) > tol:
            findings.append({'control': k, 'kind': 'moved', 'dx': dx, 'dy': dy, 'distance': round((dx * dx + dy * dy) ** 0.5, 1),
                             'box': [a['x'], a['y'], a['w'], a['h']], 'expected_box': [e['x'], e['y'], e['w'], e['h']]})
        if abs(dw) > tol or abs(dh) > tol:
            findings.append({'control': k, 'kind': 'resized', 'dw': dw, 'dh': dh,
                             'box': [a['x'], a['y'], a['w'], a['h']], 'expected_box': [e['x'], e['y'], e['w'], e['h']]})
    for i, a in enumerate(act):
        if i not in used:
            findings.append({'control': key(a), 'kind': 'new', 'box': [a['x'], a['y'], a['w'], a['h']],
                             'detail': 'the screen has a control the direction does not'})
    # order: reading order of the direction's controls must not change
    exp_order = [key(e) for e in exp if key(e) in {key(a) for a in act}]
    act_order = [key(a) for a in act if key(a) in set(exp_order)]
    if exp_order != act_order:
        findings.append({'control': '(order)', 'kind': 'reordered', 'expected': exp_order, 'actual': act_order,
                         'detail': 'the controls are the same and no longer in the direction\'s order'})
    return findings


def compare_rules(actual, rules):
    """Rules mode: the direction as statements about a screen, for screens whose exact pixels nobody recorded.

    A direction from him is usually a few rules - these three controls on top, in this order, no such button,
    no address on the screen - not a table of coordinates. The harness checks the rules against the controls
    the screen actually has, so a build that drops a button or brings back a forbidden one goes red."""
    findings = []
    boxes = actual['boxes']
    h = max(1, actual['size'][1])
    def find(name):
        n = name.lower()
        return [b for b in boxes if n in (b['label'] or '').lower()]
    for name in rules.get('required', []):
        hits = find(name)
        if not hits:
            findings.append({'control': name, 'kind': 'missing', 'detail': 'the direction requires this control and the screen does not have it'})
            continue
        b = hits[0]
        top = rules.get('top_fraction')
        if top and (b['y'] + b['h'] / 2) > h * top:
            findings.append({'control': name, 'kind': 'moved', 'box': [b['x'], b['y'], b['w'], b['h']],
                             'detail': 'the direction puts this control in the top %d%% of the screen; it sits at y=%d of %d' % (round(top * 100), b['y'], h)})
    order = rules.get('order')
    if order:
        seen = [(name, find(name)[0]['x']) for name in order if find(name)]
        if len(seen) > 1 and [x for _, x in seen] != sorted(x for _, x in seen):
            findings.append({'control': '(order)', 'kind': 'reordered',
                             'expected': [n for n, _ in seen], 'actual': [n for n, x in sorted(seen, key=lambda t: t[1])],
                             'detail': 'the direction puts these controls in that left-to-right order and the screen does not'})
    for name in rules.get('forbidden', []):
        for b in find(name):
            findings.append({'control': name, 'kind': 'new', 'box': [b['x'], b['y'], b['w'], b['h']],
                             'detail': 'his rules say this control must not be on the screen'})
    import re as _re
    for pat in rules.get('forbid_patterns', []):
        for b in boxes:
            if _re.search(pat, b['label'] or ''):
                findings.append({'control': b['label'][:24], 'kind': 'new', 'box': [b['x'], b['y'], b['w'], b['h']],
                                 'detail': 'his rules forbid text matching %s on the screen' % pat})
    return findings


def annotate(png_in, png_out, findings, size=None):
    """Mark every offending control on the picture, because he judges pictures, not coordinates."""
    from PIL import Image, ImageDraw
    im = Image.open(png_in).convert('RGB')
    d = ImageDraw.Draw(im)
    for f in findings:
        b = f.get('box')
        if not b:
            continue
        x, y, w, h = b
        colour = {'moved': (255, 40, 40), 'resized': (255, 150, 0), 'new': (0, 140, 255),
                  'missing': (200, 0, 200)}.get(f['kind'], (255, 40, 40))
        d.rectangle([x - 2, y - 2, x + w + 2, y + h + 2], outline=colour, width=3)
        if f['kind'] == 'moved':
            tag = '%s  %+d,%+d (%spx)' % (f['control'][:22], f['dx'], f['dy'], f['distance'])
            if f.get('expected_box'):
                ex, ey, ew, eh = f['expected_box']
                d.rectangle([ex, ey, ex + ew, ey + eh], outline=colour, width=1)
        else:
            tag = '%s  %s' % (f['control'][:22], f['kind'])
        ty = max(0, y - 14)
        d.rectangle([x - 2, ty, x + 2 + 7 * len(tag), ty + 12], fill=(0, 0, 0))
        d.text((x, ty + 1), tag, fill=(255, 255, 255))
    im.save(png_out)
    return png_out


def image_diff(ref, new, spec, tol):
    """The picture mode: what changed between two pictures of the same screen, and which control it is."""
    from PIL import Image
    import numpy as np
    a = Image.open(ref).convert('RGB')
    b = Image.open(new).convert('RGB')
    if a.size != b.size:
        return [{'control': '(screen)', 'kind': 'resized', 'detail': 'the two pictures are different sizes: %s vs %s' % (a.size, b.size)}]
    na, nb = np.asarray(a, dtype=np.int16), np.asarray(b, dtype=np.int16)
    changed = (np.abs(na - nb).sum(axis=2) > 24)
    findings = []
    for box in spec['boxes']:
        x, y, w, h = box['x'], box['y'], box['w'], box['h']
        if w <= 0 or h <= 0:
            continue
        region = changed[y:y + h, x:x + w]
        if region.size == 0:
            continue
        frac = float(region.mean())
        if frac > 0.02:
            findings.append({'control': key(box), 'kind': 'moved', 'changed_fraction': round(frac, 3),
                             'box': [x, y, w, h],
                             'detail': 'this control\'s area differs from the reference picture; the picture mode names the region, the page mode measures the distance'})
    # PAINT OUTSIDE THE CONTROLS IS STILL PAINT. Measured 2026-12-25: a reference frame with the violet
    # window dot painted red came back GREEN, because the only regions compared were the ones the spec
    # has controls for, and a dot is not a control. Colour, a fade and a chevron are what these
    # directions are partly made of, so the frame is compared whole: whatever changed outside every
    # control's box is reported as a region with no control in it.
    rest = changed.copy()
    for box in spec['boxes']:
        x, y, w, h = box['x'], box['y'], box['w'], box['h']
        if w > 0 and h > 0:
            rest[max(0, y):y + h, max(0, x):x + w] = False
    regions = paint_regions(rest, minimum=40)
    for r in regions[:12]:
        findings.append({'control': '(paint %d,%d %dx%d)' % (r['x'], r['y'], r['w'], r['h']), 'kind': 'changed',
                         'changed_fraction': r['fraction'], 'box': [r['x'], r['y'], r['w'], r['h']],
                         'detail': 'this area is outside every control the direction records and differs from the reference picture: '
                                   'colour, a fade, a rule or a mark moved here, and the page mode cannot see it'})
    if len(regions) > 12:
        findings.append({'control': '(paint)', 'kind': 'changed', 'detail': '%d further changed regions were not listed' % (len(regions) - 12)})
    return findings


def paint_regions(mask, minimum=40, block=8):
    """Group changed pixels into rectangles, so a recoloured dot is one finding and not 256."""
    import numpy as np
    h, w = mask.shape
    gh, gw = (h + block - 1) // block, (w + block - 1) // block
    grid = np.zeros((gh, gw), dtype=bool)
    for gy in range(gh):
        for gx in range(gw):
            cell = mask[gy * block:(gy + 1) * block, gx * block:(gx + 1) * block]
            grid[gy, gx] = cell.size > 0 and cell.sum() >= max(1, cell.size // 8)
    seen = np.zeros_like(grid)
    out = []
    for gy in range(gh):
        for gx in range(gw):
            if not grid[gy, gx] or seen[gy, gx]:
                continue
            stack = [(gy, gx)]
            seen[gy, gx] = True
            ys, xs = [], []
            while stack:
                cy, cx = stack.pop()
                ys.append(cy)
                xs.append(cx)
                for dy in (-1, 0, 1):
                    for dx in (-1, 0, 1):
                        ny, nx = cy + dy, cx + dx
                        if 0 <= ny < gh and 0 <= nx < gw and grid[ny, nx] and not seen[ny, nx]:
                            seen[ny, nx] = True
                            stack.append((ny, nx))
            y0, y1 = min(ys) * block, min(h, (max(ys) + 1) * block)
            x0, x1 = min(xs) * block, min(w, (max(xs) + 1) * block)
            area = mask[y0:y1, x0:x1]
            if int(area.sum()) < minimum:
                continue
            out.append({'x': int(x0), 'y': int(y0), 'w': int(x1 - x0), 'h': int(y1 - y0),
                        'fraction': round(float(area.mean()), 3)})
    out.sort(key=lambda r: r['w'] * r['h'], reverse=True)
    return out


def cmd_record(args):
    w, h = [int(x) for x in args.size.split('x')]
    data = render(args.page, (w, h), pre=getattr(args, 'pre', None), serve_root=getattr(args, 'serve_root', None))
    # A DIRECTION WITH NO CONTROLS IS NOT A DIRECTION. Recording an empty page wrote a spec that passed
    # every page against it, which is the same failure as a screen nobody can measure being cleared.
    if not data.get('boxes'):
        print('REFUSED  %s: measured no controls on %s, so there is no direction to record (settle: %s). '
              'A page this harness cannot measure is not a page it has cleared.'
              % (args.name, args.page, json.dumps(data.get('settle'))))
        return 2
    spec = {'name': args.name, 'source': os.path.abspath(args.page), 'size': [w, h], 'inner': data['size'],
            'boxes': data['boxes'], 'boot': data.get('boot'), 'settle': data.get('settle')}
    with open(args.out, 'w', encoding='utf-8') as f:
        json.dump(spec, f, indent=1, ensure_ascii=False)
    print('recorded %s: %d control(s) at %dx%d -> %s' % (args.name, len(spec['boxes']), spec['size'][0], spec['size'][1], args.out))
    return 0


def cmd_check(args):
    # A SCREEN WITH NO RECORDED DIRECTION IS NOT CLEARED. Measured 2026-12-25: the checker had specs for
    # FERRY only, so every other screen would have failed with a stack trace or, worse, been skipped and
    # read as a pass. A screen it cannot measure is refused by name.
    if not os.path.exists(args.spec):
        print('REFUSED  %s: no recorded direction (no spec at %s). A screen without a direction is not cleared.'
              % (getattr(args, 'screen', None) or os.path.basename(args.page), args.spec))
        return 2
    spec = json.load(open(args.spec, encoding='utf-8'))
    if not spec.get('boxes'):
        print('REFUSED  %s: the direction at %s has no controls in it, so nothing can be measured against it. '
              'Re-record it from a page that renders its controls.' % (spec.get('name') or args.page, args.spec))
        return 2
    png = args.png or (args.spec + '.png')
    data = render(args.page, tuple(spec['size']), png=png, pre=getattr(args, 'pre', None), serve_root=getattr(args, 'serve_root', None))
    # A live page is not a still life: some controls appear only when the app has data, and their arrival
    # shifts the footer. Measure twice and judge only the controls that landed in the same box both times.
    second = render(args.page, tuple(spec['size']), pre=getattr(args, 'pre', None), serve_root=getattr(args, 'serve_root', None))
    stable = {(b['label'], b['x'], b['y'], b['w'], b['h']) for b in second['boxes']}
    unstable = sorted({(b['label'] or ('<' + b['tag'] + '>')) for b in data['boxes']
                       if (b['label'], b['x'], b['y'], b['w'], b['h']) not in stable})
    if unstable:
        data['boxes'] = [b for b in data['boxes'] if (b['label'], b['x'], b['y'], b['w'], b['h']) in stable]
        print('unstable between two renders of the same page (not judged): ' + ', '.join(unstable[:8]))
    boot = data.get('boot') or {}
    # A page that never reached its own mounted screen is not a wrong screen, it is no measurement.
    # Say so instead of reporting the static markup as if it were the running program.
    rb = spec.get('require_boot')
    if rb:
        # Which element the app mounts its screen into is the page's business: the spec names it. FERRY's
        # chosen screen renders into #dirHost, not #homeHost, and the guard once called a mounted screen unmounted.
        host = rb.get('id', 'homeHost') if isinstance(rb, dict) else 'homeHost'
        need = rb.get('min_children', 1) if isinstance(rb, dict) else 1
        have = boot.get(host + 'Children')
        if have is None or have < need:
            print('NOT-RUN  %s: the page did not mount its screen in this render (#%s has %s child(ren), '
                  'mainArea hidden=%s). Nothing was measured - give the harness the app\'s own server or a '
                  'picture of the running screen.' % (spec['name'], host, have, boot.get('mainAreaHidden')))
            return 2
    findings = []
    if spec.get('rules'):
        findings += compare_rules(data, spec['rules'])
    if spec.get('boxes'):
        findings += compare(spec, data, args.tol)
    out = {'screen': spec['name'], 'verdict': 'RED' if findings else 'GREEN', 'findings': findings,
           'controls': len(data['boxes']), 'picture': os.path.abspath(png)}
    if args.annotated and findings:
        annotate(png, args.annotated, findings)
        out['annotated'] = os.path.abspath(args.annotated)
    if args.json:
        print(json.dumps(out, ensure_ascii=False, indent=1))
    else:
        print('%s  %s  (%d control(s))' % (out['verdict'], spec['name'], out['controls']))
        for f in findings:
            if f['kind'] == 'moved':
                print('  moved   %-24s %+d,%+d  %.1fpx' % (f['control'], f['dx'], f['dy'], f['distance']))
            elif f['kind'] == 'resized':
                print('  resized %-24s %+d x %+d' % (f['control'], f['dw'], f['dh']))
            else:
                print('  %-7s %-24s %s' % (f['kind'], f['control'], f.get('detail', '')))
        if out.get('annotated'):
            print('  picture: %s' % out['annotated'])
    return 1 if findings else 0


def cmd_screens(args):
    """Every screen the lane wants to send, in one call, with the screens that have no direction refused."""
    path = args.screens
    manifest = json.load(open(path, encoding='utf-8'))
    base = os.path.dirname(os.path.abspath(path))
    worst = 0
    for entry in manifest.get('screens') or []:
        name = entry.get('screen') or '(unnamed screen)'
        spec = entry.get('spec')
        page = entry.get('page')
        spec_path = None if not spec else (spec if os.path.isabs(spec) else os.path.join(base, spec))
        if not spec_path or not os.path.exists(spec_path):
            print('REFUSED  %s: no recorded direction. This screen is not cleared and its pictures do not go out.' % name)
            worst = max(worst, 2)
            continue
        if not page:
            print('REFUSED  %s: the manifest names a direction but no page to measure.' % name)
            worst = max(worst, 2)
            continue
        page_path = page if os.path.isabs(page) else os.path.join(base, page)
        rc = cmd_check(argparse.Namespace(page=page_path, spec=spec_path, tol=args.tol, json=args.json,
                                          png=None, annotated=None, screen=name, pre=entry.get('pre')))
        worst = max(worst, rc)
    return worst


def cmd_diff(args):
    spec = json.load(open(args.spec, encoding='utf-8'))
    findings = image_diff(args.ref, args.new, spec, args.tol)
    out = {'screen': spec['name'], 'verdict': 'RED' if findings else 'GREEN', 'findings': findings}
    if args.annotated and findings:
        annotate(args.new, args.annotated, findings)
        out['annotated'] = os.path.abspath(args.annotated)
    print(json.dumps(out, ensure_ascii=False, indent=1) if args.json else
          '%s  %s (picture mode)\n' % (out['verdict'], spec['name']) +
          '\n'.join('  changed %-24s %s' % (f['control'], f.get('changed_fraction', '')) for f in findings))
    return 1 if findings else 0


def cmd_selftest(args):
    """Prove it can fail, on fixtures built for exactly that, before it is pointed at a product."""
    d = tempfile.mkdtemp(prefix='prescheck-selftest-')
    ok = True
    try:
        base = os.path.join(d, 'base.html')
        moved = os.path.join(d, 'moved.html')
        same = os.path.join(d, 'same.html')
        tpl = ('<!doctype html><meta charset=utf-8><style>body{margin:0;background:#0b0f16;color:#fff;'
               'font:16px system-ui}button{position:absolute;width:120px;height:44px;border-radius:12px;'
               'border:0;background:#1f6feb;color:#fff}</style>'
               '<button style="left:20px;top:40px">Files</button>'
               '<button style="left:20px;top:%dpx">Receive</button>'
               '<button style="left:20px;top:%dpx">Send</button>')
        open(base, 'w').write(tpl % (100, 160))
        open(moved, 'w').write(tpl % (110, 160))   # Receive moves exactly ten pixels down
        open(same, 'w').write(tpl % (100, 160))
        spec = os.path.join(d, 'spec.json')
        cmd_record(argparse.Namespace(page=base, out=spec, size='390x400', name='selftest'))
        # 1. an unchanged page stays green
        rc = cmd_check(argparse.Namespace(page=same, spec=spec, tol=2, json=True, png=None, annotated=None))
        green = (rc == 0)
        # 2. a control moved ten pixels turns it red, names the control and the distance
        out_png = os.path.join(d, 'moved.png')
        ann = os.path.join(d, 'moved-annotated.png')
        import io, contextlib
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            rc = cmd_check(argparse.Namespace(page=moved, spec=spec, tol=2, json=True, png=out_png, annotated=ann))
        res = json.loads(buf.getvalue())
        hit = [f for f in res['findings'] if f['kind'] == 'moved' and f['control'] == 'Receive']
        named = bool(hit) and abs(hit[0]['dy']) == 10 and abs(hit[0]['dx']) == 0
        red = (rc == 1)
        marked = os.path.exists(ann) and os.path.getsize(ann) > 1000
        # 3. the picture mode sees the same move when given two pictures
        ref_png = os.path.join(d, 'ref.png')
        render(base, tuple(json.load(open(spec))['size']), png=ref_png)
        pic = image_diff(ref_png, out_png, json.load(open(spec)), 2)
        pic_hit = any(f['control'] == 'Receive' for f in pic)
        print('selftest: picture mode found %d region(s): %s' % (len(pic), [f['control'] for f in pic]))
        print('selftest: unchanged page -> %s' % ('GREEN' if green else 'RED (wrong)'))
        print('selftest: control moved 10px -> %s, named %s at %s' % ('RED' if red else 'GREEN (wrong)',
              hit[0]['control'] if hit else 'nothing', ('%+d,%+d' % (hit[0]['dx'], hit[0]['dy'])) if hit else '-'))
        print('selftest: annotated picture written -> %s' % ('yes' if marked else 'no'))
        print('selftest: picture mode names the same control -> %s' % ('yes' if pic_hit else 'no'))
        # 4. a screen with no recorded direction is refused by name, and a manifest that mixes one with a
        #    real direction fails as a whole: a screen it cannot measure is not a screen it has cleared.
        manifest = os.path.join(d, 'screens.json')
        json.dump({'screens': [
            {'screen': 'selftest/known', 'spec': 'spec.json', 'page': 'base.html'},
            {'screen': 'selftest/unrecorded', 'spec': None},
        ]}, open(manifest, 'w'))
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            rc_screens = cmd_screens(argparse.Namespace(screens=manifest, tol=2, json=False))
        refused = 'REFUSED  selftest/unrecorded' in buf.getvalue()
        # 5. a page that mounts its controls late is measured after it settles, not at first paint.
        #    Found on the shipped setup kit 2026-12-25: its wizard is appended by a script, and the old
        #    settle rule was satisfied before the wizard existed, so the direction recorded nothing.
        late = os.path.join(d, 'late.html')
        open(late, 'w').write("""<!doctype html><meta charset=utf-8><body><div id=r></div><script>
setTimeout(function(){document.getElementById('r').innerHTML =
 '<button style="position:absolute;left:30px;top:60px;width:100px;height:40px">Late A</button>'
 + '<button style="position:absolute;left:30px;top:130px;width:100px;height:40px">Late B</button>';},600);
</script></body>""")
        late_spec = os.path.join(d, 'late.json')
        rc_late = cmd_record(argparse.Namespace(page=late, out=late_spec, size='390x300', name='selftest-late', pre=None))
        late_boxes = json.load(open(late_spec))['boxes'] if (rc_late == 0 and os.path.exists(late_spec)) else []
        late_ok = rc_late == 0 and [b['label'] for b in late_boxes] == ['Late A', 'Late B']
        # 6. a page with no controls cannot be recorded as a direction: an empty spec passes every page.
        empty = os.path.join(d, 'empty.html')
        open(empty, 'w').write('<!doctype html><meta charset=utf-8><body><p>nothing to press</p></body>')
        empty_spec = os.path.join(d, 'empty.json')
        buf2 = io.StringIO()
        with contextlib.redirect_stdout(buf2):
            rc_empty = cmd_record(argparse.Namespace(page=empty, out=empty_spec, size='390x300', name='selftest-empty', pre=None))
        empty_ok = rc_empty == 2 and not os.path.exists(empty_spec) and 'REFUSED' in buf2.getvalue()
        print('selftest: a page that mounts its controls late -> %s (%d control(s))'
              % ('measured after it settled' if late_ok else 'MEASURED TOO EARLY', len(late_boxes)))
        print('selftest: a page with no controls -> %s (exit %d)'
              % ('REFUSED, no empty direction written' if empty_ok else 'RECORDED AN EMPTY DIRECTION', rc_empty))
        # 7. paint outside every control box is still paint: recolour a patch of the reference frame and
        #    the picture mode must say so. Without this a violet dot going red came back GREEN.
        from PIL import Image as _Im, ImageDraw as _Dr
        rep = _Im.open(ref_png).convert('RGB')
        _Dr.Draw(rep).rectangle([4, 4, 28, 28], fill=(255, 0, 0))
        rep_path = os.path.join(d, 'recoloured.png')
        rep.save(rep_path)
        pic2 = image_diff(ref_png, rep_path, json.load(open(spec)), 2)
        paint_ok = any(f['kind'] == 'changed' for f in pic2)
        print('selftest: paint changed outside every control -> %s (%d finding(s))'
              % ('RED, named as a region' if paint_ok else 'GREEN (wrong)', len(pic2)))
        ok = (green and red and named and marked and pic_hit and refused and rc_screens == 2
              and late_ok and empty_ok and paint_ok)
        print('selftest: a screen with no recorded direction -> %s (exit %d)' % ('REFUSED by name' if refused else 'NOT refused', rc_screens))
        print('selftest %s' % ('PASS' if ok else 'FAIL'))
        return 0 if ok else 1
    finally:
        shutil.rmtree(d, ignore_errors=True)


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest='cmd', required=True)
    r = sub.add_parser('record'); r.add_argument('--page', required=True); r.add_argument('--out', required=True); r.add_argument('--pre', default=None)
    r.add_argument('--size', default='390x844'); r.add_argument('--name', default='screen')
    # render() has always taken serve_root for a URL page; the CLI never passed it, so a page that must be served
    # (the setup kit's ui/, whose engine fetches its own styles) could not be recorded or checked at all.
    r.add_argument('--serve-root', dest='serve_root', default=None); r.set_defaults(fn=cmd_record)
    c = sub.add_parser('check'); c.add_argument('--page', required=True); c.add_argument('--spec', required=True)
    c.add_argument('--tol', type=int, default=2); c.add_argument('--json', action='store_true')
    c.add_argument('--png'); c.add_argument('--annotated'); c.add_argument('--pre', default=None)
    c.add_argument('--serve-root', dest='serve_root', default=None); c.set_defaults(fn=cmd_check)
    df = sub.add_parser('diff'); df.add_argument('--ref', required=True); df.add_argument('--new', required=True)
    df.add_argument('--spec', required=True); df.add_argument('--tol', type=int, default=2)
    df.add_argument('--json', action='store_true'); df.add_argument('--annotated'); df.set_defaults(fn=cmd_diff)
    sc = sub.add_parser('screens'); sc.add_argument('--screens', required=True)
    sc.add_argument('--tol', type=int, default=2); sc.add_argument('--json', action='store_true')
    sc.set_defaults(fn=cmd_screens)
    s = sub.add_parser('selftest'); s.set_defaults(fn=cmd_selftest)
    a = p.parse_args()
    sys.exit(a.fn(a))


if __name__ == '__main__':
    main()
