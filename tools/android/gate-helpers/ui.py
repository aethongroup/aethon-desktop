import subprocess,sys,time,re,xml.etree.ElementTree as ET
def sh(*a): return subprocess.run(['adb','shell']+list(a),capture_output=True,text=True)
def dump():
    sh('uiautomator','dump','/sdcard/u.xml')
    subprocess.run(['adb','pull','/sdcard/u.xml','u.xml'],capture_output=True)
    return ET.parse('u.xml').getroot()
def ctr(n):
    x1,y1,x2,y2=map(int,re.findall(r'\d+',n.get('bounds')));return (x1+x2)//2,(y1+y2)//2
def find(root,t):
    m=[]
    for n in root.iter('node'):
        for k in ('text','content-desc'):
            v=(n.get(k) or '').strip()
            if v==t or v.lower()==t.lower(): m.append(ctr(n)); break
    return m
cmd=sys.argv[1]; t=sys.argv[2]
for i in range(20):
    root=dump(); m=find(root,t)
    if m:
        if cmd=='has': print('found',t); sys.exit(0)
        x,y=m[0]
        sh('input','tap',str(x),str(y)); print('tapped',t); sys.exit(0)
    time.sleep(1.5)
print('MISSING',sys.argv[1:]); sys.exit(1)
