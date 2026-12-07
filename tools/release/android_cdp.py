import json,subprocess,sys,time,urllib.request,websocket
pkg='app.sentrix'; pid=''
for _ in range(40):
    out=subprocess.run(['adb','shell','ps','-A'],capture_output=True,text=True).stdout
    for ln in out.splitlines():
        p=ln.split()
        if len(p)>=9 and p[-1]==pkg: pid=p[1]; break
    if pid: break
    time.sleep(3)
if not pid: print('NO-PROCESS'); sys.exit(1)
page=None
for a in range(6):
    try:
        subprocess.run(['adb','forward','tcp:9222','localabstract:webview_devtools_remote_'+pid],check=True,capture_output=True)
        tabs=json.load(urllib.request.urlopen('http://127.0.0.1:9222/json',timeout=10))
        page=[t for t in tabs if t.get('type')=='page'][0]; break
    except Exception as e:
        print('retry',a,str(e)[:60]); time.sleep(4)
if page is None: print('NO-CDP'); sys.exit(1)
ws=websocket.create_connection(page['webSocketDebuggerUrl'],suppress_origin=True,timeout=60)
n=[0]
def ev(js):
    n[0]+=1
    ws.send(json.dumps({'id':n[0],'method':'Runtime.evaluate','params':{'expression':js,'awaitPromise':True,'returnByValue':True,'userGesture':True}}))
    while True:
        m=json.loads(ws.recv())
        if m.get('id')==n[0]: return m.get('result',{}).get('result',{}).get('value')
for expr in sys.argv[1:]:
    print('JS ' + str(ev(expr)))
