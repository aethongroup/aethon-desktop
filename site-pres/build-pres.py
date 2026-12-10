import io, os, re, shutil, sys

import sys
SRC = sys.argv[1] if len(sys.argv) > 1 else '/downloads/site-datum'
OUT = sys.argv[2] if len(sys.argv) > 2 else '/tmp/presdist'

src = io.open(os.path.join(SRC, 'index.html'), encoding='utf8').read()

# the four variants must stream trailers from the live site (they are 42MB and this project does not carry them)
assert src.count('BASE="trailers/"') == 1
src = src.replace('BASE="trailers/"', 'BASE="https://datumhq.pages.dev/trailers/"')

H0 = src.index(' <div class="wrap in">')
H1 = src.index(' <div class="scroll" aria-hidden="true">', H0)
HERO_INNER = src[H0:H1]
assert 'logo3' in HERO_INNER and 'data-i="h1a"' in HERO_INNER

EXTRA_CSS = """<style>
/* the four presentation variants: only the first screen and the section order differ */
.vhero a.vn{display:flex;justify-content:space-between;align-items:center;gap:14px;padding:13px 16px;border:1px solid rgba(255,255,255,.16);border-radius:14px;background:rgba(255,255,255,.05);color:inherit;text-decoration:none;font-weight:700;font-size:16px}
.vhero a.vn span{font-size:11px;opacity:.72;font-weight:700;letter-spacing:.08em;text-transform:uppercase}
.vhero .vrows{display:flex;flex-direction:column;gap:10px;margin:22px auto 0;max-width:520px}
.vhero .vfigs{display:flex;gap:26px;justify-content:center;margin:26px 0 4px;flex-wrap:wrap}
.vhero .vfig b{display:block;font-size:27px;line-height:1.1}
.vhero .vfig span{font-size:11px;opacity:.66;letter-spacing:.09em;text-transform:uppercase}
.vhero .vspot{max-width:520px;margin:6px auto 0;display:flex;flex-direction:column;align-items:center;gap:10px;text-align:center}
.vhero .vspot img{width:76px;height:76px;border-radius:18px}
.vhero .vspot h1{margin:2px 0 0}
.vhero .vspot p{margin:0;opacity:.8;max-width:430px}
.vhero .vindex{max-width:560px;margin:18px auto 0;display:flex;flex-direction:column;gap:8px}
.vhero .vindex a{display:grid;grid-template-columns:1fr auto;justify-items:start;text-align:start;gap:4px 14px;padding:12px 14px;border-bottom:1px solid rgba(255,255,255,.12);color:inherit;text-decoration:none}
.vhero .vindex a b{font-size:16px}
.vhero .vindex a em{font-style:normal;font-size:12.5px;opacity:.7;grid-column:1/2}
.vhero .vindex a i{font-style:normal;font-size:11px;opacity:.72;grid-row:1;grid-column:2;justify-self:end;letter-spacing:.08em;text-transform:uppercase}
</style>
</head>"""

def hero(inner):
    return src[:H0] + inner + src[H1:]

def with_css(s):
    assert s.count('</head>') == 1
    return s.replace('</head>', EXTRA_CSS, 1)

# --- section reordering -------------------------------------------------
sec_re = re.compile(r'\n<section[^>]*id="([a-z]+)"')
def sections(s):
    marks = [(m.start(), m.group(1)) for m in sec_re.finditer(s)]
    end = s.index('</main>')
    blocks = {}
    order = []
    for i, (pos, sid) in enumerate(marks):
        stop = marks[i + 1][0] if i + 1 < len(marks) else end
        blocks[sid] = s[pos:stop]
        order.append(sid)
    return blocks, order, marks[0][0], end

def reorder(s, wanted):
    blocks, order, first, end = sections(s)
    assert set(wanted) == set(order), (set(order) ^ set(wanted))
    body = ''.join(blocks[k] for k in wanted)
    return s[:first] + body + s[end:]

