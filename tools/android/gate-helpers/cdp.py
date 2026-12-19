import json,subprocess,sys,urllib.request,websocket
pid=subprocess.run(['adb','shell','pidof','com.aethon.omniverse'],capture_output=True,text=True).stdout.split()[0]
subprocess.run(['adb','forward','tcp:9222','localabstract:webview_devtools_remote_'+pid],check=True)
tabs=json.load(urllib.request.urlopen('http://127.0.0.1:9222/json'))
page=[t for t in tabs if t.get('type')=='page'][0]
ws=websocket.create_connection(page['webSocketDebuggerUrl'],suppress_origin=True,timeout=30)
js=sys.argv[1]
ws.send(json.dumps({'id':1,'method':'Runtime.evaluate','params':{'expression':js,'awaitPromise':True,'returnByValue':True,'userGesture':True}}))
while True:
    m=json.loads(ws.recv())
    if m.get('id')==1:
        v=m.get('result',{}).get('result',{}).get('value')
        print(v if isinstance(v,str) else json.dumps(m)); break
