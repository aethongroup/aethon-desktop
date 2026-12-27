import re,json,os,sys
os.chdir(os.path.dirname(os.path.abspath(__file__)))
# THE LABEL IS PART OF THE VERSION, SO THE BUILD DERIVES IT RATHER THAN DEFAULTING IT.
# Until 2026-12-21 the label defaulted to DEV, and a cut that moved the number and rebuilt the page without
# passing one produced a tree that said version 1.0.46 and "b": "DEV". Nothing in this repository noticed;
# the gate store did, one workflow later, with "the vendored version.json carries no build label ('DEV'), so
# this gate cannot know which build it is publishing". A bump that leaves DEV behind is a cut nobody finished,
# so a release number now cannot come out of this build carrying DEV: the label is derived from the version,
# and an explicit argument still wins for a one-off build.
def _tree_ver():
    try:
        return json.load(open('version.json', encoding='utf8')).get('version') or ''
    except Exception:
        return ''
_VER=_tree_ver()
_RELEASE=bool(re.fullmatch(r'\d+\.\d+\.\d+', _VER or ''))
_arg=sys.argv[1] if len(sys.argv)>1 and not sys.argv[1].startswith('--') else ''
if _arg:
    b=_arg
elif _RELEASE:
    b='almahdy-'+_VER
else:
    b='DEV'
if _RELEASE and b=='DEV':
    sys.stderr.write('FAIL: version.json says %s and this build was asked for the DEV label. A release number cannot be built under a label no deploy can name - pass the label, or let the build derive it as almahdy-%s.\n' % (_VER,_VER))
    sys.exit(1)
diag='true' if '--diag' in sys.argv else 'false'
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
# THE DECLARED STATE SURVIVES THE BUILD. This line used to write {product, version, b} and nothing else, so the
# next build would silently erase android.state - and a not-ready declaration that a build can delete is not a
# declaration, it is a note. Whatever the tree already declares is carried through unchanged.
_prev = {}
try:
    _prev = json.load(open('version.json', encoding='utf8')) or {}
except Exception:
    _prev = {}
_doc = {'product': PRODUCT, 'version': VERSION, 'b': b}
if isinstance(_prev.get('android'), dict):
    _doc['android'] = _prev['android']
open('version.json','w').write(json.dumps(_doc))
s=open('index.html',encoding='utf8').read()
open('/tmp/c.js','w',encoding='utf8').write("\n".join(re.findall(r'<script(?:\s[^>]*)?>(.*?)</script>',s,re.S)))
print('built',b,'diag='+diag,'in',os.getcwd())
