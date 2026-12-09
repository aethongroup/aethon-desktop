import re

new_render = open('/tmp/merge/src/system-control-new.js').read()
# strip the standalone header/imports and take the render function only
start = new_render.index('export function renderSystemControl')
render = new_render[start:]

p = '/tmp/merge/src/system-control.js'
s = open(p).read()
i = s.index('export function renderSystemControl')
s = s[:i] + render
# add the i18n import after the first import line
if "from './i18n.js'" not in s:
    s = s.replace("import { getCoreDiagnostics } from './core.js';",
                  "import { t } from './i18n.js';\nimport { getCoreDiagnostics } from './core.js';", 1)
open(p, 'w').write(s)
print('patched', len(render))
