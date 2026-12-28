#!/usr/bin/env python3
"""One line for a desktop release body: how this package serves its own page.

The question this answers, once per cut, is the one that cost a 1 GB re-measure on 2026-12-28: which products
still load their page from file://, and which have moved. It is answered from the PACKAGE, not from the
inputs, because an input says what was asked for and the asar says what shipped.

Three shapes, and an empty key is the middle one rather than a refusal:

  present with a scheme   the page is served from a privileged custom scheme
  present and empty       shell-built, not converted - the shell keeps loadFile
  absent                  not assembled by the shared shell at all: the product loads its own page from its
                          own main.js, and no serve-scheme input will ever reach it

The third shape is the one that used to send people looking for a flag that does not exist. Measured
2026-12-28: HUB's asar carries no app-config.json and its main.js does `win.loadFile(path.join(__dirname,
'ui', 'index.html'))`; EON's carries no resources/page and its main.js loads renderer/index.html from inside
its own package. Both are that shape, and neither is fixed by passing an input.

USAGE
  python3 tools/release/serve-scheme-line.py --asar path/to/resources/app.asar
  python3 tools/release/serve-scheme-line.py --deb some.deb        # extracts, reads, cleans up
  python3 tools/release/serve-scheme-line.py --self-test

EXIT: 0 the line was produced, 3 COULD-NOT-RUN (the package could not be read - an inability to look is not
an answer, and a body line invented from a failed read would be worse than no line).
"""
import json
import os
import struct
import subprocess
import sys
import tempfile


def read_asar(path):
    """Returns {name: bytes} for the top-level files, plus the full name list."""
    with open(path, 'rb') as f:
        head = f.read(16)
        if len(head) < 16:
            raise ValueError('the file is too short to be an asar')
        header_size = struct.unpack('<I', head[12:16])[0]
        header = json.loads(f.read(header_size).decode('utf-8', 'replace'))
        # THE DATA DOES NOT START WHERE THE JSON ENDS. The header JSON is padded to a 4-byte boundary and the
        # data section begins at 8 + the size pickle (the word at byte 4), so 16 + header_size is short by
        # that padding - 2 bytes on the shipped 1.5.329 deb, whose header JSON is 29898 long. Every file then
        # read two bytes early, app-config.json came back as ";\n{...", and this script told a release body the
        # file was not readable as JSON when it was valid all along. Measured 2026-12-28 on
        # Al-Hayat.Room-1.5.329-amd64.deb, and its self-test missed it because the fixtures' header JSON is
        # already 4-aligned, so the wrong base and the right one are the same number there.
        base = 8 + struct.unpack('<I', head[4:8])[0]
        if base > os.path.getsize(path):
            base = 16 + header_size + (-(16 + header_size) % 4)
        files = {}

        def walk(node, prefix=''):
            for name, meta in node.get('files', {}).items():
                rel = f'{prefix}/{name}' if prefix else name
                if 'files' in meta:
                    walk(meta, rel)
                else:
                    f.seek(base + int(meta.get('offset', 0)))
                    files[rel] = f.read(int(meta.get('size', 0)))

        walk(header)
    return files


def main_js_loader(files):
    """How the product's own main.js loads its page, when it is that shape."""
    for name in ('main.js', 'index.js'):
        src = files.get(name)
        if not src:
            continue
        text = src.decode('utf-8', 'replace')
        for marker in ("loadFile(path.join(__dirname, 'ui', 'index.html'))",
                       "loadFile(path.join(__dirname, 'renderer', 'index.html'))",
                       'loadFile(', 'loadURL('):
            if marker in text:
                return marker
    return ''


def line_for(asar_path):
    files = read_asar(asar_path)
    cfg = files.get('app-config.json')
    if cfg is None:
        loader = main_js_loader(files)
        named = f'its own main.js loads the page with `{loader}`' if loader else 'its own main.js loads the page'
        return ('serveScheme: no app-config.json in this package - it is not assembled by the shared shell. '
                f'{named}, and no serve-scheme input will ever reach it.')
    try:
        doc = json.loads(cfg.decode('utf-8', 'replace'))
    except Exception:
        return ('serveScheme: app-config.json is present but not readable as JSON, so what the shell will do '
                'with it is unmeasured.')
    scheme = str(doc.get('serveScheme', '') or '').strip()
    if scheme:
        return f'serveScheme: present with {scheme} - the page is served from a privileged custom scheme.'
    return 'serveScheme: present and empty - shell-built, not converted; the shell keeps loadFile.'


