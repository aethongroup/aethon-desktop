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
# The version this content belongs to comes from the tree's own version.json, which is what a release moves;
# ALMAHDY_VERSION overrides it for a one-off build. The literal is only for a tree that carries no document.
# It was a hardcoded '1.0.24' default until 2026-12-16, and because build.py writes version.json itself, that
# default silently overwrote the document: the source said 1.0.26, the build wrote 1.0.24 back, and the store
# answered 1.0.24 while the download route served 1.0.26 - a stale literal outvoting the tree.
def _tree_version():
    try:
        return json.load(open('version.json', encoding='utf8')).get('version') or ''
    except Exception:
        return ''
VERSION=os.environ.get('ALMAHDY_VERSION') or _tree_version() or '1.0.24'
open('version.json','w').write(json.dumps({'product':PRODUCT,'version':VERSION,'b':b}))
s=open('index.html',encoding='utf8').read()
open('/tmp/c.js','w',encoding='utf8').write("\n".join(re.findall(r'<script(?:\s[^>]*)?>(.*?)</script>',s,re.S)))
print('built',b,'diag='+diag,'in',os.getcwd())
