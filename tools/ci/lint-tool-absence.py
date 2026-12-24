#!/usr/bin/env python3
"""Fail when a gate reads a count or a verdict out of a tool it never checked was there.

The shape, from Al-Mahdi's recorder on 10 Dec: the runner has no ffprobe and no ffmpeg, `|| true`
swallowed "command not found", the PNG count came out 0, and the gate printed "0 frames read out of N
bytes" - a measurement of nothing, dressed as a measurement of the recording. The kept mp4 was healthy
the whole time (h264, 1080x2220, 46 frames, 7.05s, moov at 0x1c). Nothing in the run said the tool was
missing, so the sentence it produced was about the app.

The rule, narrow on purpose:

  a line that runs an external tool whose failure is swallowed (`|| true`, `|| :`, `2>/dev/null`) and
  whose output is read as a count or a verdict (assigned to a variable, or piped into wc -l / grep -c)
  must be preceded, in the same file, by an assertion that the tool exists.

A file that asserts the tool earlier is not a finding - changing correct code to please a check is the
lesson we learned twice tonight. A line whose output nobody reads is not a finding either: `adb shell
am force-stop ... || true` swallows a failure nobody measures, which is a different (and acceptable)
thing.

A FINDING OUTSIDE THE DECLARED SCOPE IS INHERITED, NOT A REFUSAL. The rule in
pre-push-consistency.sh declares itself scoped to tools/ and .github/workflows/, but this script used to
scan the whole tree regardless - so two findings in cortex-android-src/gate/keyguard.sh:18 and
lucid-android-src/gate/device-gate.sh:857 refused every push in the fleet, whoever made it, for reds that
belong to two other lanes and that no lane passing through could fix. Measured 2026-12-24: 508 scripts
read, 2 findings, neither in the pushing commit's diff. A rule that refuses on somebody else's red is a
rule the next lane learns to bypass, so the findings are printed with their file, line and owning lane,
they are counted, and only the ones inside the scope decide the exit code.

Usage:
  python3 tools/ci/lint-tool-absence.py                          # whole tree; every finding decides
  python3 tools/ci/lint-tool-absence.py --scope tools/ .github/workflows/
                                                                 # findings outside the scope are INHERITED
  python3 tools/ci/lint-tool-absence.py --count                  # print the counts only, exit 0
  python3 tools/ci/lint-tool-absence.py --self-test              # prove the check still catches a planted case
"""
import glob
import os
import re
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))

# The tools a gate reads numbers out of. A list rather than "anything", because a lint that flags every
# command is a lint somebody switches off: these are the ones whose absence changes a verdict.
TOOLS = (
    'ffmpeg', 'ffprobe', 'magick', 'convert', 'identify', 'compare', 'adb', 'aapt', 'aapt2',
    'apksigner', 'jq', 'yq', 'gh', 'zip', 'unzip', 'java', 'keytool', 'sdkmanager', 'avdmanager',
    'strings', 'objdump', 'readelf', 'sqlite3', 'curl', 'node', 'python3', 'pdftotext', 'convert',
)
# require-binaries.sh installs a package and checks the binaries that package provides, so a call to it
# is an assertion for every binary in the group - the same mapping the script itself holds.
COMPANIONS = {
    'ffmpeg': ('ffmpeg', 'ffprobe'),
    'imagemagick': ('magick', 'convert', 'identify', 'compare'),
    'imagemagick6': ('convert', 'identify', 'compare'),
    'binutils': ('strings', 'objdump', 'readelf'),
}
SWALLOW = re.compile(r'\|\|\s*(true|:)\s*(;|$)|2>\s*/dev/null')
READ_AS_COUNT = re.compile(r'\|\s*(wc\s+-l|grep\s+-c)\b')
ASSIGN = re.compile(r'^\s*(?:local\s+|export\s+)?([A-Za-z_][A-Za-z0-9_]*)=')


def assertion(line, tool):
    """True when this line proves the tool exists. The first version of this read the tool's own name
    instead of the line, so every assertion looked absent and the self-test caught it at once."""
    if 'require-binaries' in line:
        return True
    return re.search(r'(command\s+-v\s+|which\s+|type\s+-p\s+|test\s+-x\s+|have\s+|need\s+)(["\']?)'
                     + re.escape(tool) + r'\b', line) is not None


