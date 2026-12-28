#!/usr/bin/env python3
"""pe-signature.py - does this Windows installer carry an Authenticode signature?

Why. Every desktop release body ends with "Unsigned builds; Windows SmartScreen may warn." It is typed into
gate-common/release-notes.sh and appended to every body unconditionally, and nothing reads a signature to check
it. Measured 2026-12-28: that sentence is on every desktop release in the archive, and there is queued work to
sign the installers for SmartScreen and Gatekeeper - so the line does not rot slowly, it becomes false at a known
moment and would go on being written afterwards. A body that says "unsigned" about a signed installer is the same
defect as a body that names a build it was not built from: it asserts something nothing checked.

This reads the fact from the bytes: the PE optional header's certificate table (IMAGE_DIRECTORY_ENTRY_SECURITY,
data directory 4) and the WIN_CERTIFICATE record it points at. A file with no certificate table, or one whose
certificate is not PKCS#7 SignedData (wCertificateType 2), is unsigned for Authenticode's purposes.

usage: pe-signature.py FILE
prints one word and exits:
  signed      the certificate table carries a PKCS#7 Authenticode record
  unsigned    there is no certificate table, or it carries no Authenticode record
  unmeasured  the file could not be read as a PE, or its headers are cut short - NOT a guess of unsigned
exit: 0 for signed or unsigned (a measurement was made), 3 for unmeasured, 2 for no file given.

usage: pe-signature.py --self-test
"""
import sys
import struct


def pe_signature(path):
    try:
        with open(path, 'rb') as f:
            data = f.read()
    except OSError:
        return 'unmeasured'
    if len(data) < 0x40 or data[:2] != b'MZ':
        return 'unmeasured'
    e_lfanew = int.from_bytes(data[0x3c:0x40], 'little')
    if e_lfanew <= 0 or e_lfanew + 24 > len(data) or data[e_lfanew:e_lfanew + 4] != b'PE\0\0':
        return 'unmeasured'
    coff = e_lfanew + 4
    opt_size = int.from_bytes(data[coff + 16:coff + 20], 'little')
    opt = coff + 20
    if opt + 2 > len(data) or opt_size < 2:
        return 'unmeasured'
    magic = int.from_bytes(data[opt:opt + 2], 'little')
    if magic == 0x10b:
        dd = opt + 96
    elif magic == 0x20b:
        dd = opt + 112
    else:
        return 'unmeasured'
    sec = dd + 4 * 8
    if sec + 8 > len(data):
        return 'unmeasured'
    va = int.from_bytes(data[sec:sec + 4], 'little')
    size = int.from_bytes(data[sec + 4:sec + 8], 'little')
    if size == 0 or va == 0:
        return 'unsigned'
    if va + size > len(data) or size < 8:
        return 'unmeasured'
    cert = data[va:va + size]
    wtype = int.from_bytes(cert[6:8], 'little')
    if wtype != 0x0002:
        return 'unsigned'
    return 'signed'


def build_pe(signed):
    """A minimal PE32 image: MZ, PE\\0\\0, one optional header, 16 data directories, and optionally a
    WIN_CERTIFICATE record in a certificate table that the security directory points at."""
    e_lfanew = 0x80
    buf = bytearray(e_lfanew + 4 + 20 + 224 + 128)
    buf[0:2] = b'MZ'
    buf[0x3c:0x40] = struct.pack('<I', e_lfanew)
    buf[e_lfanew:e_lfanew + 4] = b'PE\0\0'
    coff = e_lfanew + 4
    buf[coff + 16:coff + 20] = struct.pack('<H', 224)  # SizeOfOptionalHeader
    opt = coff + 20
    buf[opt:opt + 2] = struct.pack('<H', 0x10b)        # PE32
    dd = opt + 96
    if signed:
        cert_off = len(buf)
        rec = struct.pack('<IHH', 8 + 4, 0x0200, 0x0002) + b'\x30\x82'
        buf += rec
        buf[dd + 4 * 8:dd + 4 * 8 + 8] = struct.pack('<II', cert_off, len(rec))
    return bytes(buf)


def self_test():
    import tempfile
    import os
    fails = 0
    d = tempfile.mkdtemp()
    def check(name, blob, want):
        nonlocal fails
        p = os.path.join(d, name)
        with open(p, 'wb') as f:
            f.write(blob)
        got = pe_signature(p)
        ok = got == want
        print(('PASS ' if ok else 'FAIL ') + '%s -> %s (wanted %s)' % (name, got, want))
        if not ok:
            fails += 1
    check('signed.exe', build_pe(True), 'signed')
    check('unsigned.exe', build_pe(False), 'unsigned')
    check('cut.exe', build_pe(True)[:0x90], 'unmeasured')
    check('not-a-pe.bin', b'hello, not an installer', 'unmeasured')
    p = os.path.join(d, 'nothing-here.exe')
    check('missing.exe', b'', 'unmeasured')
    if fails:
        print('SELF-TEST FAILED: %d case(s)' % fails)
        return 1
    print('self-test passed: a certificate table with a PKCS#7 record reads signed, none reads unsigned, and a cut or non-PE file reads unmeasured rather than unsigned')
    return 0


if __name__ == '__main__':
    if len(sys.argv) < 2:
        print('usage: pe-signature.py FILE | --self-test', file=sys.stderr)
        sys.exit(2)
    if sys.argv[1] == '--self-test':
        sys.exit(self_test())
    verdict = pe_signature(sys.argv[1])
    print(verdict)
    sys.exit(3 if verdict == 'unmeasured' else 0)
