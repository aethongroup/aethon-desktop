#!/usr/bin/env python3
"""Exercise Android signing on a manifest-only APK; never upload it or touch a product build.

Product labels are not secret families. NUR uses MISHKAT_, Al-Hayat uses AH_, and
PRISM selects the shared FORGE_ key before its LUCID_ and PRISM_ fallbacks.
"""
import argparse
import base64
import datetime
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import tempfile

# These are the production workflow's named inputs, not substitutes. Use None
# for automatic alias selection only when the product already does that.
CONFIG = {
    'LUCID': [('LUCID_KEYSTORE_BASE64', 'LUCID_KEYSTORE_PASSWORD', 'LUCID_KEY_ALIAS', 'LUCID_KEY_PASSWORD')],
    'NUR': [('MISHKAT_KEYSTORE_BASE64', 'MISHKAT_KEYSTORE_PASSWORD', 'MISHKAT_KEY_ALIAS', None)],
    'MAJLIS': [('MAJLIS_KEYSTORE_B64', 'MAJLIS_KS_PASS', 'MAJLIS_KEY_ALIAS', None)],
    'ALHAYAT': [('AH_KEYSTORE_B64', 'AH_KEYSTORE_PASSWORD', 'AH_KEY_ALIAS', None)],
    'ALHAYAT-ROOM': [('ALHAYAT_ROOM_KEYSTORE_B64', 'ALHAYAT_ROOM_KS_PASS', 'ALHAYAT_ROOM_KEY_ALIAS', None)],
    'FORGE': [('FORGE_KEYSTORE_B64', 'FORGE_KEYSTORE_PASSWORD', 'FORGE_KEY_ALIAS', None),
              ('FORGE_KEYSTORE_BASE64', 'FORGE_KEYSTORE_PASSWORD', 'FORGE_KEY_ALIAS', None)],
    'PRISM': [('FORGE_KEYSTORE_B64', 'FORGE_KEYSTORE_PASSWORD', 'FORGE_KEY_ALIAS', None),
              ('LUCID_KEYSTORE_BASE64', 'LUCID_KEYSTORE_PASSWORD', 'LUCID_KEY_ALIAS', 'LUCID_KEY_PASSWORD'),
              ('PRISM_KEYSTORE_BASE64', 'PRISM_KEYSTORE_PASSWORD', 'PRISM_KEY_ALIAS', 'PRISM_KEY_PASSWORD')],
    'EON': [('FORGE_KEYSTORE_B64', 'FORGE_KEYSTORE_PASSWORD', 'FORGE_KEY_ALIAS', None)],
    'CORTEX': [('FORGE_KEYSTORE_B64', 'FORGE_KEYSTORE_PASSWORD', 'FORGE_KEY_ALIAS', None)],
    'REDLINE': [('REDLINE_KEYSTORE_B64', 'REDLINE_KEYSTORE_PASSWORD', 'REDLINE_KEY_ALIAS', None)],
    'ALMAHDY': [('ALMAHDY_KEYSTORE_BASE64', 'ALMAHDY_KEYSTORE_PASSWORD', 'ALMAHDY_KEY_ALIAS', None)],
    'SENTRIX': [('SENTRIX_KEYSTORE_BASE64', 'SENTRIX_KEYSTORE_PASSWORD', None, None)],
    'ORION': [('ORION_KEYSTORE_BASE64', 'ORION_KEYSTORE_PASSWORD', 'ORION_KEY_ALIAS', 'ORION_KEY_PASSWORD')],
    'STASH': [('STASH_KEYSTORE_BASE64', 'STASH_KEYSTORE_PASSWORD', '=stash', None)],
    'FERRY': [('FERRY_KEYSTORE_B64', 'FERRY_KS_PASS', None, None)],
}
ROOT = Path(__file__).resolve().parents[2]
REFS = ROOT / 'tools/android/published-signers.txt'
APK_MANIFEST = '''<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="dev.datum.ci.credentialprobe" android:versionCode="1" android:versionName="1">
    <uses-sdk android:minSdkVersion="24" android:targetSdkVersion="34" />
    <application android:hasCode="false" />
</manifest>
'''
# 35.x uses Signer #1; 37.x uses the signature scheme, for example V3.0 Signer:.
RE_DIGEST = re.compile(r'^(?:Signer #\d+:?|V\d+(?:\.\d+)? Signer(?: #\d+)?:) certificate SHA-256 digest: ([0-9a-fA-F]{64})[ \t]*$', re.M)


def choice(product, env):
    items = CONFIG[product]
    return next((item for item in items if env.get(item[0])), items[0])


