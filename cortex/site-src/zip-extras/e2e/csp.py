from ff import *
import json
SKIP=set()
for lab,port in [('CSP + ORIGINAL app.js (no escaping fix)',8003),('CSP + PATCHED app.js',8004)]:
    d=driver(); d.set_script_timeout(20)
    d.get(f'http://127.0.0.1:{port}/index.html'); time.sleep(5)
    booted=d.execute_script('return !!(window.__omni&&window.__omni.wm)')
    apps=d.execute_script("const A=window.__omni.APPS;return Array.isArray(A)?A.map(a=>a.id):Object.keys(A)")
    d.execute_script("window.__omni.wm.openApp('browser')"); time.sleep(4)
    r=d.execute_script("""
      const nd=document.querySelector('#net-dir');
      return {dirCards:nd?nd.querySelectorAll('button.link-card').length:-1,
              dangerousNodes:nd?[...nd.querySelectorAll('*')].filter(e=>[...e.attributes].some(a=>/^on/i.test(a.name))||/^(img|svg|script|iframe)$/i.test(e.tagName)).length:-1,
              pwned:window.__pwned||0};""")
    d.save_screenshot(OUT+'/csp_%s.png'%('orig' if port==8003 else 'patched'))
    opened=[]
    for a in apps:
        if a in SKIP or a=='browser': continue
        try:
            d.execute_script(f"window.__omni.wm.openApp('{a}')"); time.sleep(0.8); opened.append(a)
        except Exception as e: opened.append(a+'!ERR')
    viol=[v for v in d.execute_script('return window.__csp') if 'window.__errs' not in v]
    nwin=d.execute_script("return document.querySelectorAll('.window').length")
    print('=====',lab)
    print(json.dumps(dict(booted=booted,appsTried=opened,windowsOpen=nwin,directory=r,cspViolations=viol),ensure_ascii=False,indent=1))
    d.quit()
