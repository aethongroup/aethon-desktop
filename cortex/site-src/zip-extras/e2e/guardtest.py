from ff import *
import json
def attack(label,port):
    d=driver(); d.get(f'http://127.0.0.1:{port}/index.html'); time.sleep(5)
    booted=d.execute_script('return !!(window.__omni&&window.__omni.wm)'); guard=d.execute_script('return !!window.__omniGuard')
    d.execute_script("window.__omni.wm.openApp('browser')"); time.sleep(3.5)
    dr=d.execute_script("""const nd=document.querySelector('#net-dir');
      return {cards:nd?nd.querySelectorAll('button.link-card').length:-1,
              dangerousNodes:nd?[...nd.querySelectorAll('*')].filter(e=>[...e.attributes].some(a=>/^on/i.test(a.name))||/^(img|svg|script|iframe)$/i.test(e.tagName)).length:-1,
              pwned:window.__pwned||0};""")
    d.execute_script("window.__omni.openAddress('omni://world/mallory/pwn')"); time.sleep(2.5)       # single-world page (remote data)
    w=d.execute_script("return {pwned:window.__pwned||0}")
    d.execute_script("""window.__omni.openAddress('https://example.com/a"><img src=x onerror="window.__pwned3=1">')"""); time.sleep(2.5)
    t=d.execute_script("return {pwned3:window.__pwned3||0,imgOnerror:document.querySelectorAll('img[onerror]').length,iframes:document.querySelectorAll('iframe.web-frame').length}")
    errs=d.execute_script('return window.__errs'); d.quit()
    return dict(booted=booted,guard=guard,directory=dr,worldPage=w,typedAddress=t,jsErrors=errs)
for lab,port in [('ORIGINAL app.js + guard ONLY (no other fix)',8005),('PATCHED app.js + guard',8006)]:
    print('=====',lab); print(json.dumps(attack(lab,port),ensure_ascii=False))