def comparison(digests, reference):
    if not reference:
        return {'status': 'not-measured', 'reason': 'no published APK certificate reference is recorded'}
    expected, tag = reference
    return {'status': 'matches' if digests == {expected} else 'mismatch', 'reference_tag': tag}


def read_refs(path):
    refs = {}
    for line in path.read_text().splitlines():
        if line.lstrip().startswith('#'):
            continue
        parts = line.split()
        if len(parts) >= 3 and re.fullmatch(r'[a-f0-9]{64}', parts[1]):
            if parts[0] in refs:
                raise ValueError('duplicate published certificate reference')
            refs[parts[0]] = (parts[1], parts[2])
    return refs


def sdk_tools():
    home = Path(os.environ.get('ANDROID_HOME') or os.environ.get('ANDROID_SDK_ROOT') or '/nonexistent')
    versions = sorted((home / 'build-tools').glob('*'), key=lambda p: tuple(int(x) for x in re.findall(r'\d+', p.name)), reverse=True)
    platform = sorted((home / 'platforms').glob('android-*/android.jar'), key=lambda p: tuple(int(x) for x in re.findall(r'\d+', p.parent.name)), reverse=True)
    tool = next((p for p in versions if (p / 'aapt2').is_file() and (p / 'apksigner').is_file()), None)
    if not tool or not platform:
        raise FileNotFoundError('Android SDK build-tools or platform jar')
    return tool / 'aapt2', tool / 'apksigner', platform[0]


def call(args, env=None):
    return subprocess.run([str(x) for x in args], env=env, text=True, capture_output=True, timeout=30)


def sign_fixture(product, env, tmp, unsigned, signer, reference):
    ks_name, store_name, alias_name, key_name = choice(product, env)
    row = {'credential': f'keystore:{product}', 'probe': 'manifest-only APK, apksigner sign and verify',
           'secret_family': ks_name, 'fixture': True, 'proven': False,
           'can_sign': 'not-measured', 'published_identity': {'status': 'not-measured'}}
    if ks_name in {'FORGE_KEYSTORE_B64', 'FORGE_KEYSTORE_BASE64'}:
        row['shared_identity_group'] = 'FORGE / PRISM / EON / CORTEX'
    required = [ks_name, store_name] + ([alias_name] if alias_name and not alias_name.startswith('=') else []) + ([key_name] if key_name else [])
    missing = [name for name in required if not env.get(name)]
    if missing:
        return {**row, 'result': 'missing signing input(s): ' + ', '.join(missing)}
    path = tmp / 'probe.keystore'
    signed = tmp / 'signed.apk'
    try:
        path.write_bytes(base64.b64decode(''.join(env[ks_name].split()), validate=True))
        path.chmod(0o600)
        # Only the signer inherits the two passphrases, never every product's secrets.
        child = {k: v for k, v in env.items() if k in {'PATH', 'HOME', 'JAVA_HOME', 'LANG', 'TMPDIR'}}
        child.update({'PROBE_STORE_PASS': env[store_name], 'PROBE_KEY_PASS': env[key_name or store_name]})
        alias = None if not alias_name else alias_name[1:] if alias_name.startswith('=') else env[alias_name]
        keys = ['--ks-key-alias', alias] if alias else []
        result = call([signer, 'sign', '--ks', path, *keys, '--ks-pass', 'env:PROBE_STORE_PASS',
                       '--key-pass', 'env:PROBE_KEY_PASS', '--out', signed, unsigned], child)
        if result.returncode:
            return {**row, 'can_sign': 'failed', 'result': 'apksigner refused the configured key or APK'}
        check = call([signer, 'verify', '--print-certs', signed], {k: v for k, v in child.items() if not k.startswith('PROBE_')})
        digests = {x.lower() for x in RE_DIGEST.findall(check.stdout)}
        if check.returncode or not digests:
            return {**row, 'can_sign': 'failed', 'result': 'the signed fixture did not verify with a readable certificate'}
        return {**row, 'proven': True, 'can_sign': 'yes', 'published_identity': comparison(digests, reference),
                'result': 'signed and verified the disposable manifest-only APK; published identity is a separate field'}
    except (OSError, ValueError, subprocess.TimeoutExpired):
        return {**row, 'result': 'the probe could not read the key input or run apksigner'}
    finally:
        for file in (path, signed, Path(str(signed) + '.idsig')):
            file.unlink(missing_ok=True)


