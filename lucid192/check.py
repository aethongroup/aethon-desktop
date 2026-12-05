import json,sys,os
root=sys.argv[1]
bad=[]
for r,d,fs in os.walk(root):
    for f in fs:
        p=os.path.join(r,f)
        try: t=open(p,encoding='utf-8',errors='ignore').read()
        except Exception: continue
        if 'AETHON' in t: bad.append((os.path.relpath(p,root), t.count('AETHON')))
name=json.load(open(os.path.join(root,'manifest.webmanifest')))['name']
print('install name:', name)
print('files with uppercase AETHON:', bad)
ok = (not bad) and ('DATUM' in name) and ('AETHON' not in name)
print('PAYLOAD', 'PASS' if ok else 'FAIL')
sys.exit(0 if ok else 1)