VARIANT_JS = """
<script>
(function(){
  var ST={live:'Live',beta:'Beta',soon:'Soon',livebeta:'Live beta'};
  function lab(p){try{var v=t(p.s);return (v&&v!==p.s)?v:(ST[p.s]||p.s)}catch(e){return ST[p.s]||p.s}}
  function tag(p){try{return t(p.id).tag}catch(e){return ''}}
  function line(p){try{return t(p.id).d}catch(e){return ''}}
  function row(p){return '<a class="vn" href="#products"><b>'+p.n+'</b><span>'+lab(p)+'</span></a>'}
  var rows=document.getElementById('vrows'); if(rows) rows.innerHTML=P.map(row).join('');
  var idx=document.getElementById('vindex'); if(idx) idx.innerHTML=P.map(function(p){return '<a href="#products"><b>'+p.n+'</b><i>'+lab(p)+'</i><em>'+line(p)+'</em></a>'}).join('');
  var spot=document.getElementById('vspot');
  if(spot){var p=P[0];spot.innerHTML='<img src="'+IMG[p.img]+'" alt="'+p.n+'"><h1>'+p.n+'</h1><p>'+tag(p)+'. '+line(p)+'</p><div class="cta" style="margin-top:6px"><a class="btn" href="#products">See '+p.n+'</a><a class="btn ghost" href="#roadmap">Where it stands</a></div>';}
  var rest=document.getElementById('vrest');
  if(rest){rest.innerHTML=P.slice(1).map(function(p){return '<a href="#products" style="color:inherit">'+p.n+'</a>'}).join(' &middot; ');}
  var figs=document.getElementById('vfigs');
  if(figs){var live=P.filter(function(p){return p.s!=='soon'}).length;
    figs.innerHTML='<div class="vfig"><b>'+P.length+'</b><span>products</span></div><div class="vfig"><b>98</b><span>languages</span></div><div class="vfig"><b>'+live+'</b><span>available now</span></div>';}
})();
</script>
</body>"""

def add_js(s):
    assert s.count('</body>') == 1
    return s.replace('</body>', VARIANT_JS, 1)

EB = '<span class="eb">DATUM TECHNOLOGY GROUP</span>'

V1 = (' <div class="wrap in vhero">\n'
      '  <img class="logo3" data-logo src="/icons/datum-mark.svg" alt="DATUM logo">\n'
      '  ' + EB + '\n'
      '  <h1 dir="ltr">Five products.<br><span class="grad">One standard.</span></h1>\n'
      '  <p class="lead" dir="ltr">IDENT, PRISM, LUCID AI, ORION OS and EON. Each is its own product with its own page and its own release, built to the same standard of quality and design.</p>\n'
      '  <div class="vrows" id="vrows"></div>\n'
      '  <div class="cta"><a class="btn" href="#products">Open the products</a><a class="btn ghost" href="#finder">Find your fit</a></div>\n'
      ' </div>\n')

V2 = (' <div class="wrap in vhero">\n'
      '  ' + EB + '\n'
      '  <div class="vspot" id="vspot"></div>\n'
      '  <p class="lead" dir="ltr" style="margin-top:26px;font-size:15px">Also in the group: <span id="vrest"></span></p>\n'
      ' </div>\n')

V3 = (' <div class="wrap in vhero">\n'
      '  <img class="logo3" data-logo src="/icons/datum-mark.svg" alt="DATUM logo" style="max-width:74px">\n'
      '  ' + EB + '\n'
      '  <h1 dir="ltr" style="font-size:clamp(24px,6vw,34px)">Pick a product</h1>\n'
      '  <div class="vindex" id="vindex"></div>\n'
      '  <div class="cta" style="margin-top:20px"><a class="btn ghost" href="#about">What DATUM is</a></div>\n'
      ' </div>\n')

V4 = (' <div class="wrap in vhero">\n'
      '  ' + EB + '\n'
      '  <h1 dir="ltr">Five products.<br><span class="grad">Ninety-eight languages.</span></h1>\n'
      '  <div class="vfigs" id="vfigs"></div>\n'
      '  <p class="lead" dir="ltr" style="margin-top:8px">Intelligent systems, automation, a video studio, digital entities and an independent operating system, under one roof.</p>\n'
      '  <div class="cta"><a class="btn" href="#products">Explore the products</a><a class="btn ghost" href="#finder">Find your fit</a></div>\n'
      ' </div>\n')

variants = {
    'v1': (V1, ['top', 'products', 'showcase', 'how', 'finder', 'principles', 'details', 'about', 'waitlist', 'roadmap', 'trailers', 'faq', 'contact']),
    'v2': (V2, ['top', 'roadmap', 'products', 'showcase', 'how', 'finder', 'principles', 'details', 'about', 'waitlist', 'trailers', 'faq', 'contact']),
    'v3': (V3, ['top', 'products', 'how', 'finder', 'showcase', 'principles', 'details', 'about', 'waitlist', 'roadmap', 'trailers', 'faq', 'contact']),
    'v4': (V4, ['top', 'products', 'details', 'showcase', 'how', 'finder', 'principles', 'about', 'waitlist', 'roadmap', 'trailers', 'faq', 'contact']),
}


