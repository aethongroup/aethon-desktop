from ff import *
import re,json
SKIP=set()
def norm(s):
    s=re.sub(r'\d{1,2}:\d{2}(:\d{2})?','T',s); s=re.sub(r'\b(AM|PM)\b','',s)
    s=re.sub(r'(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday), \w+ \d+','DATE',s)
    s=re.sub(r'(left|top|width|height|z-index|transform):[^;"]*;?','',s)      # window geometry / stacking varies
    s=re.sub(r'\s+',' ',s)
    return s
def capture(port):
    d=driver(); d.set_script_timeout(20); d.get(f'http://127.0.0.1:{port}/index.html'); time.sleep(5)
    out={}
    out['home']=d.execute_script("return document.getElementById('screen').innerHTML")
    apps=d.execute_script("const A=window.__omni.APPS;return Array.isArray(A)?A.map(a=>a.id):Object.keys(A)")
    for a in apps:
        if a in SKIP: continue
        d.execute_script(f"window.__omni.wm.openApp('{a}')"); time.sleep(1.1)
        out[a]=d.execute_script("const w=[...document.querySelectorAll('.window')].pop();return w?(w.querySelector('.w-body')||w).innerHTML:null")
    # a few interactions: open an address page, the browser start page and a world page
    for addr in ['omni://home','omni://world/mallory/pwn']:
        d.execute_script(f"window.__omni.openAddress('{addr}')"); time.sleep(2)
        out['addr:'+addr]=d.execute_script("const w=[...document.querySelectorAll('.window')].pop();return w?(w.querySelector('.w-body')||w).innerHTML:null")
    errs=d.execute_script('return window.__errs'); d.quit()
    return {k:norm(v or '') for k,v in out.items()},errs
A,ea=capture(8002); B,eb=capture(8006)
print('screens compared:',len(A),'| js errors patched:',ea,'| patched+guard:',eb)
diff=[k for k in A if A[k]!=B.get(k)]
print('identical:',len(A)-len(diff),'/',len(A),'| different:',diff)
for k in diff[:4]:
    a,b=A[k],B[k]; i=next((i for i,(x,y) in enumerate(zip(a,b)) if x!=y),min(len(a),len(b)))
    print('--',k,'first difference at',i,'\n  patched      :',a[max(0,i-80):i+120],'\n  patched+guard:',b[max(0,i-80):i+120])
