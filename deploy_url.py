# -*- coding: utf-8 -*-
"""Name the build's own address in the desktop manifest.

Every Cloudflare Pages deploy gets an immutable URL (https://<hash>.nur-bpc.pages.dev)
that serves that deploy's bytes forever. The alias moves on the next deploy, so a
package cut an hour later against the alias fetches whatever is live then. This puts
the immutable address in the manifest, so the fetcher can pin the exact tree.

  python3 deploy_url.py <manifest.json> <deployment-url>
"""
import json
import sys


def main():
    if len(sys.argv) != 3:
        print('usage: deploy_url.py <manifest.json> <deployment-url>')
        return 2
    path, url = sys.argv[1], sys.argv[2].strip()
    if not url.startswith('https://'):
        print('deploy_url: refusing a non-URL value: %r' % url)
        return 2
    man = json.load(open(path, encoding='utf-8'))
    man['deployment_url'] = url
    man['note'] = ('generated from the built bundle by desktop_manifest.py; fetch from '
                   'deployment_url, which serves exactly these bytes, and refuse any file '
                   'whose length or sha256 differs')
    json.dump(man, open(path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('manifest: deployment_url = %s (%d files, %d bytes)'
          % (url, man.get('count', -1), man.get('bytes', -1)))
    return 0


if __name__ == '__main__':
    sys.exit(main())
