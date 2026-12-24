"""Prove that the ORION route check goes red without un-publishing the release.

Why this exists: the route step used to run `gh release edit --draft=true` when the route had not caught up,
so a correct, downloadable build was made undownloadable to satisfy a document downstream of it. v0.5.3,
v0.5.4 and v0.5.7 are all drafts with assets and no way for anyone to install them. The revert was removed on
2026-12-19 and this fixture is what keeps it removed.

It runs the step's own code, taken out of the workflow file at run time, against a stub route that can never
name the version. It asserts the three things the ruling asks for:
  1. the branch exits non-zero,
  2. its message names the route and says the release is published and stays published,
  3. the step's code contains no `gh release edit --draft` at all - so the revert cannot come back without
     this going red, even if someone restores it in a place the message would still read correctly.

No network, no release, no token: the stub is a local HTTP server. A live run against a real scratch release
is a separate thing a person does by hand, and the shape of it is in the note at the bottom.

Usage:
  prove-route-no-revert.py            # the fixture
  prove-route-no-revert.py --live     # print the steps for the by-hand live proof, do nothing
"""
import json
import os
import re
import subprocess
import sys
import tempfile
import threading
import http.server
import socketserver

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
WORKFLOW = os.path.join(ROOT, '.github', 'workflows', 'orion-android.yml')
STEP_HINT = 'names this build'
VERSION = '0.0.1-fixture'
SHA = 'a' * 64
PLANT = 'f' * 64


def step_body():
    """The route step's run block, verbatim, out of the workflow file."""
    text = open(WORKFLOW, encoding='utf-8').read()
    lines = text.split('\n')
    start = None
    for i, line in enumerate(lines):
        if re.match(r'^\s*- name:.*' + re.escape(STEP_HINT), line):
            start = i
            break
    if start is None:
        raise SystemExit('COULD-NOT-RUN: no step whose name contains %r in %s - the fixture cannot find the '
                         'code it is meant to prove' % (STEP_HINT, WORKFLOW))
    body = []
    in_run = False
    for line in lines[start + 1:]:
        if re.match(r'^\s*- name:', line):
            break
        if re.match(r'^\s*run: \|', line):
            in_run = True
            continue
        if in_run:
            body.append(line)
    if not body:
        raise SystemExit('COULD-NOT-RUN: the step was found and it has no run block to read')
    # drop the YAML block indentation, keeping the shell exactly as it is
    indents = [len(l) - len(l.lstrip()) for l in body if l.strip()]
    cut = min(indents) if indents else 0
    return '\n'.join(l[cut:] if len(l) >= cut else l for l in body)


class Handler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        body = json.dumps({'version': '0.0.0-other', 'sha256': 'b' * 64}).encode()
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *a):
        pass


