import subprocess,sys,time,re,xml.etree.ElementTree as ET
def dump():
    subprocess.run(['adb','shell','uiautomator','dump','/sdcard/u.xml'],capture_output=True)
    subprocess.run(['adb','pull','/sdcard/u.xml','u.xml'],capture_output=True)
    try: return ET.parse('u.xml').getroot()
    except Exception: return ET.Element('x')
def find(root,t,exact=True):
    for n in root.iter('node'):
        s=(n.get('text') or n.get('content-desc') or '').strip()
        if (s==t) if exact else (t.lower() in s.lower()):
            m=re.findall(r'\d+',n.get('bounds') or '')
            if len(m)<4: continue
            x1,y1,x2,y2=map(int,m)
            return (x1+x2)//2,(y1+y2)//2
def wait(t,exact=True,tries=30,delay=2):
    for i in range(tries):
        r=find(dump(),t,exact)
        if r: return r
        time.sleep(delay)
    return None
if __name__=='__main__':
    cmd,t=sys.argv[1],sys.argv[2]
    exact = (len(sys.argv)<4 or sys.argv[3]!='contains')
    r=wait(t,exact)
    if r:
        if cmd=='tap':
            subprocess.run(['adb','shell','input','tap',str(r[0]),str(r[1])]); print('tapped',t)
        else: print('found',t)
        sys.exit(0)
    print('MISSING',t); sys.exit(1)
