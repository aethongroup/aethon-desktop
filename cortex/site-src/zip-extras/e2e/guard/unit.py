import os
import sys,json,time,os,http.server,threading,socketserver,re
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,os.path.dirname(HERE))
from ff import *
os.chdir(HERE)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
socketserver.ThreadingTCPServer.allow_reuse_address=True
srv=socketserver.ThreadingTCPServer(('127.0.0.1',8100),Q); threading.Thread(target=srv.serve_forever,daemon=True).start()
B='http://127.0.0.1:8100/'
def wait_done(d,t=12):
    for _ in range(int(t*4)):
        try:
            r=d.execute_script('return window.__done||null')
            if r: return r
        except Exception: return None
        time.sleep(0.25)
    return None
def mk():
    d=driver(); d.set_page_load_timeout(12); d.set_script_timeout(8); return d
def read_fired(d):
    d.get(B+'blank.html'); f=d.execute_script("return JSON.parse(localStorage.getItem('fired')||'[]')"); d.execute_script("localStorage.removeItem('fired')"); return f
names=re.findall(r"^ \['([a-z0-9-]+)',",open('payloads.html',encoding='utf-8').read(),re.M)
def worker(lab,gq):
    log=open(os.path.join(HERE,f'{lab}.log'),'w')
    d=mk(); d.get(B+'payloads.html?mode=count'); n=wait_done(d)['n']; read_fired(d)
    fired={}; hung=[]
    for k in range(n):
        try:
            d.get(B+f'payloads.html?mode=payload&i={k}{gq}'); wait_done(d,4)
            f=read_fired(d)
        except Exception as e:
            hung.append(names[k]); f=[]
            try: d.quit()
            except Exception: pass
            d=mk()
            try: f=read_fired(d)
            except Exception: pass
        if f: fired[names[k]]=sorted(set(f))
        log.write(f'{k} {names[k]} -> {f}\n'); log.flush()
    d.get(B+'payloads.html?mode=benign'+gq); b=wait_done(d,10)
    try: d.quit()
    except Exception: pass
    return dict(n=n,fired=fired,benign=b,hung=hung)
lab,gq={'U':('UNGUARDED',''),'G':('GUARDED','&guard=1')}[sys.argv[1]]
res=worker(lab,gq); srv.shutdown()
json.dump(res,open(os.path.join(HERE,f'res_{sys.argv[1]}.json'),'w'))
print(lab,'done | JS executed by',len(res['fired']),'payloads:',sorted(res['fired']),'| hung/err:',res['hung'])