# --- the whole site, per variant -----------------------------------------
# The four variants were a landing page each, with the real site's pages behind them unchanged: a
# homepage with the old pages behind it is not a presentation. Each variant now publishes every page
# the real site has, inside its own directory, with that variant's direction carried onto the page
# itself and every internal link staying inside the variant.
PRODUCTS = [(m.group(1), m.group(2), m.group(3)) for m in re.finditer(
    r'\{id:"([a-z]+)",n:"([^"]+)",.*?s:"([a-z]+)"', src)]
assert len(PRODUCTS) == 5, PRODUCTS
STATE = {'live': 'Live', 'beta': 'Beta', 'soon': 'Soon', 'livebeta': 'Live beta'}
AVAILABLE = sum(1 for _, _, st in PRODUCTS if st != 'soon')
LANGS = 98  # counted from the i18n directory, and the number the site itself prints

PAGES = ['privacy/index.html', 'terms/index.html', 'install/index.html',
         'install/prism/index.html', 'install/eon/index.html', 'install/sentrix/index.html',
         'install/lucid/index.html', 'install/designs/index.html', 'install/designs/menus/index.html',
         'ident/index.html', 'auth/index.html', '404.html',
         # the real site serves these two as extensionless files, so the variants do the same: a
         # /v1/privacy that redirects to /v1/privacy/ is a different URL from the one people are given
         'privacy', 'terms']
# Only page routes are rewritten. A prefix match on /install would also catch /install/app.css and
# /install/manifest.webmanifest, which are assets served from the site root and would 404 inside a
# variant - the first build did exactly that, 40-odd broken asset links.
ROUTES = ('/privacy', '/terms', '/install', '/install/prism', '/install/eon', '/install/sentrix',
          '/install/lucid', '/install/designs', '/install/designs/menus', '/ident', '/auth')

BAND_CSS = """<style>
.vband{font-family:Inter,system-ui,-apple-system,"Segoe UI",sans-serif;max-width:1100px;margin:0 auto 18px;
  padding:16px 18px;border:1px solid rgba(255,255,255,.14);border-radius:16px;background:rgba(255,255,255,.045);
  color:#eef1f8;line-height:1.5}
.vband .eb{display:block;font-size:10.5px;letter-spacing:.16em;text-transform:uppercase;opacity:.62;margin-bottom:10px}
.vband a{color:inherit;text-decoration:none}
.vband .v1row{display:flex;flex-wrap:wrap;gap:8px}
.vband .v1row a{display:flex;align-items:baseline;gap:8px;padding:8px 12px;border:1px solid rgba(255,255,255,.14);
  border-radius:999px;font-weight:700;font-size:14px}
.vband .v1row a span{font-size:10px;letter-spacing:.1em;text-transform:uppercase;opacity:.62;font-weight:700}
.vband .v2lead{font-size:clamp(20px,4.4vw,27px);font-weight:800;margin:0 0 8px;letter-spacing:-.01em}
.vband .v2rest{margin:0;font-size:13.5px;opacity:.75}
.vband .v3rows{display:flex;flex-direction:column;gap:0}
.vband .v3rows a{display:grid;grid-template-columns:1fr auto;gap:2px 12px;padding:8px 0;
  border-bottom:1px solid rgba(255,255,255,.1);font-weight:700;font-size:14.5px}
.vband .v3rows a i{font-style:normal;font-size:10.5px;letter-spacing:.1em;text-transform:uppercase;opacity:.6;justify-self:end}
.vband .v4figs{display:flex;gap:26px;flex-wrap:wrap}
.vband .v4fig b{display:block;font-size:24px;line-height:1.1}
.vband .v4fig span{font-size:10px;letter-spacing:.1em;text-transform:uppercase;opacity:.62}
</style>"""

# v2 prints the page's own title in the band, so the page must not print it again - the first build
# showed "Install DATUM apps" twice in a row on the install page and the same on every product page.
# The band's copy is the h1, so the page keeps one heading and the document still has exactly one.
V2_CSS = '<style>.vband~h1,.vband~* h1{display:none}</style>'

