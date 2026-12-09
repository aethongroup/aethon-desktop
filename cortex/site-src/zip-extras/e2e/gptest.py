from ff import *
import json
d=driver(); d.get('http://127.0.0.1:8006/index.html'); time.sleep(5)
def open_addr(a,pre=None):
    if pre: d.execute_script(pre)
    d.execute_script("window.__omni.openAddress(arguments[0])",a); time.sleep(2)
    return d.execute_script("""const note=document.querySelector('.web-note');const btn=[...document.querySelectorAll('button.ghost')].find(b=>/OMNI Browser/.test(b.textContent));
      const win=document.querySelector('.window');
      return {note:note?note.innerText.replace(/\\s+/g,' ').trim():null,btn:!!btn,iframes:document.querySelectorAll('iframe.web-frame').length,
              link:(document.querySelector('.web-note a')||{}).href||null,imgOnerror:document.querySelectorAll('img[onerror]').length,pwned3:window.__pwned3||0,
              body:note?null:(win?win.innerText.replace(/\\s+/g,' ').slice(-90):'(no window)')}""")
R={}
R['1 browser/PWA mode (no OmniNative)']=open_addr('https://example.com/a')
R['2 in-app WITH openBrowser']=open_addr('https://example.com/a',"window.OmniNative={openBrowser:u=>{window.__ob=u;return true}};window.__ob=null")
d.save_screenshot('/tmp/e2e/gp_inapp.png')
clicked=d.execute_script("const b=[...document.querySelectorAll('button.ghost')].find(b=>/OMNI Browser/.test(b.textContent)); if(b){b.click();return true}return false")
R['2b click -> OmniNative.openBrowser got']=d.execute_script("return window.__ob")
R['3 in-app hostile URL']=open_addr('https://example.com/a"><img src=x onerror="window.__pwned3=1">',"window.__ob=null")
d.execute_script("const b=[...document.querySelectorAll('button.ghost')].find(b=>/OMNI Browser/.test(b.textContent)); b&&b.click()")
R['3b click -> openBrowser got (normalised)']=d.execute_script("return window.__ob")
R['4 in-app LEGACY (no openBrowser)']=open_addr('https://example.com/a',"window.OmniNative={}")
R['5 javascript: typed']=open_addr('javascript:alert(1)',"window.OmniNative={openBrowser:u=>{window.__ob='CALLED';return true}};window.__ob=null")
R['5b openBrowser called for javascript:?']=d.execute_script("return window.__ob")
R['jsErrors']=d.execute_script("return window.__errs")
d.quit()
for k,v in R.items(): print(k,'=>',json.dumps(v,ensure_ascii=False))
