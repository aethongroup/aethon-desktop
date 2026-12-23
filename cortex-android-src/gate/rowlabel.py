#!/usr/bin/env python3
"""Say whether a permission row's LABEL is on the glass, with or without a control of its own.

The gate used to answer one question - "can I tap this row's button?" - and reported both a row that is
not there and a row that is there but offers nothing as NOT MEASURED. Those are different findings: the
first says the instrument could not look, the second says a person cannot grant that permission from the
app. This answers the second question on its own, from the same dump, with the same word matching that
rowtap.py uses, and exits 0 when the label is laid out with a real rectangle.

Usage: rowlabel.py <dump.xml> <words,comma,separated>
Exit: 0 the label is on the glass; 1 it is not; 3 the dump could not be read.
"""
import re
import sys
import xml.etree.ElementTree as ET


def labels(node):
    return {node.get(k, '').strip().casefold() for k in ('text', 'content-desc')} - {''}


def laid_out(node):
    m = re.fullmatch(r'\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]', node.get('bounds', ''))
    if not m:
        return False
    x, y, r, b = map(int, m.groups())
    return x >= 0 and y >= 0 and r > x and b > y


def main():
    if len(sys.argv) != 3:
        return 3
    try:
        root = ET.parse(sys.argv[1]).getroot()
    except (ET.ParseError, OSError):
        return 3
    wanted = {s.strip().casefold() for s in sys.argv[2].split(',') if s.strip()}
    for node in root.iter('node'):
        if node.get('class') == 'android.widget.TextView' and labels(node) & wanted and laid_out(node):
            print(node.get('text') or node.get('content-desc'))
            return 0
    return 1


if __name__ == '__main__':
    sys.exit(main())
