#!/usr/bin/env bash
# THE LEGS ARE CALLABLE, AND CALLING THEM DID NOT CHANGE THEM.
#
# Four desk workflows became reusable (workflow_call) so the release chain can call them instead of dispatching
# them. The risk in that change is not the block it adds; it is what it might quietly take away, and a leg that
# lost a step still runs and still goes green. So this checks three things and refuses on any of them:
#
#   1. each leg parses, and still has its dispatch trigger as well as its callable one;
#   2. the callable inputs are the dispatch inputs - same names, same types, same defaults, same required -
#      because a leg that means two things depending on how it was started is worse than one that cannot be
#      called at all;
#   3. the steps each job had are still there, by count, against a baseline recorded when the change was made.
#      A step added on purpose updates the baseline in the same commit; a step lost by accident has nothing to
#      hide behind.
#
# The caller is checked too: it may pass only inputs the leg declares, and its jobs must run in chain order,
# each needing the one before it.
set -uo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
pass=0; fail=0
ok() { echo "  ok   $1"; pass=$((pass+1)); }
no() { echo "  FAIL $1"; fail=$((fail+1)); }

python3 - "$repo" <<'PY'
import sys, yaml, os, json
repo = sys.argv[1]

# A DOCUMENT WITH A REPEATED KEY IS NOT A DOCUMENT GITHUB WILL RUN, and the plain safe loader does not say so: it
# keeps the last duplicate and hands back a mapping that looks perfect. Measured 2027-01-01 on 5f99d320, the commit
# that made the legs callable: it put a bare "workflow_call:" immediately above the real block in all four legs, so
# every run of them scheduled zero jobs - and this file, written to prove the legs were still callable, reported
# "parses with workflow_dispatch and workflow_call" for all four. The check asked "does this parse?" when the
# question is "will GitHub run this?". So the loader refuses a repeated key instead of quietly keeping one.
class StrictLoader(yaml.SafeLoader):
    pass

def _mapping_without_repeats(loader, node, deep=False):
    seen = {}
    for key_node, _value_node in node.value:
        key = loader.construct_object(key_node, deep=deep)
        try:
            repeat = key in seen
        except TypeError:          # an unhashable key is a different refusal, made by the mapping itself
            continue
        if repeat:
            raise yaml.constructor.ConstructorError(
                "while constructing a mapping", node.start_mark,
                "a key repeats: %r at line %d (first at line %d). GitHub keeps the last one and refuses the "
                "file, so a workflow with a repeated key schedules no jobs at all"
                % (key, key_node.start_mark.line + 1, seen[key] + 1),
                key_node.start_mark)
        seen[key] = key_node.start_mark.line
    return yaml.SafeLoader.construct_mapping(loader, node, deep=deep)

StrictLoader.add_constructor(yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG, _mapping_without_repeats)

def load(path):
    with open(path) as fh:
        return yaml.load(fh, Loader=StrictLoader)
fails = []
def ok(m): print("  ok   %s" % m)
def bad(m): print("  FAIL %s" % m); fails.append(m)

LEGS = {
  # Baseline re-read on 2027-01-01 at b8f32bd, after the lane's own changes to these two legs landed
  # (the unblock step in 584's publish job, and the two the mac leg gained with it). The point of the number is
  # that a step cannot disappear quietly; a step added on purpose updates this line in the same commit.
  # build 26 -> 27 on 2027-01-02: 4ed8c9ef7 added the build step "Take the page from the payload, so all three
  # containers carry the same web" on purpose and did not carry this number with it, so this lane went red on a
  # number and stayed red - which is how the true finding it printed at 12:09Z on 497956d00 went unread. A step
  # added on purpose updates this line in the same commit; the sentence above is what happens when it does not.
  'cortex-desk-584':      {'web': 5, 'build': 27, 'evidence': 4, 'publish': 10},
  'cortex-desk-linux':    {'linux': 13},
  'cortex-desk-mac':      {'mac': 17},
  'cortex-desk-publish':  {'gate': 9},
}
CALLER = '.github/workflows/release-chain.yml'

