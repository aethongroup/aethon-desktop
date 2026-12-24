#!/usr/bin/env python3
"""Pick a visible permission row's own Android accessibility button, or exit 1."""
import re
import sys
import xml.etree.ElementTree as ET


def labels(node):
    return {node.get(k, '').strip().casefold() for k in ('text', 'content-desc')} - {''}


def rect(node):
    m = re.fullmatch(r'\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]', node.get('bounds', ''))
    if m:
        x, y, r, b = map(int, m.groups())
        if x >= 0 and y >= 0 and r > x and b > y:
            return x, y, r, b
    return None


def find(root, wanted, actions):
    text_class = 'android.widget.TextView'
    for parent in root.iter('node'):
        container = rect(parent)
        if not container:
            continue
        children = list(parent)
        for i, label in enumerate(children):
            lr = rect(label)
            if not lr or label.get('class') != text_class or not labels(label) & wanted:
                continue
            # WebView flattens this part of Settings into sibling nodes: label and badge on
            # the same line, description below, optional hint, then the primary button.
            # Do not search a coordinate band, where descriptions and other rows can win.
            badge, description, *tail = children[i+1:i+6] + [ET.Element('missing')] * 5
            br, dr = rect(badge), rect(description)
            if (badge.get('class') != text_class or description.get('class') != text_class
                    or not br or not dr or max(lr[1], br[1]) >= min(lr[3], br[3])
                    or dr[1] < lr[1]):
                continue
            if tail[0].get('class') == text_class:
                tail = tail[1:]
            button = tail[0]
            bounds = rect(button)
            if (not bounds or button.get('class') != 'android.widget.Button'
                    or button.get('clickable') != 'true' or button.get('enabled') != 'true'
                    or button.get('visible-to-user') == 'false' or not labels(button) & actions):
                continue
            x, y, r, b = bounds
            left, top, right, bottom = container
            if left <= x < r <= right and top <= y < b <= bottom and y >= dr[3]:
                yield (x+r)//2, (y+b)//2, button.get('text') or button.get('content-desc')


def main():
    if len(sys.argv) != 4:
        return 2
    try:
        root = ET.parse(sys.argv[1]).getroot()
    except (ET.ParseError, OSError):
        # A dump that could not be read is not a row that is missing. Returning 1 here said "this row offers no
        # action" about a file nobody opened, which is the gate blaming the app for its own failure to look.
        return 3
    wanted, actions = ({s.strip().casefold() for s in a.split(',') if s.strip()} for a in sys.argv[2:])
    hits = list(find(root, wanted, actions))
    if len(hits) != 1:
        return 1
    print(*hits[0])
    return 0


if __name__ == '__main__':
    sys.exit(main())
