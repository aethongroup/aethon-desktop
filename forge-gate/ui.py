import subprocess,sys,time,re,xml.etree.ElementTree as ET
def sh(*a): return subprocess.run(['adb','shell']+list(a),capture_output=True,text=True)
def dump():
    sh('rm','/sdcard/u.xml'); sh('uiautomator','dump','/sdcard/u.xml')
    subprocess.run(['adb','pull','/sdcard/u.xml','u.xml'],capture_output=True)
    return ET.parse('u.xml').getroot()
def ctr(n):
    x1,y1,x2,y2=map(int,re.findall(r'\d+',n.get('bounds')));return (x1+x2)//2,(y1+y2)//2
def find(root,mode,t):
    m=[]
    for n in root.iter('node'):
        if mode=='id':
            if (n.get('resource-id') or '').endswith(t): m.append(ctr(n))
        else:
            for k in ('text','content-desc'):
                v=(n.get(k) or '').strip()
                if v.lower()==t.lower() or (mode=='textin' and t.lower() in v.lower()): m.append(ctr(n)); break
    return m
cmd,mode,t=sys.argv[1],sys.argv[2],sys.argv[3]
tries=int(sys.argv[4]) if len(sys.argv)>4 else 10
for i in range(tries):
    try: root=dump()
    except Exception: time.sleep(1.5); continue
    m=find(root,mode,t)
    if m:
        if cmd=='has': print('found',t); sys.exit(0)
        x,y=m[0]; sh('input','tap',str(x),str(y)); print('tapped',t); sys.exit(0)
    time.sleep(1.5)
print('MISSING',sys.argv[1:]); sys.exit(1)
