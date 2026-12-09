import sys,os,time,shutil,threading,socketserver,http.server,functools,tempfile
from ff import *
OLD,NEW=map(os.path.abspath,sys.argv[1:3])          # usage: python3 swtest.py <old_site_dir> <new_site_dir>
LIVE=os.path.join(tempfile.mkdtemp(),'live')
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
    def end_headers(self):
        p=self.path.split('?')[0]
        # worst case: a host that lets the browser keep app.js/app.css for a year without asking
        self.send_header('Cache-Control','public, max-age=31536000, immutable' if p in ('/app.js','/app.css') else 'no-cache')
        super().end_headers()
socketserver.ThreadingTCPServer.allow_reuse_address=True
srv=socketserver.ThreadingTCPServer(('127.0.0.1',8200),functools.partial(H,directory=LIVE)); threading.Thread(target=srv.serve_forever,daemon=True).start()
TICK=[time.time()]
def stamp():                      # every deploy gets a strictly newer mtime, like a real host (the test must not hide a 304 behind equal timestamps)
    TICK[0]+=100
    for root,_,fs in os.walk(LIVE):
        for f in fs: os.utime(os.path.join(root,f),(TICK[0],TICK[0]))
def reset(src):
    shutil.rmtree(LIVE,ignore_errors=True); shutil.copytree(OLD if src=='old' else NEW,LIVE); stamp()
def state(d):
    time.sleep(3.0)
    return d.execute_script("return {guard:!!window.__omniGuard, sw:!!navigator.serviceWorker.controller, booted:!!(window.__omni&&window.__omni.wm)}")
def scenario(label,swap):
    reset('old'); d=driver(); d.get('http://127.0.0.1:8200/index.html'); time.sleep(5)
    d.get('http://127.0.0.1:8200/index.html'); s0=state(d)           # 2nd load: SW controls the page
    swap()                                                           # <- the "deploy"
    steps=[]
    for i in (1,2,3):
        d.get('http://127.0.0.1:8200/index.html'); steps.append(state(d))
    d.quit()
    print('====',label); print(' before deploy      :',s0)
    for i,s in enumerate(steps,1): print(f' reload #{i} after deploy:',s)
def deploy_all():  reset('new')
def deploy_js_only():
    shutil.copy(os.path.join(NEW,'app.js'),f'{LIVE}/app.js')              # new app.js, but index.html still ?v=29 and sw.js unchanged
    TICK[0]+=100; os.utime(f'{LIVE}/app.js',(TICK[0],TICK[0]))
scenario('A) correct deploy: new app.js + index.html (?v=30) + sw.js (new cache stamp)',deploy_all)
scenario('B) careless deploy: only app.js replaced (same ?v=29, same sw.js) on a host that caches it for a year',deploy_js_only)
srv.shutdown()