docs = {}
for f, baseline in LEGS.items():
    p = os.path.join(repo, '.github/workflows/%s.yml' % f)
    try:
        d = load(p)
    except Exception as e:
        bad("%s does not parse: %s" % (f, e)); continue
    on = d.get(True) or d.get('on')
    docs[f] = (d, on)
    if set(on.keys()) != {'workflow_dispatch', 'workflow_call'}:
        bad("%s triggers are %s, not dispatch plus call" % (f, sorted(on.keys()))); continue
    ok("%s parses with workflow_dispatch and workflow_call" % f)

    disp = on['workflow_dispatch'].get('inputs') or {}
    call = on['workflow_call'].get('inputs') or {}
    missing = sorted(set(disp) - set(call))
    extra = sorted(set(call) - set(disp))
    if missing: bad("%s: callable inputs are missing %s" % (f, missing))
    if extra: bad("%s: callable inputs declare %s, which no dispatch has" % (f, extra))
    for name, spec in disp.items():
        if name not in call: continue
        c = call[name]
        dt = spec.get('type', 'string'); ct = c.get('type', 'string')
        if dt != ct: bad("%s.%s is %s on dispatch and %s on call" % (f, name, dt, ct))
        def norm(v, t):
            # a required input with no default parses as None; on a string input that means empty, and a
            # boolean default of None is not a thing anyone means
            return (False if t == 'boolean' else '') if v is None else v
        if norm(spec.get('default'), dt) != norm(c.get('default'), ct):
            bad("%s.%s defaults differ: dispatch %r, call %r" % (f, name, spec.get('default'), c.get('default')))
        if bool(spec.get('required')) != bool(c.get('required')):
            bad("%s.%s required differs: dispatch %r, call %r" % (f, name, spec.get('required'), c.get('required')))
    if not (missing or extra):
        ok("%s: %d inputs match dispatch name for name, type for type" % (f, len(disp)))

    got = {j: (len(v.get('steps') or []) if 'steps' in v else 'uses') for j, v in d['jobs'].items()}
    if got != baseline:
        bad("%s jobs/steps changed: baseline %s, now %s" % (f, baseline, got))
    else:
        ok("%s: every job still has the steps it had (%s)" % (f, ", ".join("%s %s" % (k, v) for k, v in got.items())))

# The caller: only declared inputs, and the chain order.
cp = os.path.join(repo, CALLER)
if not os.path.exists(cp):
    bad("%s is missing" % CALLER)
else:
    c = load(cp)
    jobs = c['jobs']
    uses = {j: v['uses'].split('/')[-1].replace('.yml', '') for j, v in jobs.items() if 'uses' in v}
    # release-payload.yml was already callable before this change, so it is allowed by name - and only it.
    for j, leg in uses.items():
        if leg == 'release-payload':
            rp = load(os.path.join(repo, '.github/workflows/release-payload.yml'))
            ron = rp.get(True) or rp.get('on')
            if 'workflow_call' not in ron:
                bad("%s calls release-payload, which does not accept workflow_call" % j); continue
            unknown = sorted(set(jobs[j].get('with') or {}) - set(ron['workflow_call'].get('inputs') or {}))
            if unknown: bad("%s passes %s to release-payload, which does not declare it" % (j, unknown))
            continue
        if leg not in docs:
            bad("%s calls %s, which is neither one of the four legs nor a workflow known to be callable" % (j, leg)); continue
        if 'workflow_call' not in docs[leg][1]:
            bad("%s calls %s, which does not accept workflow_call" % (j, leg)); continue
        declared = set((docs[leg][1]['workflow_call'].get('inputs') or {}))
        passed = set((jobs[j].get('with') or {}))
        unknown = sorted(passed - declared)
        if unknown: bad("%s passes %s to %s, which does not declare it" % (j, unknown, leg))
        if jobs[j].get('secrets') != 'inherit':
            bad("%s calls %s without secrets: inherit, so RELEASE_TOKEN is not there" % (j, leg))
    if not any(k.startswith('FAIL') for k in fails):
        ok("the caller passes only declared inputs, with secrets inherited")

    order = ['windows', 'linux', 'mac', 'publish']
    idx = {j: i for i, j in enumerate(order) if j in jobs}
    for a, b in zip(order, order[1:]):
        if b not in jobs: continue
        needs = jobs[b].get('needs') or []
        needs = [needs] if isinstance(needs, str) else needs
        if a not in needs:
            bad("%s does not need %s, so the chain is not a chain" % (b, a))
    if all((jobs[b].get('needs') and a in ([jobs[b]['needs']] if isinstance(jobs[b]['needs'], str) else jobs[b]['needs'])) for a, b in zip(order, order[1:]) if b in jobs):
        ok("the caller runs %s in that order, each needing the one before it" % " -> ".join(j for j in order if j in jobs))
    if 'site' in uses:
        bad("the caller calls cortex-web-deploy.yml, which is not callable")

sys.exit(1 if fails else 0)
PY
rc=$?
[ "$rc" -eq 0 ] && echo "the legs are callable and unchanged" || echo "the callable change is not proved"
exit "$rc"