def band(v, subject):
    names = ''.join('<a href="/%s/install/">%s<span>%s</span></a>' % (v, n, STATE[st]) for _, n, st in PRODUCTS)
    rows = ''.join('<a href="/%s/install/">%s<i>%s</i></a>' % (v, n, STATE[st]) for _, n, st in PRODUCTS)
    rest = ' &middot; '.join(n for _, n, _ in PRODUCTS)
    if v == 'v1':
        inner = '<div class="v1row">%s</div>' % names
    elif v == 'v2':
        inner = '<h1 class="v2lead">%s</h1><p class="v2rest">Also in the group: %s</p>' % (subject, rest)
    elif v == 'v3':
        inner = '<div class="v3rows">%s</div>' % rows
    else:
        inner = ('<div class="v4figs"><div class="v4fig"><b>%d</b><span>products</span></div>'
                 '<div class="v4fig"><b>%d</b><span>languages</span></div>'
                 '<div class="v4fig"><b>%d</b><span>available now</span></div></div>'
                 % (len(PRODUCTS), LANGS, AVAILABLE))
    return '<div class="vband"><span class="eb">DATUM TECHNOLOGY GROUP</span>%s</div>' % inner

def subject_of(page_html):
    # A static h1 is the page's own words for itself; the <title> is the tab's. They differ - privacy's
    # h1 is "DATUM privacy policy", its title is "DATUM . Privacy" - so the h1 wins when there is one.
    h = re.search(r'<h1[^>]*>(.*?)</h1>', page_html, re.S)
    if h:
        t = re.sub(r'<[^>]+>', ' ', h.group(1))
        t = re.sub(r'\s+', ' ', t).strip()
        if t:
            return t
    m = re.search(r'<title>(.*?)</title>', page_html, re.S)
    t = (m.group(1) if m else 'DATUM').split('&middot;')[0].split('·')[0].strip()
    return t or 'DATUM'

# The product pages read their version row from /api/install/rows, a Pages Function. This project is a
# static tree with no functions, so on a preview every platform read "Version unavailable - the page could
# not read its own verification route", which is the dead-button failure in different clothes. The real
# host's function answers that route with access-control-allow-origin: * and it is a read, so the variant
# asks the real host for the number instead of inventing one. Downloads are untouched: they already go to
# https://datum-dl.pages.dev absolutely.
FUNC = '"/api/install/rows?product="'
FUNC_ABS = '"https://datumhq.pages.dev/api/install/rows?product="'

def rewrite(s, v):
    s = s.replace(FUNC, FUNC_ABS)
    def sub(m):
        url = m.group(1)
        bare = url.split('#')[0].rstrip('/')
        if bare == '':
            # "/" and "/#p/download/sentrix": the brand and the IDENT page's own deep link, both of which
            # sent a visitor back to the plain site from inside a variant.
            return 'href="/%s%s"' % (v, url)
        if bare in ROUTES:
            return 'href="/%s%s"' % (v, url)
        return m.group(0)
    return re.sub(r'href="(/[^"]*)"', sub, s)

# The install pages are rendered by /install/app.js, and every link it builds is a literal root path:
# the nav menu's "/#roadmap" and friends, "back" to /install/, the brand to /. A static rewrite cannot see
# any of them, so a variant's product page navigated straight back out into the plain site - the rendered
# v1 EON page carried eleven page links to the root and five to its own variant. Each variant gets its own
# copy of the script with the variant's prefix baked into those literals; the asset paths (icons, css,
# manifest, the i18n json) stay at the root, where they are one file for all four.
def variant_js(js, v):
    js = 'var PB="%s";\n' % v + js
    js = js.replace('"/#', 'PB+"/#')
    js = js.replace('"/install/"', 'PB+"/install/"')
    js = js.replace('href = B ? (B.href || "/") : "/"', 'href = B ? (B.href || PB+"/") : PB+"/"')
    js = js.replace('href = "/";', 'href = PB+"/";')
    js = js.replace('"/api/install/rows?product="', '"https://datumhq.pages.dev/api/install/rows?product="')
    return js

def wrap(page, v):
    assert '</head>' in page
    page = page.replace('</head>', BAND_CSS + (V2_CSS if v == 'v2' else '') + '</head>', 1)
    m = re.search(r'<body[^>]*>', page)
    assert m, 'no body tag'
    subject = subject_of(page)
    head = page[:m.end()] + band(v, subject)
    tail = page[m.end():]
    return rewrite(head + tail, v)

if os.path.isdir(OUT):
    shutil.rmtree(OUT)
os.makedirs(OUT)

