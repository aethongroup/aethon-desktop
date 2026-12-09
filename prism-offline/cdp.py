import json,subprocess,sys,time,urllib.request,websocket,os
PKG=os.environ.get('PKG','dev.aethongroup.forge')
pid=''
for _ in range(30):
    out=subprocess.run(['adb','shell','ps','-A'],capture_output=True,text=True).stdout.replace('\r','')
    for ln in out.splitlines():
        pts=ln.split()
        if len(pts)>=9 and pts[-1]==PKG: pid=pts[1]; break
    if pid: break
    time.sleep(2)
if not pid: print('NO-PROCESS'); sys.exit(1)
page=None
for a in range(6):
    try:
        subprocess.run(['adb','forward','tcp:9222','localabstract:webview_devtools_remote_'+pid],check=True,capture_output=True)
        tabs=json.load(urllib.request.urlopen('http://127.0.0.1:9222/json',timeout=10))
        page=[t for t in tabs if t.get('type')=='page'][0]; break
    except Exception as e: time.sleep(3)
if page is None: print('NO-CDP-PAGE'); sys.exit(1)
ws=None
for a in range(6):
    try: ws=websocket.create_connection(page['webSocketDebuggerUrl'],suppress_origin=True,timeout=40); break
    except Exception as e: time.sleep(3)
if ws is None: print('NO-WS'); sys.exit(1)
ws.send(json.dumps({'id':1,'method':'Runtime.evaluate','params':{'expression':sys.argv[1],'awaitPromise':True,'returnByValue':True,'userGesture':True}}))
while True:
    m=json.loads(ws.recv())
    if m.get('id')==1:
        v=m.get('result',{}).get('result',{}).get('value')
        print(v if isinstance(v,str) else json.dumps(m)); break
