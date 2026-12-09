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

if os.path.isdir(OUT):
    shutil.rmtree(OUT)
os.makedirs(OUT)

# assets: the site's own tree, without the worker, the repo and the 42MB of trailers
shutil.copytree(SRC, OUT, dirs_exist_ok=True,
                ignore=shutil.ignore_patterns('.git', 'functions', 'trailers', 'node_modules'))

for name, (inner, order) in variants.items():
    s = hero(inner)
    s = reorder(s, order)
    s = with_css(s)
    s = add_js(s)
    io.open(os.path.join(OUT, name + '.html'), 'w', encoding='utf8').write(s)
    print(name, 'written', len(s))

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
<p class="s">Same site, same products, same download buttons. Only the first screen and the order of the sections change. Tap a number.</p>
<a class="v" href="/v1"><i>Variant 1</i><b>The five names on the first screen</b><span>The headline stops describing the company and lists the products instead: five rows, each with its own state, one tap from the cards.</span></a>
<a class="v" href="/v2"><i>Variant 2</i><b>One product leads, the rest follow</b><span>The first screen is IDENT alone, large, with its own action. The other four are a single line underneath, and the release status section moves up right behind it.</span></a>
<a class="v" href="/v3"><i>Variant 3</i><b>The index</b><span>No big headline. A brand line and a five-row index: name, what it is, where it stands. The company story moves to the About section.</span></a>
<a class="v" href="/v4"><i>Variant 4</i><b>The numbers</b><span>The first screen is a count instead of a promise: five products, ninety-eight languages, how many are available now, then the sentence and the buttons.</span></a>
<p class="s" style="margin-top:22px">Nothing here is live on datumhq.pages.dev. The real site is untouched.</p>
</div></body></html>"""
io.open(os.path.join(OUT, 'index.html'), 'w', encoding='utf8').write(CHOOSER)
print('chooser written')
