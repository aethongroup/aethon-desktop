#!/usr/bin/env python3
"""Read Android's actual permission action or the app's refreshed permission badge."""
import sys
import xml.etree.ElementTree as ET
from rowtap import labels, rect

CONTROLLERS = {'com.android.permissioncontroller', 'com.google.android.permissioncontroller'}
GRANT_BUTTONS = ('permission_allow_foreground_only_button', 'permission_allow_button')


def grant(root):
    if root.get('rotation') != '0':
        return
    # The Google controller uses AOSP resource IDs on the API 34 image.
    grant_ids = {f'{pkg}:id/{name}' for pkg in CONTROLLERS for name in GRANT_BUTTONS}
    for node in root.iter('node'):
        pkg = node.get('package')
        if (pkg not in CONTROLLERS or node.get('resource-id') not in grant_ids
                or node.get('clickable') != 'true' or node.get('enabled') != 'true'
                or node.get('visible-to-user') == 'false'):
            continue
        bounds = rect(node)
        if bounds:
            x, y, r, b = bounds
            yield (x+r)//2, (y+b)//2


def enabled_badge(root, wanted):
    for parent in root.iter('node'):
        nodes = list(parent)
        for label, badge in zip(nodes, nodes[1:]):
            if (label.get('package') != 'com.aethon.omniverse' or not labels(label) & wanted
                    or badge.get('package') != label.get('package') or not labels(badge) & {'on', 'تشغيل', 'مفعّل'}):
                continue
            lr, br = rect(label), rect(badge)
            if lr and br and max(lr[1], br[1]) < min(lr[3], br[3]):
                yield label.get('text'), badge.get('text')


try:
    root = ET.parse(sys.argv[2]).getroot()
except (OSError, ET.ParseError):
    sys.exit(2)
if sys.argv[1] == 'screen':
    nodes = list(root.iter('node'))
    if any(n.get('package') in CONTROLLERS and rect(n) for n in nodes):
        sys.exit(3)
    visible = any(n.get('package') == 'com.aethon.omniverse' and rect(n)
                  and labels(n) & {'permissions', 'الأذونات', 'الاذونات'} for n in nodes)
    sys.exit(0 if visible else 1)
if sys.argv[1] == 'grant':
    result = list(grant(root))
else:
    result = list(enabled_badge(root, {s.casefold() for s in sys.argv[3].split(',')}))
if len(result) != 1:
    sys.exit(1)
print(*result[0])