def make_asar(directory, files, misalign=False):
    """A minimal asar, so the self-test exercises the real reader rather than a mock of it."""
    header = {'files': {}}
    blobs = b''
    for name, data in files.items():
        header['files'][name] = {'size': len(data), 'offset': str(len(blobs))}
        blobs += data
    hj = json.dumps(header).encode()
    # A REAL ARCHIVE'S HEADER IS USUALLY NOT 4-ALIGNED. json.dumps of a handful of entries comes out a
    # multiple of 4 often enough that every fixture was aligned, which hid the offset bug above: with no
    # padding the wrong base and the right one coincide. `misalign` adds filler entries until the header
    # length leaves a remainder, so a fixture can exercise the padded layout the shipped packages have.
    if misalign:
        k = 1
        while len(hj) % 4 == 0:
            header['files']['f' * k] = {'size': 0, 'offset': str(len(blobs))}
            hj = json.dumps(header).encode()
            k += 1
    # THE LAYOUT ELECTRON ACTUALLY WRITES, taken byte for byte off the 1.5.329 deb: the word at 4 is the header
    # pickle's payload size (8 + the PADDED JSON length), the word at 8 is the string pickle's payload size
    # (4 + the padded length), the word at 12 is the JSON length UNPADDED, and the data begins at 8 + the word
    # at 4. This fixture used to write the padded length at 12 as well, which made 16 + that word the right
    # base by accident - so the fixture agreed with the reader's bug and neither could see it.
    raw = len(hj)
    pad = (4 - raw % 4) % 4
    hj += b' ' * pad
    out = (struct.pack('<I', 4) + struct.pack('<I', 8 + len(hj)) + struct.pack('<I', 4 + len(hj))
           + struct.pack('<I', raw) + hj + blobs)
    path = os.path.join(directory, 'app.asar')
    with open(path, 'wb') as f:
        f.write(out)
    return path


FIXTURES = {
    'present-with-a-scheme': (
        {'app-config.json': json.dumps({'product': 'room', 'serveScheme': 'app'}).encode(),
         'main.js': b'// shell'},
        'present with app - the page is served from a privileged custom scheme'),
    'present-and-empty': (
        {'app-config.json': json.dumps({'product': 'lucid', 'serveScheme': ''}).encode(),
         'main.js': b'// shell'},
        'present and empty - shell-built, not converted; the shell keeps loadFile'),
    'present-with-a-scheme-and-a-padded-header': (
        {'app-config.json': json.dumps({'product': 'room', 'serveScheme': 'app'}).encode(),
         'main.js': b'// shell'},
        'present with app - the page is served from a privileged custom scheme'),
    'absent-own-app': (
        {'main.js': b"win.loadFile(path.join(__dirname, 'ui', 'index.html'));"},
        "no app-config.json in this package - it is not assembled by the shared shell. its own main.js loads "
        "the page with `loadFile(path.join(__dirname, 'ui', 'index.html'))`, and no serve-scheme input will "
        "ever reach it"),
}


def self_test():
    bad = 0
    with tempfile.TemporaryDirectory() as d:
        for name, (files, want) in FIXTURES.items():
            sub = os.path.join(d, name)
            os.makedirs(sub, exist_ok=True)
            path = make_asar(sub, files, misalign=name.endswith('padded-header'))
            got = line_for(path)
            ok = want in got
            print(f"{'ok  ' if ok else 'FAIL'} {name}: {got[:120]}")
            if not ok:
                bad += 1
                print(f'      wanted: {want}')
    if bad:
        print(f'self-test: FAILED on {bad} case(s)')
        return 1
    print('self-test: all three shapes produce their own sentence - a scheme, an empty key, and a package '
          'that is not the shared shell at all')
    return 0


def main(argv):
    if '--self-test' in argv:
        return self_test()
    asar = None
    tmp = None
    if '--asar' in argv:
        asar = argv[argv.index('--asar') + 1]
    elif '--deb' in argv:
        deb = argv[argv.index('--deb') + 1]
        tmp = tempfile.mkdtemp()
        try:
            subprocess.run(['dpkg-deb', '-x', deb, tmp], check=True, capture_output=True)
        except Exception as e:
            print(f'COULD-NOT-RUN: {deb} could not be extracted ({e}), so nothing is claimed about its page')
            return 3
        for root, _d, names in os.walk(tmp):
            if 'app.asar' in names:
                asar = os.path.join(root, 'app.asar')
                break
        if not asar:
            print(f'COULD-NOT-RUN: {deb} carries no app.asar, so how it serves its page was not measured')
            return 3
    if not asar:
        print('usage: serve-scheme-line.py --asar <path> | --deb <path> | --self-test')
        return 3
    try:
        print(line_for(asar))
    except Exception as e:
        print(f'COULD-NOT-RUN: {asar} could not be read ({e}), so nothing is claimed about its page')
        return 3
    finally:
        if tmp:
            subprocess.run(['rm', '-rf', tmp])
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
