#!/usr/bin/env python3
"""Print every workflow's concurrency state and the count that breaks the rule in concurrency-rule.md.

Read-only: it changes nothing, and it is not a gate yet. Run it before and after a sweep so the count
moves, and pass --strict in the commit that finishes the sweep to make it one.

The rule it measures:
  * every workflow declares a concurrency group;
  * a workflow that is not a publish sets cancel-in-progress: true;
  * a publish sets cancel-in-progress: false (publishes never cancel each other).
"""
import os, re, sys, glob

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
if '--root' in sys.argv:
    ROOT = os.path.abspath(sys.argv[sys.argv.index('--root') + 1])

# A publish writes something a person or an app will fetch: it deploys a host, uploads release assets,
# or moves a pin. Everything else is a check. Named here rather than inferred from a keyword so a
# workflow called "…-check" that deploys is still caught.
PUBLISH = {
    'downloads-page.yml', 'dl-worker-deploy.yml', 'dl-worker-push-deploy.yml',
    'alhayat-android-publish.yml', 'almahdy-site-deploy.yml', 'lucid-web-deploy.yml',
    'policies-deploy.yml', 'pins-follow-releases.yml', 'retire-pages-host.yml',
    'cortex-site-deploy.yml', 'eon-site-deploy.yml', 'prism-web-release.yml',
    'cortex-desk-511.yml',
    'cortex-desk-512.yml',
    'lucid-offline-test.yml',
    'prism-desk-1035.yml',
    'prism-desk-1037.yml',
    'prism-desk-1038.yml',
    'prism-desk-1040.yml',
    'prism-desk-1042.yml',
    'prism-desk-1043.yml',
    'prism-desk-1044.yml',
    'prism-desk-1045.yml',
    'prism-desk-1047.yml',
    'prism-desk-1048.yml',
    'prism-desk-1054.yml',
    'prism-desk-1055.yml',
    'prism-desk-1060.yml',
    'prism-desk-1061.yml',
    'redline-desktop-release.yml',
    'release-payload.yml',
}

# A bare file name is not enough once this runs against another repository with --root: eon has its own
# site-deploy.yml, and reading it as a check would have made the sweep set cancel-in-progress: true on a
# deploy. Keyed by repository, with the reason each one is a publish, so the entry says why rather than
# just excusing a name.
PUBLISH_BY_REPO = {
    'aethon-desktop': {
        # NOT A PUBLISHER, AND HERE FOR THE REASON THE SET EXISTS. A cancelled deploy leaves a tree ahead of a site;
        # a cancelled read-only check leaves nothing behind but the report it never wrote. This one is the published
        # document's verdict, so a newer run of itself superseding it loses the answer rather than saving work -
        # measured 2027-01-02, two runs cancelled by their own successors. The property the rule protects for a
        # publisher applies here for the same reason: what is lost cannot be re-derived from a later run.
        'published-document-check.yml': 'read-only, but its verdict is the output: a superseded run reports nothing, so it does not cancel in progress',
    },
    'eon': {
        'desktop-release.yml': 'uploads the desktop release assets to aethongroup/aethon-desktop',
        'desktop-release-on-bump.yml': 'waits for the site deploy, then cuts the release - cancelled, the bump drops its release',
        'site-deploy.yml': "deploys EON's site to the live Pages project",
    },
    'orion-os': {
        'build-iso.yml': 'creates the release and uploads the ISO and its screenshots',
        'publish-from-run.yml': 'creates the release for a measured run',
    },
    'orion-web': {
        'orion-web-deploy.yml': 'deploys the Pages project and dispatches the orion-os build',
    },
    'forge': {
        'forge-ship.yml': 'creates the release and uploads its assets',
    },
    'datumhq': {
        'deploy-on-push.yml': 'deploys the site through tools/deploy.sh (disabled 2026-12-12, still a publish)',
        'pull-the-pins.yml': 'moves the pins other repositories read, with a push',
    },
    'almahdy': {
        'apk.yml': 'creates the build-proof release and uploads the APK to it',
    },
    'overdrive': {
        'build.yml': 'creates and uploads the release in aethongroup/redline-downloads',
        'styled-overdrive-061.yml': 'creates the styled release and pushes an evidence branch',
    },
}


def load(path):
    text = open(path, encoding='utf8', errors='replace').read()
    # YAML is not imported here on purpose: this script must run in a bare checkout. The two facts it
    # needs are the top-level `concurrency:` block and whether cancel-in-progress appears inside it.
    lines = text.split('\n')
    conc = None
    for i, l in enumerate(lines):
        if l.startswith('concurrency:'):
            conc = {'group': False, 'cancel': None}
            for l2 in lines[i + 1:]:
                if l2.strip() == '':
                    continue
                if not l2.startswith((' ', '\t')):
                    break
                if 'group:' in l2:
                    conc['group'] = True
                if 'cancel-in-progress:' in l2:
                    conc['cancel'] = l2.split('cancel-in-progress:', 1)[1].split('#')[0].strip()
            break
    # A workflow whose jobs each carry their own block has declared its groups, just not at the top. One
    # workflow has one workflow-level group, so a workflow that merged three checks into three jobs keeps a
    # block per job - and calling that "NO GROUP" hid a deliberate design behind a missing line. Reported as
    # job-level, with the cancel values it found, so the next reader sees what is there.
    if conc is None:
        jobblocks = re.findall(r'^    concurrency:\n((?:[ \t]+.*\n)+)', text, re.M)
        if jobblocks:
            cancels = sorted({m.group(1) for b in jobblocks
                              for m in [re.search(r'cancel-in-progress:\s*(\S+)', b)] if m})
            return {'group': True, 'cancel': cancels[0] if len(cancels) == 1 else 'mixed(' + '/'.join(cancels) + ')', 'job_level': True}
    return conc


def main():
    strict = '--strict' in sys.argv
    rows, bad = [], []
    for p in sorted(glob.glob(os.path.join(ROOT, '.github', 'workflows', '*.yml'))):
        name = os.path.basename(p)
        conc = load(p)
        publish = name in PUBLISH or name in PUBLISH_BY_REPO.get(os.path.basename(ROOT), {})
        if conc is None:
            verdict = 'NO GROUP'
        elif publish and conc['cancel'] not in ('false',):
            verdict = 'publish must not cancel'
        elif not publish and conc['cancel'] != 'true':
            verdict = 'check must cancel'
        else:
            verdict = 'ok'
        if verdict != 'ok':
            bad.append((name, verdict))
        rows.append((name, 'publish' if publish else 'check', 'yes' if conc and conc['group'] else 'no',
                     (conc or {}).get('cancel'), verdict))
    w = max(len(r[0]) for r in rows) if rows else 10
    for name, kind, grp, cancel, verdict in rows:
        if verdict != 'ok':
            print(f'{name:{w}}  {kind:7s} group={grp:3s} cancel={str(cancel):5s}  {verdict}')
    print(f'\n{len(rows)} workflow(s): {len(rows) - len(bad)} follow the rule, {len(bad)} do not')
    if strict and bad:
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