def run_fixture():
    code = step_body()
    ok = True

    # 3 first: the revert must not be in the code at all. This is the assertion that survives someone
    # restoring it in a place where the message would still read correctly.
    #
    # COMMENTS ARE NOT CODE. This step carries a comment that says the fixture "asserts ... no `gh release
    # edit --draft` appears anywhere in this step", and a rule that greps the raw text reads that sentence as
    # the thing it forbids - so the fixture went red on its own documentation and stayed red, which is the
    # shape that teaches people a red means nothing. The prose is stripped first; a command in the code is
    # still caught.
    code_only = '\n'.join(re.sub(r'(^|\s)#.*$', '', line) for line in code.splitlines())
    if re.search(r'gh\s+release\s+edit\b[^\n]*--draft', code_only):
        print('FIXTURE FAIL: the route step contains a `gh release edit ... --draft` - the revert is back, '
              'and a correct release can be un-published again')
        ok = False
    else:
        print('PASS fixture: the route step carries no `gh release edit --draft`, so it cannot un-publish')

    # AND THE RULE STILL BITES. Stripping comments is exactly the kind of change that can turn a check off
    # without turning it red, so the planted case proves the matcher still finds a real command - and that a
    # comment about the command is still not one.
    planted = 'gh release edit "$TAG" --repo x --draft=true\n'
    stripped_planted = '\n'.join(re.sub(r'(^|\s)#.*$', '', line) for line in planted.splitlines())
    if not re.search(r'gh\s+release\s+edit\b[^\n]*--draft', stripped_planted):
        print('FIXTURE FAIL: a real `gh release edit --draft` is no longer caught, so this fixture cannot prove '
              'the revert stayed out')
        ok = False
    else:
        print('PASS fixture: a planted `gh release edit --draft` is still caught')

    httpd = socketserver.TCPServer(('127.0.0.1', 0), Handler)
    port = httpd.server_address[1]
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    route = 'http://127.0.0.1:%d/version/orion/android' % port

    # The step's first lines fetch the build artifact from the run that made it. A fixture has no run, so the
    # code under test starts at the route read and takes the sha256 from the environment - the same cut that
    # was made by hand for the live proof, and the reason the fixture asserts the revert is absent from the
    # WHOLE step before this cut is applied.
    lines = code.split('\n')
    for i, line in enumerate(lines):
        if line.startswith('ROUTE='):
            code = '\n'.join(lines[i:])
            break
    else:
        raise SystemExit('COULD-NOT-RUN: the route step has no ROUTE= line, so the fixture cannot tell where '
                         'the check begins')
    code = re.sub(r'^ROUTE=.*$', 'ROUTE="%s"' % route, code, count=1, flags=re.M)
    code = re.sub(r'^ROUNDS=\d+$', 'ROUNDS=1', code, count=1, flags=re.M)
    code = code.replace('sleep 15', 'sleep 0')
    code = code.replace("'${{ inputs.plant_route_sha256 }}'", "'%s'" % PLANT)
    with tempfile.TemporaryDirectory() as d:
        p = os.path.join(d, 'route.sh')
        open(p, 'w', encoding='utf-8').write(code)
        env = dict(os.environ, VERSION=VERSION, SHA=SHA, PLANT=PLANT)
        r = subprocess.run(['bash', p], capture_output=True, text=True, env=env, timeout=120)
    httpd.shutdown()
    out = r.stdout + r.stderr

    if r.returncode == 0:
        print('FIXTURE FAIL: the branch exited 0 with a route that can never name the version - a red that '
              'cannot happen is not a check')
        ok = False
    else:
        print('PASS fixture: the branch exits %d when the route does not name the version' % r.returncode)
    if 'stays published' not in out or route not in out:
        print('FIXTURE FAIL: the red does not name the route and say the release stays published. It said:\n%s'
              % out[-1500:])
        ok = False
    else:
        print('PASS fixture: the red names the route and says the release is published and stays published')
    return 0 if ok else 1


LIVE = '''The by-hand live proof, for when the fixture is not enough:

  gh release create orion-android-v0.0.1-scratch-proof --repo aethongroup/aethon-desktop \\
     --title "THROWAWAY - route check proof" --notes "Throwaway. Deleted after the proof." tiny.txt tiny.txt.sha256
  # run the step's branch with the plant set, ROUNDS cut to 2
  gh release view orion-android-v0.0.1-scratch-proof --json isDraft   # must read false after the red
  gh release delete orion-android-v0.0.1-scratch-proof --yes --cleanup-tag

Measured 2026-12-19: the red named https://datum-dl.pages.dev/version/orion/android, the release still read
draft=false with both assets afterwards, and the release and tag were deleted. The one thing that run could
not exercise is the `${{ inputs.plant_route_sha256 }}` substitution, which only Actions performs; a dispatch
of the whole workflow refuses a version the tree does not declare, so the substitution stays unproven until a
real publish run carries a plant. The fixture above substitutes the value the same way Actions would.
'''


def main(argv):
    if '--live' in argv:
        print(LIVE)
        return 0
    return run_fixture()


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
