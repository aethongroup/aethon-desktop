"""Builds the four test sites next to this file.

usage: python3 prepare.py <original_assets_dir> <final_app.js (with guard)> <index_with_csp.html> <omni-html-guard.js>
Test-only changes: the API host is pointed at the local mock (127.0.0.1:8787) and
small recorders (window.__errs / window.__csp) are injected into index.html.
"""
import shutil, sys, os
orig, final_js, csp_index, guard_js = map(os.path.abspath, sys.argv[1:5])
HOST, MOCK = 'https://omniverse-api.aethongroup.workers.dev', 'http://127.0.0.1:8787'
ERRS = '<script>window.__errs=[];window.addEventListener("error",e=>window.__errs.push(String(e.message)));</script>'
CSPREC = '<script>window.__csp=[];document.addEventListener("securitypolicyviolation",e=>window.__csp.push(e.violatedDirective+" :: "+(e.blockedURI||"")));</script>'
here = os.path.dirname(os.path.abspath(__file__))
guard = open(guard_js, encoding='utf-8').read()
final = open(final_js, encoding='utf-8').read()
assert final.startswith(guard), 'final app.js must start with the guard'
patched_js = os.path.join(here, '_patched_noguard.js')            # the patched app without the guard
open(patched_js, 'w', encoding='utf-8').write(final[len(guard) + 1:])
def build(name, app_js, index_html, csp, prefix=''):
    d = os.path.join(here, name)
    shutil.rmtree(d, ignore_errors=True); shutil.copytree(orig, d)
    js = open(app_js, encoding='utf-8').read(); assert HOST in js
    open(os.path.join(d, 'app.js'), 'w', encoding='utf-8').write(prefix + ('\n' if prefix else '') + js.replace(HOST, MOCK))
    h = open(index_html, encoding='utf-8').read()
    h = h.replace('<head>', '<head>' + (CSPREC if csp else ERRS), 1) if not csp else h.replace('<head>', '<head>' + CSPREC, 1)
    open(os.path.join(d, 'index.html'), 'w', encoding='utf-8').write(h)
    print('built', name)
orig_js = os.path.join(orig, 'app.js'); orig_idx = os.path.join(orig, 'index.html')
build('site_orig', orig_js, orig_idx, False)
build('site_patched', patched_js, orig_idx, False)
build('site_csp_orig', orig_js, csp_index, True)
build('site_csp_patched', patched_js, csp_index, True)
build('site_guard_orig', orig_js, orig_idx, False, guard)        # ORIGINAL app + guard only
build('site_guard_patched', patched_js, orig_idx, False, guard)  # patched app + guard
