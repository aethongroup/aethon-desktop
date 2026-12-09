from ff import *
import json
for lab,port in [('ORIGINAL',8001),('PATCHED',8002)]:
    d=driver()
    d.get(f'http://127.0.0.1:{port}/index.html'); time.sleep(5)
    d.execute_script("window.__omni.wm.openApp('browser')"); time.sleep(4)
    r=d.execute_script("""
      const nd=document.querySelector('#net-dir');
      const bad=nd?[...nd.querySelectorAll('*')].filter(e=>[...e.attributes].some(a=>/^on/i.test(a.name))||/^(img|svg|script|iframe)$/i.test(e.tagName)).length:-1;
      return {hasDir:!!nd,dangerousNodes:bad,pwned:window.__pwned||0,pwned2:window.__pwned2||0,
        cards:nd?[...nd.querySelectorAll('button.link-card')].map(b=>({text:b.innerText.replace(/\\s+/g,' ').trim(),nav:b.dataset.nav})):[],
        winText:(document.querySelector('.window')||{innerText:''}).innerText.replace(/\\s+/g,' ').slice(0,200)};""")
    d.save_screenshot(OUT+f'/dir_{lab}.png')
    print('=====',lab); print(json.dumps(r,ensure_ascii=False,indent=1))
    d.quit()
