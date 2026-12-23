#!/usr/bin/env python3
"""A dump's visible words, so two dumps can be compared.

usage: tree-texts.py <uiautomator-dump.xml>

Prints "N selected; word|word|word". Two dumps with the same line show the same rows with the same
selection, which is how the harness answers "did that touch change anything at all" without reading
pixels.
"""
import sys
import xml.etree.ElementTree as ET


def main():
    if len(sys.argv) < 2:
        print('usage: tree-texts.py <dump.xml>')
        return 2
    root = ET.parse(sys.argv[1]).getroot()
    nodes = list(root.iter('node'))
    words = sorted((n.get('text') or '') for n in nodes if (n.get('text') or ''))
    selected = sum(1 for n in nodes if n.get('selected') == 'true')
    focused = sum(1 for n in nodes if n.get('focused') == 'true')
    print('%d selected, %d focused; %s' % (selected, focused, '|'.join(words)))
    return 0


if __name__ == '__main__':
    sys.exit(main())
