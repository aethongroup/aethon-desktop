#!/usr/bin/env python3
"""Verify the shared desktop lane's Windows manifest against the release assets, not the live feed."""
import base64
import hashlib
from pathlib import Path
import re
import sys


def verify(assets: Path, version: str) -> str:
    installers = list(assets.glob('*.exe'))
    manifests = sorted(assets.glob('latest*.yml'))
    if not installers and not manifests:
        return 'NOT APPLICABLE: no Windows installer or updater manifest'
    if len(installers) != 1 or [p.name for p in manifests] != ['latest.yml']:
        raise ValueError('expected exactly one Windows installer and its latest.yml')
    exe, manifest = installers[0], manifests[0]
    if exe.is_symlink() or manifest.is_symlink() or not exe.is_file() or not manifest.is_file():
        raise ValueError('the installer and its manifest must be regular files')
    name = exe.name
    if not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9 ._-]*\.exe', name):
        raise ValueError('installer does not have a safe basename')
    # This is the exact format the shared Windows build writes. Unknown structure does not pass.
    with manifest.open(encoding='utf-8') as f:
        raw = f.read(8193)
    doc = re.fullmatch(
        r'version: ([^\n]+)\nfiles:\n  - url: ([^\n]+)\n    sha512: ([A-Za-z0-9+/=]+)\n'
        r'    size: ([0-9]+)\npath: ([^\n]+)\nsha512: ([A-Za-z0-9+/=]+)\n'
        r"releaseDate: '[0-9TZ:.\-]+'\n?", raw)
    if not doc:
        raise ValueError('latest.yml does not have the shared desktop manifest format')
    declared, url, sha, length, legacy_path, legacy_sha = doc.groups()
    if declared != version or url != name or legacy_path != name:
        raise ValueError('latest.yml does not name the release version and its own installer')
    digest = hashlib.sha512()
    length_on_disk = 0
    with exe.open('rb') as f:
        for block in iter(lambda: f.read(1024 * 1024), b''):
            digest.update(block)
            length_on_disk += len(block)
    actual = base64.b64encode(digest.digest()).decode('ascii')
    if not length_on_disk or int(length) != length_on_disk or actual != sha or actual != legacy_sha:
        raise ValueError('latest.yml does not match the release installer size and SHA-512')
    return 'PASS: latest.yml names the exact Windows installer bytes in this release'


if __name__ == '__main__':
    if len(sys.argv) != 3 or not Path(sys.argv[1]).is_dir():
        sys.exit('usage: verify-desktop-updater-assets.py ASSET_DIR VERSION')
    try:
        print(verify(Path(sys.argv[1]), sys.argv[2]))
    except (ValueError, OSError) as exc:
        sys.exit(f'REFUSED: {exc}')
