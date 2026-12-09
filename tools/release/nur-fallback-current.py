#!/usr/bin/env python3
"""Is the committed fallback the deployment this run is packaging?

Usage: nur-fallback-current.py <committed nur-files.json> <the deployment's build.json>

The Android pipeline packages a site and pins the package to a manifest. When the deployment
publishes no manifest of its own, the pipeline falls back to nur-desktop/nur-files.json, a copy a
person refreshes. A fallback older than the deployment being packaged ships one cut's bytes under
another cut's name, and until 09 Dec the only sign of it was a line printed on every run, which
nobody reads on the runs that are fine.

So the fallback is held to the deployment's own build.json here: same stamp, same digest. Different
is exit 1, and the run goes red before anything is packaged. The deployment answers build.json even
when it publishes no manifest, which is the only case this runs in.
"""
import json
import sys


def main(argv):
    if len(argv) != 3:
        print('usage: nur-fallback-current.py <committed nur-files.json> <build.json>')
        return 2
    man = json.load(open(argv[1], encoding='utf-8'))
    build = json.load(open(argv[2], encoding='utf-8'))
    fb = man.get('build') or {}
    bad = []
    if not fb.get('stamp'):
        bad.append('the committed fallback carries no build.stamp, so it cannot be shown to be current')
    if fb.get('stamp') != build.get('stamp'):
        bad.append('the committed fallback is %s and the deployment being packaged is %s'
                   % (fb.get('stamp'), build.get('stamp')))
    if str(fb.get('digest') or '') != str(build.get('digest') or '')[:16]:
        bad.append('the committed fallback digests to %s and the deployment digests to %s'
                   % (fb.get('digest') or 'nothing', str(build.get('digest') or '')[:16] or 'nothing'))
    if bad:
        print('FAIL: the committed fallback is not the deployment this run packages')
        for line in bad:
            print('  - ' + line)
        print('  refresh it in an aethon-desktop checkout:')
        print('    bash tools/release/nur-manifest-from-deploy.sh %s --sample 2'
              % build.get('deployment_url', '<site url>'))
        print('    then commit nur-desktop/nur-files.json')
        return 1
    print('the committed fallback is this deployment: %s, %s files, %s bytes'
          % (fb.get('stamp'), man.get('count'), man.get('bytes')))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