def first_tool(line):
    """The external tool this line runs, if it runs one of ours."""
    s = line.strip()
    # Skip an assignment prefix, sudo, env, a timeout, and a leading subshell.
    s = re.sub(r'^\(*\s*', '', s)
    s = re.sub(r'^(local|export|declare)\s+', '', s)
    # VAR=$(tool ...) and VAR=$( tool ...): strip the assignment and the opening of the
    # substitution, never the rest of the line - a greedy \S* here ate the tool's own name and
    # reported its first argument instead, which is how the first run of this check found seven
    # 'identify' findings and no magick.
    s = re.sub(r'^[A-Za-z_][A-Za-z0-9_]*=', '', s)
    s = re.sub(r'^["\']?\$?\(\s*', '', s)
    s = re.sub(r'^["\']?', '', s)
    for prefix in ('sudo ', 'env ', 'time ', 'nohup '):
        if s.startswith(prefix):
            s = s[len(prefix):]
    s = re.sub(r'^timeout\s+\S+\s+', '', s)
    m = re.match(r'^["\']?([A-Za-z0-9_.-]+)', s)
    if not m:
        return None
    tok = os.path.basename(m.group(1))
    return tok if tok in TOOLS else None


def findings(paths):
    bad = []
    for path in paths:
        try:
            with open(path, encoding='utf-8', errors='replace') as fh:
                lines = fh.read().splitlines()
        except OSError:
            continue
        asserted = set()
        for i, line in enumerate(lines, 1):
            if line.lstrip().startswith('#'):
                continue
            if 'require-binaries' in line:
                for pkg, group in COMPANIONS.items():
                    if re.search(r'\b' + re.escape(pkg) + r'\b', line):
                        asserted.update(group)
            for t in TOOLS:
                if t not in asserted and re.search(r'\b' + re.escape(t) + r'\b', line) \
                        and assertion(line, t):
                    asserted.add(t)
            tool = first_tool(line)
            if tool is None or tool in asserted:
                continue
            if not SWALLOW.search(line):
                continue
            reads = bool(ASSIGN.match(line)) or bool(READ_AS_COUNT.search(line))
            if not reads:
                continue
            bad.append((path, i, tool, line.strip()))
    return bad


def targets(root=ROOT):
    paths = []
    for pat in ('tools/**/*.sh', '*-android-src/gate/*.sh', '.github/actions/**/*.sh',
                'tools/device/*.sh', 'tools/release/**/*.sh'):
        paths += glob.glob(os.path.join(root, pat), recursive=True)
    return sorted(set(p for p in paths if os.path.isfile(p)))


def _rel(path):
    return os.path.relpath(path, ROOT).replace(os.sep, '/')


def in_scope(rel, scopes):
    """True when the file sits under one of the declared scopes. No scopes means the whole tree, which is
    the old behaviour and stays available for a lane that wants the full list."""
    if not scopes:
        return True
    for scope in scopes:
        s = scope.strip().strip('/')
        if rel == s or rel.startswith(s + '/'):
            return True
    return False


def owner_of(rel):
    """The lane a path belongs to, for the line that tells a reader who can fix it. A finding nobody can
    attribute is a finding nobody fixes."""
    for marker in ('-android-src/', '-web/', '-desk-src/', '-console/', '-src/'):
        if marker in rel:
            return rel.split('/')[0]
    head = rel.split('/')[0]
    if head in ('.github',):
        return 'ci'
    if head == 'tools':
        return 'tools/ci'
    return head


