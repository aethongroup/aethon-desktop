import re, sys

def patch(path, pairs, must=True):
    s = open(path).read()
    for old, new in pairs:
        if old not in s:
            if must:
                print('MISS', path, old[:60]); continue
            continue
        s = s.replace(old, new, 1)
    open(path, 'w').write(s)

# 1) registry: nameKey on builtin worlds + worldName helper
s = open('/tmp/merge/src/registry.js').read()
s = s.replace("""    id: 'plaza', name: 'Genesis Plaza', kind: 'community',""",
              """    id: 'plaza', name: 'Genesis Plaza', nameKey: 'Genesis Plaza', kind: 'community',""", 1)
s = s.replace("""    id: 'campus', name: 'AETHON Campus', kind: 'education',""",
              """    id: 'campus', name: 'AETHON Campus', nameKey: 'AETHON Campus', kind: 'education',""", 1)
s = s.replace("""    id: 'souk', name: 'Digital Souk', kind: 'commerce',""",
              """    id: 'souk', name: 'Digital Souk', nameKey: 'Digital Souk', kind: 'commerce',""", 1)
s = s.replace("""export function allWorlds() {""",
              """// Display name: built-in demo worlds carry a translation key; worlds a
// person creates keep the name they typed.
export function worldName(w) {
  if (!w) return '';
  return w.nameKey ? t(w.nameKey) : w.name;
}

export function allWorlds() {""", 1)
open('/tmp/merge/src/registry.js', 'w').write(s)

# 2) world.js
patch('/tmp/merge/src/apps/world.js', [
  ("import { allWorlds, visitWorld, findWorld } from '../registry.js';",
   "import { allWorlds, visitWorld, findWorld, worldName } from '../registry.js';"),
  ("<span class=\"wc-kind\">${kindIcon(w.kind)}</span><b>${w.name}</b>",
   "<span class=\"wc-kind\">${kindIcon(w.kind)}</span><b>${worldName(w)}</b>"),
  ("badge.textContent = w.name;", "badge.textContent = worldName(w);"),
  ("t('Enter') + ' ' + near.world.name", "t('Enter') + ' ' + worldName(near.world)"),
])

# 3) home.js
patch('/tmp/merge/src/apps/home.js', [
  ("import { recentWorlds, searchAll } from '../registry.js';",
   "import { recentWorlds, searchAll, worldName } from '../registry.js';"),
  ("<span class=\"wc-kind\">${kindIcon(w.kind)}</span><b>${w.name}</b>",
   "<span class=\"wc-kind\">${kindIcon(w.kind)}</span><b>${worldName(w)}</b>"),
])

# 4) browser.js
patch('/tmp/merge/src/apps/browser.js', [
  ("import { resolveOmni, allWorlds, visitWorld, visitCount, slug } from '../registry.js';",
   "import { resolveOmni, allWorlds, visitWorld, visitCount, slug, worldName } from '../registry.js';"),
  ("${kindIcon(w.kind)} ${w.name}\n", "${kindIcon(w.kind)} ${worldName(w)}\n"),
  ("<div><h2>${w.name}</h2>", "<div><h2>${worldName(w)}</h2>"),
])

# 5) scenes.js
s = open('/tmp/merge/src/scenes.js').read()
if "worldName" not in s:
    s = s.replace("import * as THREE from 'three';",
                  "import * as THREE from 'three';\nimport { worldName } from './registry.js';", 1)
    s = s.replace("const label = makeLabel(w.name);", "const label = makeLabel(worldName(w));", 1)
open('/tmp/merge/src/scenes.js', 'w').write(s)

# 6) search.js
s = open('/tmp/merge/src/apps/search.js').read()
s = s.replace("import { t } from '../i18n.js';",
              "import { t } from '../i18n.js';", 1)
open('/tmp/merge/src/apps/search.js', 'w').write(s)
print('done')
