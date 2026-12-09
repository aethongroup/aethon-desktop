#!/usr/bin/env python3
"""What an APK's install depends on: signing schemes, targetSdkVersion, and zip alignment.

Android 11+ refuses an APK signed only with the v1 JAR scheme when its targetSdkVersion is 30 or
higher - "App not installed", with nothing in the message to say why. This prints, per APK:

  package, versionName, versionCode, targetSdkVersion
  v1   - a META-INF/*.RSA|DSA|EC signature block is present
  v2   - the APK Signing Block carries the v2 id (0x7109871a)
  v3   - the APK Signing Block carries the v3 id (0xf05368c0)
  v3.1 - the id 0x1b93ad61
  stored / unaligned - STORED entries, and how many of them do not start on a 4-byte boundary
  so / so-unaligned - .so entries, and how many are not on a 4096-byte boundary

Usage: apk-signing-audit.py apk [apk ...]
"""
import os
import struct
import subprocess
import sys
import zipfile

V2 = 0x7109871A
V3 = 0xF05368C0
V31 = 0x1B93AD61


def signing_block_ids(path):
    """The id-value pair ids in the APK Signing Block, empty when there is none."""
    with open(path, 'rb') as f:
        data = f.read()
    eocd = data.rfind(b'PK\x05\x06')
    if eocd < 0:
        return set()
    cd_off = struct.unpack_from('<I', data, eocd + 16)[0]
    if cd_off < 32 or data[cd_off - 16:cd_off] != b'APK Sig Block 42':
        return set()
    size = struct.unpack_from('<Q', data, cd_off - 24)[0]
    start = cd_off - size - 8
    if start < 0:
        return set()
    ids = set()
    p = start + 8
    end = cd_off - 24
    while p + 12 <= end:
        pair_len = struct.unpack_from('<Q', data, p)[0]
        if pair_len < 4 or p + 8 + pair_len > end:
            break
        ids.add(struct.unpack_from('<I', data, p + 8)[0])
        p += 8 + pair_len
    return ids


def alignment(path):
    """(stored, unaligned, so, bad_so)"""
    stored = unaligned = so = bad_so = 0
    with zipfile.ZipFile(path) as z:
        with open(path, 'rb') as f:
            raw = f.read()
        for info in z.infolist():
            if info.compress_type != zipfile.ZIP_STORED:
                continue
            off = info.header_offset
            name_len, extra_len = struct.unpack_from('<HH', raw, off + 26)
            data_off = off + 30 + name_len + extra_len
            stored += 1
            if data_off % 4:
                unaligned += 1
            if info.filename.endswith('.so'):
                so += 1
                if data_off % 4096:
                    bad_so += 1
    return stored, unaligned, so, bad_so


def manifest(path):
    """package, versionName, versionCode, targetSdkVersion, read by the tool that handles the
    binary manifest's resource map (targetSdkVersion is a resource-map attribute, not a plain name)."""
    here = os.path.dirname(os.path.abspath(__file__))
    out = subprocess.run(['python3', os.path.join(here, 'apk-manifest.py'), path],
                         capture_output=True, text=True).stdout
    vals = {}
    for line in out.splitlines():
        bits = line.split()
        if len(bits) == 2 and bits[0] in ('package', 'versionName', 'versionCode', 'targetSdkVersion'):
            vals[bits[0]] = bits[1]
    return vals.get('package'), vals.get('versionName'), vals.get('versionCode'), vals.get('targetSdkVersion')


def v1_present(path):
    with zipfile.ZipFile(path) as z:
        return any(n.startswith('META-INF/') and n.upper().endswith(('.RSA', '.DSA', '.EC'))
                   for n in z.namelist())


def verdict(target, v1, v2, v3):
    """The one line that matters: can Android 11+ install this?"""
    if v2 or v3:
        return 'OK'
    if v1:
        try:
            t = int(target)
        except (TypeError, ValueError):
            return 'UNKNOWN-target'
        if t >= 30:
            return 'REFUSED-v1-only-targetSdk%s' % t
        return 'OK-v1-only-targetSdk%s' % t
    return 'UNSIGNED'


def main(argv):
    require = '--require-installable' in argv
    argv = [a for a in argv if a != '--require-installable']
    bad = []
    print('\t'.join(['verdict', 'package', 'versionName', 'code', 'target', 'v1', 'v2', 'v3', 'v3.1',
                     'stored', 'unaligned', 'so', 'so-unaligned', 'apk']))
    for path in argv:
        try:
            pkg, vn, code, target = manifest(path)
            ids = signing_block_ids(path)
            stored, unaligned, so, bad_so = alignment(path)
            v1 = v1_present(path)
            v = verdict(target, v1, V2 in ids, V3 in ids)
            if require and v != 'OK':
                bad.append('%s %s: %s' % (pkg, vn, v))
            print('\t'.join(map(str, [
                v,
                pkg, vn, code, target,
                'v1' if v1 else '-',
                'v2' if V2 in ids else '-',
                'v3' if V3 in ids else '-',
                'v3.1' if V31 in ids else '-',
                stored, unaligned, so, bad_so, path])))
        except Exception as e:  # an APK that cannot be read is a row, not a crash
            bad.append('%s: unreadable' % path)
            print('\t'.join(['ERROR', '-', '-', '-', '-', '-', '-', '-', '-', '-', '-', '-', path, str(e)]))
    if require:
        if bad:
            for b in bad:
                print('FAIL: %s cannot be installed on Android 11 or later as signed' % b)
            print('FAIL: %d of %d APKs would be refused at install time' % (len(bad), len(argv)))
            return 1
        print('PASS: %d APK(s) carry a v2 or v3 signature (or are v1-only below targetSdk 30)' % len(argv))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
