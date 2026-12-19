#!/usr/bin/env python3
"""Say whether a tap point sits on a control that is fully on the glass.

Measured 2026-12-19: run 50461341561 tapped Camera's Retry at 159 1912 on a 1080x1920 display. The control's
own bounds were [78,1905][241,1920] - fifteen pixels tall, its bottom flush with the screen edge, clipped by the
edge of the panel - and the tap opened nothing. The gate then reported "no uniquely identifiable system grant
control in ev/ui-sheet-CAMERA.xml", which names the sheet when the truth was that the row was half off the
screen. Five minutes earlier, on the same APK, the same row sat at 159 1656 and the sheet opened.

  action-onscreen.py <dump.xml> <x> <y>     0 fully on the glass, 1 clipped or too small, 3 unreadable
"""
import sys
import xml.etree.ElementTree as ET

MIN_HEIGHT = 24   # a control thinner than this is a sliver at an edge, not a button
EDGE = 2          # how close to the display edge counts as clipped


def bounds(node):
    raw = node.get('bounds') or ''
    try:
        left, rest = raw.split('][')
        x1, y1 = [int(v) for v in left.strip('[').split(',')]
        x2, y2 = [int(v) for v in rest.strip(']').split(',')]
        return x1, y1, x2, y2
    except Exception:
        return None


def main(argv):
    if len(argv) != 4:
        print("usage: action-onscreen.py <dump.xml> <x> <y>", file=sys.stderr)
        return 2
    try:
        root = ET.parse(argv[1]).getroot()
    except (OSError, ET.ParseError):
        return 3
    try:
        x, y = int(argv[2]), int(argv[3])
    except ValueError:
        return 3
    nodes = list(root.iter('node'))
    display = bounds(nodes[0]) if nodes else None
    if not display:
        return 3
    dx1, dy1, dx2, dy2 = display
    # The innermost clickable node holding the point is the control that was tapped.
    hit = None
    for node in nodes:
        b = bounds(node)
        if not b:
            continue
        x1, y1, x2, y2 = b
        if x1 <= x <= x2 and y1 <= y <= y2 and node.get('clickable') == 'true':
            if hit is None or (x2 - x1) * (y2 - y1) <= (hit[1][2] - hit[1][0]) * (hit[1][3] - hit[1][1]):
                hit = (node, b)
    if hit is None:
        print("no clickable node holds %d,%d" % (x, y))
        return 1
    node, (x1, y1, x2, y2) = hit
    height = y2 - y1
    clipped = (y1 <= dy1 + EDGE and y2 >= dy2 - EDGE) or y2 >= dy2 - EDGE or y1 <= dy1 + EDGE
    if height < MIN_HEIGHT or clipped:
        print("the control at %d,%d spans [%d,%d][%d,%d] - %d px tall on a %dx%d display, %s"
              % (x, y, x1, y1, x2, y2, height, dx2 - dx1, dy2 - dy1,
                 "its bottom is flush with the screen edge" if y2 >= dy2 - EDGE else
                 "its top is flush with the screen edge" if y1 <= dy1 + EDGE else "it is too thin to press"))
        return 1
    print("the control at %d,%d spans [%d,%d][%d,%d] and is fully on the glass" % (x, y, x1, y1, x2, y2))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
