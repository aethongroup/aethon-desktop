import re,json,os,sys
b=sys.argv[1] if len(sys.argv)>1 else 'DEV'
diag='true' if '--diag' in sys.argv else 'false'
os.chdir(os.path.dirname(os.path.abspath(__file__)))
core=open('core.js',encoding='utf8').read()
for f,o in [('index.src.html','index.html'),('worker.src.js','_worker.js'),('sw.src.js','sw.js')]:
    s=open(f,encoding='utf8').read().replace('//@@CORE@@',core).replace('__BUILD__',b).replace('__DIAG__',diag)
    open(o,'w',encoding='utf8').write(s)
PRODUCT='almahdy'
# The product version this content belongs to. A release names it; the default is the train the
# next cut is on, so the site never publishes an identity without a version beside it.
VERSION=os.environ.get('ALMAHDY_VERSION','1.0.24')
open('version.json','w').write(json.dumps({'product':PRODUCT,'version':VERSION,'b':b}))
s=open('index.html',encoding='utf8').read()
open('/tmp/c.js','w',encoding='utf8').write("\n".join(re.findall(r'<script(?:\s[^>]*)?>(.*?)</script>',s,re.S)))
print('built',b,'diag='+diag,'in',os.getcwd())