shutil.copytree(SRC, OUT, dirs_exist_ok=True,
                ignore=shutil.ignore_patterns('.git', 'functions', 'trailers', 'node_modules'))

# /privacy and /terms have no extension, so Cloudflare has no type to infer and serves them as
# application/octet-stream: a phone downloads the policy instead of reading it. The real site declares
# /privacy in _headers for exactly this reason and the variant tree did not, which the first screenshot
# run found by hanging - Chrome was saving the file, not rendering it.
with io.open(os.path.join(OUT, '_headers'), 'a', encoding='utf8') as hf:
    for name in variants:
        for page in ('privacy', 'terms'):
            hf.write('/%s/%s\n  Content-Type: text/html; charset=utf-8\n' % (name, page))

for name, (inner, order) in variants.items():
    s = hero(inner)
    s = reorder(s, order)
    s = with_css(s)
    s = add_js(s)
    s = rewrite(s, name)
    os.makedirs(os.path.join(OUT, name), exist_ok=True)
    jsrc = io.open(os.path.join(SRC, 'install', 'app.js'), encoding='utf8').read()
    os.makedirs(os.path.join(OUT, name, 'install'), exist_ok=True)
    io.open(os.path.join(OUT, name, 'install', 'app.js'), 'w', encoding='utf8').write(variant_js(jsrc, '/' + name))
    io.open(os.path.join(OUT, name, 'index.html'), 'w', encoding='utf8').write(s)
    written = 1
    for rel in PAGES:
        srch = os.path.join(SRC, rel)
        if not os.path.isfile(srch):
            print('MISSING', rel)
            continue
        page = io.open(srch, encoding='utf8').read()
        dest = os.path.join(OUT, name, rel)
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        io.open(dest, 'w', encoding='utf8').write(wrap(page, name).replace('src="/install/app.js"', 'src="/%s/install/app.js"' % name))
        written += 1
    print(name, 'written', written, 'pages')

CHOOSER = """<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>DATUM site: four presentation variants</title>
<link rel="stylesheet" href="/fonts/fonts.css">
<style>
:root{color-scheme:dark}
body{margin:0;background:#06070d;color:#eef1f8;font-family:Inter,system-ui,-apple-system,"Segoe UI",sans-serif;padding:26px 18px 60px;line-height:1.55}
.w{max-width:640px;margin:0 auto}
h1{font-size:24px;margin:0 0 6px}
p.s{opacity:.72;margin:0 0 26px;font-size:14.5px}
a.v{display:block;text-decoration:none;color:inherit;border:1px solid rgba(255,255,255,.14);border-radius:16px;padding:16px 18px;margin-bottom:12px;background:rgba(255,255,255,.04)}
a.v b{display:block;font-size:17px;margin-bottom:3px}
a.v span{display:block;font-size:13.5px;opacity:.75}
a.v i{display:inline-block;font-style:normal;font-size:11px;letter-spacing:.1em;text-transform:uppercase;opacity:.55;margin-bottom:6px}
</style></head><body><div class="w">
<h1>DATUM site: four presentation variants</h1>
<p class="s">Each number is the whole site, not the front page: the landing, every product and install page, the privacy and terms pages, all in that variant's direction. Tap a number and everything you open stays in that variant.</p>
<a class="v" href="/v1/"><i>Variant 1</i><b>The five names, on every page</b><span>The headline lists the products instead of describing the company. On an inner page the same five names sit at the top of the page, each with its state, so the standard is stated before the page says anything else.</span></a>
<a class="v" href="/v2/"><i>Variant 2</i><b>One product leads, the rest follow</b><span>IDENT alone on the first screen, the other four a line underneath. On an inner page the page's own subject is the lead, at headline size, with the rest of the group as one line beneath it.</span></a>
<a class="v" href="/v3/"><i>Variant 3</i><b>The index</b><span>No big headline: a brand line and a five-row index of name, what it is and where it stands. On an inner page the same index sits at the top and the page's content reads as rows under it.</span></a>
<a class="v" href="/v4/"><i>Variant 4</i><b>The numbers</b><span>A count instead of a promise: five products, ninety-eight languages, how many are available now. On an inner page the same figures lead, so the page opens on what exists rather than on what it says.</span></a>
<p class="s" style="margin-top:22px">Nothing here is live on datumhq.pages.dev. The real site is untouched.</p>
</div></body></html>"""
io.open(os.path.join(OUT, 'index.html'), 'w', encoding='utf8').write(CHOOSER)
print('chooser written')
