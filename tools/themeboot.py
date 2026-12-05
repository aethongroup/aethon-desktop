import re, hashlib, sys

MARK = 'aethon-theme-boot'

LUCID = """(function(){try{var d=document.documentElement,t='dark',s=JSON.parse(localStorage.getItem('lucid.v1')||'{}');t=s.theme||'dark';if(t==='system')t=matchMedia('(prefers-color-scheme: light)').matches?'light':'dark';t=(t==='light')?'light':'dark';d.setAttribute('data-theme',t);var m=document.querySelector('meta[name=theme-color]');if(m)m.content=t==='light'?'#f3f2fa':'#06060d'}catch(e){}})();"""

PRISM = """(function(){try{var t=null;try{t=localStorage.getItem('prism-theme')}catch(e){}if(t!=='light'&&t!=='dark')t=matchMedia('(prefers-color-scheme: light)').matches?'light':'dark';document.documentElement.setAttribute('data-theme',t);var m=document.querySelector('meta[name=theme-color]');if(m)m.content=t==='light'?'#f3f4fa':'#07040a'}catch(e){}})();"""

FORGE = """(function(){try{var u=null;try{u=JSON.parse(localStorage.getItem('forge-ui')||'null')}catch(e){}var d=document.documentElement,t=(u&&u.th==='light')?'light':'dark';d.setAttribute('data-th',t);if(u&&u.style)d.setAttribute('data-style',u.style)}catch(e){}})();"""

CORTEX = """(function(){try{var OE={emerald:'#10b981',glass:'#5b8cff',neon:'#c04bff',frost:'#3b6bff',sunset:'#ff7a45',forest:'#2fd48a',ocean:'#2aa8ff',amoled:'#ffffff',sakura:'#ff6fa8',crimson:'#ff2d55',gold:'#ffcf4d',mint:'#2fe0b4',lavender:'#7a5ae0',graphite:'#8a93a8',cyber:'#fff200',desert:'#e0a85a',arctic:'#3a86c8'};var g=function(k,d){try{var v=localStorage.getItem('omni.'+k);return v==null?d:JSON.parse(v)}catch(e){return d}};var t=g('theme','emerald'),a=g('accent',''),w=g('wallpaper','aurora');document.body.dataset.theme=t;document.body.dataset.wallpaper=w;document.documentElement.style.setProperty('--accent',a||OE[t]||'#10b981')}catch(e){}})();"""

CFG = {
    'lucid':  ('head', LUCID),
    'prism':  ('head', PRISM),
    'forge':  ('head', FORGE),
    'cortex': ('body', CORTEX),
}


def already_boots(html, product):
    """True when the page already applies the saved theme before paint (web-side fix).
    Then the package must not add a second script: the web source owns it."""
    low = html.lower()
    body = low.find('<body')
    head = html[:body] if body > 0 else html[:6000]
    for sc in re.findall(r'<script[^>]*>(.*?)</script>', head, re.S):
        if not re.search(r'localStorage|matchMedia', sc):
            continue
        if re.search(r'data-theme|data-th|dataset\.theme|setProperty\(\s*["\']--accent', sc):
            return True
    return False


def patch(product, html):
    where, code = CFG[product]
    if MARK in html:
        return html, 'already'
    if already_boots(html, product):
        return html, 'web-side-fix-present'
    script = '<script id="%s">%s</script>' % (MARK, code)
    if where == 'head':
        m = re.search(r'<head[^>]*>', html, re.I)
        if not m:
            return html, 'no-head'
        out = html[:m.end()] + script + html[m.end():]
    else:
        m = re.search(r'<body[^>]*>', html, re.I)
        if not m:
            return html, 'no-body'
        out = html[:m.end()] + script + html[m.end():]
    if product == 'cortex':
        # CORTEX ships a CSP without 'unsafe-inline'; whitelist the injected block by hash
        h = hashlib.sha256(code.encode()).hexdigest()
        import base64
        digest = base64.b64encode(hashlib.sha256(code.encode()).digest()).decode()
        out = re.sub(r"script-src(\s)", lambda m2: "script-src 'sha256-%s' " % digest, out, count=1)
    return out, 'patched'


if __name__ == '__main__':
    p, f = sys.argv[1], sys.argv[2]
    html = open(f, encoding='utf-8', errors='replace').read()
    out, status = patch(p, html)
    open(f + '.patched', 'w', encoding='utf-8').write(out)
    print(p, status, len(html), '->', len(out))