def self_test():
    root = tempfile.mkdtemp(prefix='tool-absence-')
    d = os.path.join(root, 'gate')
    os.makedirs(d)

    def write(name, body):
        p = os.path.join(d, name)
        with open(p, 'w', encoding='utf-8') as fh:
            fh.write(body)
        return p

    caught = write('caught.sh', (
        '#!/usr/bin/env bash\n'
        'N=$(ffprobe -v error -show_entries format=nb_streams x.mp4 2>/dev/null | wc -l)\n'
        'echo "$N frames"\n'))
    asserted = write('asserted.sh', (
        '#!/usr/bin/env bash\n'
        'command -v ffprobe >/dev/null || { echo "FAIL: no ffprobe"; exit 1; }\n'
        'N=$(ffprobe -v error x.mp4 2>/dev/null | wc -l)\n'))
    unread = write('unread.sh', (
        '#!/usr/bin/env bash\n'
        'adb shell am force-stop com.x >/dev/null 2>&1 || true\n'
        'echo done\n'))
    required = write('required.sh', (
        '#!/usr/bin/env bash\n'
        'bash tools/ci/require-binaries.sh ffmpeg\n'
        'N=$(ffprobe x.mp4 2>/dev/null | wc -l)\n'))

    got = {_rel(p) if False else os.path.basename(p) for p, _, _, _ in findings(
        [caught, asserted, unread, required])}
    problems = []
    if 'caught.sh' not in got:
        problems.append('a count read out of an unasserted tool was not caught')
    if 'asserted.sh' in got:
        problems.append('a file that asserts the tool was flagged')
    if 'unread.sh' in got:
        problems.append('a swallowed failure nobody reads was flagged')
    if 'required.sh' in got:
        problems.append('a file that calls require-binaries was flagged')
    if problems:
        print('FAIL: the tool-absence check no longer works:')
        for p in problems:
            print('  ' + p)
        return 1
    # An out-of-scope finding is inherited: printed, counted, and not a refusal. Without this the rule
    # refused every push in the fleet for two reds in two other lanes' trees (measured 2026-12-24).
    if in_scope('tools/ci/x.sh', ['tools/', '.github/workflows/']) is not True:
        problems.append('a file inside the declared scope was not read as in scope')
    if in_scope('lucid-android-src/gate/device-gate.sh', ['tools/', '.github/workflows/']) is not False:
        problems.append('a file outside the declared scope was read as in scope')
    if owner_of('lucid-android-src/gate/device-gate.sh') != 'lucid-android-src':
        problems.append('an out-of-scope finding was not given its owning lane')
    if in_scope('tools/ci/x.sh', []) is not True:
        problems.append('no declared scope stopped reading as the whole tree')
    if problems:
        print('FAIL: the tool-absence check no longer works:')
        for p in problems:
            print('  ' + p)
        return 1
    print('PASS: the check still catches a count read out of a tool nobody asserted, and still ignores '
          'an asserted tool, a swallowed failure nobody reads, and a require-binaries call; a finding '
          'outside the declared scope is inherited with its lane and does not refuse')
    return 0


def main(argv):
    if '--self-test' in argv:
        return self_test()
    scopes = []
    if '--scope' in argv:
        i = argv.index('--scope') + 1
        while i < len(argv) and not argv[i].startswith('--'):
            scopes.append(argv[i])
            i += 1
    read = targets()
    bad = findings(read)
    mine = [f for f in bad if in_scope(_rel(f[0]), scopes)]
    inherited = [f for f in bad if not in_scope(_rel(f[0]), scopes)]
    by_tool = {}
    for path, n, tool, line in bad:
        by_tool.setdefault(tool, []).append((path, n, line))
    where = ' '.join(scopes) if scopes else 'the whole tree'
    print(f'tool-absence: {len(read)} script(s) read, {len(bad)} finding(s) in '
          f'{len({p for p, _, _, _ in bad})} file(s): {len(mine)} in scope ({where}), {len(inherited)} INHERITED')
    for tool in sorted(by_tool):
        print(f'  {tool}: {len(by_tool[tool])}')
    if '--count' in argv:
        return 0
    for path, n, tool, line in inherited:
        rel = _rel(path)
        print(f'  INHERITED  {rel}:{n}  {tool}  owner: {owner_of(rel)}  {line}')
    for path, n, tool, line in mine:
        print(f'  {_rel(path)}:{n}  {tool}  {line}')
    if mine:
        print('FAIL: a count or a verdict is read out of a tool this script never checked was there.')
        print('      Assert it first (command -v X, or tools/ci/require-binaries.sh X), or stop reading '
              'a number out of a call whose failure is swallowed.')
        return 1
    if inherited:
        print('INHERITED: the finding(s) above are outside the declared scope (%s) and belong to the lane '
              'named beside each one; they are counted here and do not refuse this push.' % where)
    print('PASS: every count or verdict in scope comes from a tool the script asserted first')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