def self_test():
    assert choice('NUR', {})[0].startswith('MISHKAT_')
    assert choice('ALHAYAT', {})[0].startswith('AH_')
    assert choice('PRISM', {'PRISM_KEYSTORE_BASE64': 'p', 'FORGE_KEYSTORE_B64': 'f'})[0] == 'FORGE_KEYSTORE_B64'
    assert choice('PRISM', {'PRISM_KEYSTORE_BASE64': 'p'})[0] == 'PRISM_KEYSTORE_BASE64'
    assert choice('FERRY', {})[2] is None  # FERRY's actual build lets apksigner select the alias.
    ref = ('a' * 64, 'published-reference')
    assert comparison({'a' * 64}, ref)['status'] == 'matches'
    assert comparison({'a' * 64, 'b' * 64}, ref)['status'] == 'mismatch'
    assert comparison({'a' * 64}, None)['status'] == 'not-measured'
    for label in ['Signer #1', 'V3.0 Signer:', 'V2 Signer:']:
        assert RE_DIGEST.findall(f'{label} certificate SHA-256 digest: ' + 'a' * 64 + '\n') == ['a' * 64]
    assert not RE_DIGEST.findall('unrecognized certificate SHA-256 digest: ' + 'a' * 64)
    with tempfile.TemporaryDirectory() as directory:
        tmp = Path(directory)
        row = sign_fixture('LUCID', {}, tmp, tmp / 'unsigned.apk', 'unused', ref)
        assert row['can_sign'] == 'not-measured' and row['proven'] is False
    print('PASS: selected secret families, missing key, exact certificate match, mismatch, missing reference')



def apk_control(tmp, unsigned, signer):
    # A throwaway key proves the fixture and SDK work before any fleet key can be blamed.
    password = secrets.token_hex(16)
    key = tmp / 'synthetic-control.p12'
    env = {k: v for k, v in os.environ.items() if k in {'PATH', 'HOME', 'JAVA_HOME', 'LANG', 'TMPDIR'}}
    cmd = ['keytool', '-genkeypair', '-storetype', 'PKCS12', '-keystore', key,
           '-alias', 'fixture', '-keyalg', 'RSA', '-keysize', '2048', '-validity', '1',
           '-dname', 'CN=Disposable DATUM CI test, O=DATUM', '-storepass:env', 'TEST_KS_PASS',
           '-keypass:env', 'TEST_KS_PASS']
    if call(cmd, {**env, 'TEST_KS_PASS': password}).returncode:
        raise SystemExit('COULD-NOT-RUN: keytool could not create the throwaway APK control')
    row = sign_fixture('LUCID', {**env, 'LUCID_KEYSTORE_BASE64': base64.b64encode(key.read_bytes()).decode(),
                       'LUCID_KEYSTORE_PASSWORD': password, 'LUCID_KEY_PASSWORD': password,
                       'LUCID_KEY_ALIAS': 'fixture'}, tmp, unsigned, signer, ('0' * 64, 'wrong synthetic reference'))
    if row['can_sign'] != 'yes' or row['published_identity']['status'] != 'mismatch':
        raise SystemExit(f"COULD-NOT-RUN: throwaway fixture result: {row['result']}; certificate comparison: {row['published_identity']['status']}")
    key.unlink()
    print('PASS: manifest-only APK signed and verified with throwaway key; planted wrong identity refused')

def main():
    p = argparse.ArgumentParser()
    p.add_argument('--self-test', action='store_true')
    p.add_argument('out', type=Path, nargs='?')
    args = p.parse_args()
    if args.self_test:
        self_test()
        return
    if not args.out:
        p.error('an output JSONL path is required')
    refs = read_refs(REFS)
    aapt, signer, android = sdk_tools()
    run = os.environ.get('GITHUB_RUN_ID', '')
    if not run.isdecimal():
        run = None
    with tempfile.TemporaryDirectory(prefix='datum-signing-probe-') as d:
        tmp = Path(d)
        manifest = tmp / 'AndroidManifest.xml'
        manifest.write_text(APK_MANIFEST)
        unsigned = tmp / 'unsigned.apk'
        build = call([aapt, 'link', '-I', android, '--manifest', manifest, '-o', unsigned],
                     {k: v for k, v in os.environ.items() if k in {'PATH', 'HOME', 'JAVA_HOME', 'LANG', 'TMPDIR'}})
        if build.returncode or not unsigned.is_file():
            raise SystemExit('COULD-NOT-RUN: aapt2 could not link the manifest-only APK')
        apk_control(tmp, unsigned, signer)
        with args.out.open('x') as fh:
            for product in CONFIG:
                row = sign_fixture(product, os.environ, tmp, unsigned, signer, refs.get(product))
                stamp = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')
                fh.write(json.dumps({**row, 'at': stamp, 'run': run}, separators=(',', ':')) + '\n')
                identity = row['published_identity']
                print(f"{product} ({row['secret_family']}): can sign = {row['can_sign']}; "
                      f"published identity = {identity['status']} [{identity.get('reference_tag') or 'no comparison'}]; {row['result']}")


if __name__ == '__main__':
    main()
