from ff import *
RES={}
def run(label,port):
    d=driver()
    d.get(f'http://127.0.0.1:{port}/index.html'); time.sleep(5)
    errs0=d.execute_script('return window.__errs')
    # --- remote directory (stored XSS path)
    d.execute_script("window.__omni.openAddress('omni://world/')"); time.sleep(3.5)
    r=d.execute_script("""
      const nd=document.querySelector('#net-dir');
      const bad=nd?[...nd.querySelectorAll('*')].filter(e=>[...e.attributes].some(a=>/^on/i.test(a.name))||/^(img|svg|script|iframe)$/i.test(e.tagName)).length:-1;
      return {hasDir:!!nd,bad:bad,pwned:window.__pwned||0,pwned2:window.__pwned2||0,
              cards:nd?[...nd.querySelectorAll('button')].map(b=>b.innerText.replace(/\\s+/g,' ').trim()):[]};""")
    d.save_screenshot(OUT+f'/dir_{label}.png')
    # --- typed address (gp)
    d.execute_script("""window.__omni.openAddress('https://example.com/a"><img src=x onerror="window.__pwned3=1">')"""); time.sleep(2.5)
    g=d.execute_script("""return {pwned3:window.__pwned3||0,iframes:document.querySelectorAll('iframe.web-frame').length,
        imgOnerror:document.querySelectorAll('img[onerror]').length}""")
    # --- same typed address, but pretend we are inside the Android app
    d.execute_script("window.OmniNative=window.OmniNative||{}")
    d.execute_script("""window.__omni.openAddress('https://example.com/ok')"""); time.sleep(2)
    a=d.execute_script("""const l=document.querySelector('a[target=_blank]');return {iframes:document.querySelectorAll('iframe.web-frame').length,link:l?l.href:null}""")
    d.save_screenshot(OUT+f'/gp_{label}.png')
    e=d.execute_script('return window.__errs')
    d.quit()
    RES[label]=dict(bootErrors=errs0,dir=r,typed=g,inApp=a,errorsAfter=e)
for lab,port in [('ORIGINAL',8001),('PATCHED',8002)]:
    run(lab,port)
import json
for k,v in RES.items():
    print('=====',k); print(json.dumps(v,ensure_ascii=False,indent=1))
