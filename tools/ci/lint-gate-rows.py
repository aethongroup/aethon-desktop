#!/usr/bin/env python3
"""Fail when a gate row can be wrong in the two ways that cost us three rows in two days.

Both come from the same night's failures, and both are about WHERE and HOW OFTEN a row looks:

  1. A bare exit in a gate that has a verdict function. ORION's gate has verdict_fail() precisely so
     every failure passes one place that asks the ANR question and captures the window first. 45 rows
     still call `exit 1` directly, so a failure there skips the capture. The trap on EXIT is a backstop,
     not a licence: a backstop cannot print the row's own name, and the count can only go down.

  2. A row that reads once and calls it the state. The back row judged a stale process id, the landscape
     row judged a 412 taken mid configuration-change, and the ANR guard was placed where a failing row
     before it meant it never ran at all. So: a probe read once inside a function that can emit a verdict
     is a finding, and so is a process/window check that sits after the first line that can end the run -
     a check placed after the exit it was meant to catch is not a check.

  3. A function called before it is defined. Bash resolves a name when the line runs, not when the
     file is read, so a guard defined below its first caller does not exist at the moment the caller
     needs it: run 48930021133 died three times on "run.sh: line 65: subject_check: command not
     found", and three more calls in the same file had the same shape - a missing-APK row that would
     have said "command not found" instead of its own sentence, and the ANR capture calling two
     helpers defined below it. The rule is textual and deliberately conservative: a call whose line
     precedes the definition is reported, because at that moment the name may not exist.

Usage:
  python3 tools/ci/lint-gate-rows.py              # report, exit 1 on findings
  python3 tools/ci/lint-gate-rows.py --count      # counts only, exit 0
  python3 tools/ci/lint-gate-rows.py --self-test  # prove the check still catches planted cases
"""
import glob
import os
import re
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import findings  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))

# Set while a self-test runs: a planted line must not read as a finding.
SELFTEST = False

FUNC = re.compile(r'^([A-Za-z_][A-Za-z0-9_]*)\s*\(\)\s*\{?')
EXIT = re.compile(r'^\s*exit\s+([0-9]+)\s*$')
VERDICT_FUNCS = ('verdict_fail', 'verdict_pass', 'verdict_could_not_run', 'verdict_nm')
# A read of the device's or the screen's state - the things that change under a row's feet.
PROBE = re.compile(r'\b(dumpsys|wm size|wm density|mCurrentFocus|lastanr|pidof|identify|screencap|'
                   r'layout_line|getprop)\b')
READ = re.compile(r'^\s*(?:local\s+|export\s+)?([A-Za-z_][A-Za-z0-9_]*)=\$\((.*)$')
VERDICT_LINE = re.compile(r'\b(verdict_fail|fail|exit\s+1)\b')
RUN_ENDER = re.compile(r'^\s*(exit\s+[1-9]|verdict_fail\b|\w*fail\w*\s+")')
LATE_CHECK = re.compile(r'\b(lastanr|Application Not Responding|mCurrentFocus)\b')


def targets(root=ROOT):
    out = []
    for pat in ('*-src/gate/*.sh', 'tools/release/gate/*.sh', 'tools/smoke/*.sh'):
        out.extend(glob.glob(os.path.join(root, pat)))
    return sorted(p for p in out if os.path.isfile(p))


def late_checks(lines, funcs):
    """Top-level calls to a function that inspects the process/window state, where an earlier top-level
    call can end the run first. A check function that the verdict path itself calls is never late."""
    bodies, order, top = {}, [], []
    cur = None
    for i, line in enumerate(lines, 1):
        m = FUNC.match(line)
        if m:
            cur = m.group(1)
            bodies.setdefault(cur, [])
            inline = re.sub(r'^[A-Za-z_][A-Za-z0-9_]*\s*\(\)\s*\{?\s*', '', line)
            inline = re.sub(r'\s*\}\s*$', '', inline).strip()
            if inline:
                bodies[cur].append(inline)
            continue
        if line.lstrip().startswith('#') or not line.strip():
            continue
        if not line[:1].isspace():
            tok = re.match(r'^([A-Za-z_][A-Za-z0-9_]*)', line.strip())
            if tok and tok.group(1) in funcs:
                top.append((i, tok.group(1)))
                cur = None
            continue
        if cur:
            bodies[cur].append(line)
    def ends(name, seen=None):
        seen = seen or set()
        if name in seen:
            return False
        seen.add(name)
        for line in bodies.get(name, []):
            if RUN_ENDER.match(line.strip().rstrip(';').strip()) or 'verdict_fail' in line:
                return True
            called = re.match(r'^\s*([A-Za-z_][A-Za-z0-9_]*)', line)
            if called and called.group(1) in funcs and ends(called.group(1), seen):
                return True
        return False
    called_from_verdict = set()
    for name in funcs:
        if name in VERDICT_FUNCS or name.startswith('verdict_'):
            for line in bodies.get(name, []):
                called = re.match(r'^\s*([A-Za-z_][A-Za-z0-9_]*)', line)
                if called:
                    called_from_verdict.add(called.group(1))
    out, seen_ender = [], False
    for i, fn in top:
        if seen_ender and any(LATE_CHECK.search(l) for l in bodies.get(fn, [])) \
                and fn not in called_from_verdict:
            out.append((i, fn))
        if ends(fn):
            seen_ender = True
    return out


def code_lines(lines):
    """Each line with quoted text, comments and heredoc bodies removed.

    Quotes are tracked across lines on purpose: eon-android-src/gate/perms-test.sh passes a whole XML
    document as one single-quoted argument, and a per-line stripper read "&#39;t allow" as a call to a
    one-letter function. A heredoc body is data for the same reason.
    """
    out, q, heredoc = [], None, None
    for line in lines:
        if heredoc is not None:
            out.append('')
            if line.strip() == heredoc:
                heredoc = None
            continue
        code, i = [], 0
        while i < len(line):
            c = line[i]
            if q:
                if c == q:
                    q = None
                code.append(' ')
            elif c in "'\"":
                q = c
                code.append(' ')
            elif c == '#' and (i == 0 or line[i - 1] in ' \t'):
                break
            else:
                code.append(c)
            i += 1
        out.append(''.join(code))
        m = re.search(r'<<-?\s*["\']?([A-Za-z_][A-Za-z0-9_]*)["\']?', line)
        if m and not q:
            heredoc = m.group(1)
    return out


def fn_order_findings(lines):
    """(line, name, defined_at) for every function that can be called before it is defined.

    Bash resolves a name when the line runs, not when the file is read. Two things decide whether a
    call above the definition is a defect:

    - a call at the top level runs as the file is read, so any call above the definition is one;
    - a call inside another function runs when THAT function runs, so it is only a defect when the
      enclosing function itself is first called above the definition.

    Without the second half the rule flags a helper that is defined just below its only caller's
    definition and invoked long afterwards - lucid's control-gate.sh calls panel_text() at line 250
    inside scroll_panel_to_bottom(), which is first invoked at 716 against a definition at 263. That
    is a gate failing a good build, which is worse than no gate, so the enclosing call is resolved.
    """
    defs = {}
    for i, line in enumerate(lines, 1):
        m = FUNC.match(line)
        if m and m.group(1) not in defs:
            defs[m.group(1)] = i
    body = []
    for i, code in enumerate(code_lines(lines), 1):
        s = code.strip()
        body.append((i, '' if s.startswith('#') else code))

    # Where each function's body ends: the first line at column 0 that is a closing brace.
    ends = {}
    for name, start_line in defs.items():
        for i in range(start_line + 1, len(lines) + 1):
            if lines[i - 1].startswith('}'):
                ends[name] = i
                break
        else:
            ends[name] = len(lines)

    def enclosing(line_no):
        best = None
        for name, start_line in defs.items():
            if start_line < line_no <= ends.get(name, 0):
                if best is None or start_line > defs[best]:
                    best = name
        return best

    def command_hits(name, limit=None):
        pat = re.compile(r'(?<![A-Za-z0-9_.-])' + re.escape(name) + r'(?![A-Za-z0-9_])')
        hits = []
        for i, s in body:
            if not s or i == defs.get(name) or (limit is not None and i >= limit):
                continue
            for m in pat.finditer(s):
                pre = s[:m.start()].rstrip()
                if pre == '' or pre.endswith(('$(', '(', '|', ';', '&', '!', '{', '`')) \
                        or pre.endswith(('then', 'do', 'else')):
                    hits.append(i)
                    break
        return hits

    first_use = {name: (command_hits(name)[0] if command_hits(name) else None) for name in defs}
    out = []
    for name, defined in defs.items():
        before = command_hits(name, limit=defined)
        if not before:
            continue
        call_at = before[0]
        holder = enclosing(call_at)
        if holder is not None:
            holder_first = first_use.get(holder)
            # The enclosing function runs for the first time below the definition: the name exists
            # by then, so this call cannot fail on it.
            if holder_first is None or holder_first >= defined:
                continue
        out.append((call_at, name, defined))
    return out


def gate_rows_findings(paths):
    bad = []
    for path in paths:
        try:
            lines = open(path, encoding='utf-8', errors='replace').read().splitlines()
        except OSError:
            continue
        funcs = set()
        for line in lines:
            m = FUNC.match(line)
            if m:
                funcs.add(m.group(1))
        has_verdict = any(f in funcs for f in VERDICT_FUNCS) or any(f.startswith('verdict_') for f in funcs)
        cur = None
        reads = {}          # (function, probe-word) -> [line numbers]
        verdict_at = {}     # function -> first line that can end the run
        late = []           # (line, enclosing function, text)
        first_ender = None
        for i, line in enumerate(lines, 1):
            m = FUNC.match(line)
            is_def = bool(m)
            if m:
                cur = m.group(1)
            if line.lstrip().startswith('#'):
                continue
            # A one-line definition (`row_a() { exit 1; }`) is both a definition and a row: strip the
            # definition prefix and the closing brace, keep the body, and judge the body.
            body = re.sub(r'^[A-Za-z_][A-Za-z0-9_]*\s*\(\)\s*\{?\s*', '', line)
            body = re.sub(r'\s*\}\s*$', '', body).strip().rstrip(';').strip()
            in_verdict_fn = bool(cur) and (cur in VERDICT_FUNCS or cur.startswith('verdict_'))
            if EXIT.match(body) and has_verdict and cur and not in_verdict_fn:
                bad.append((path, i, 'bare-exit',
                            'in %s(): `%s` skips the verdict function, so no row-level capture and no '
                            'ANR question' % (cur, body)))
            r = READ.match(line)
            if r and PROBE.search(r.group(2)):
                for w in ('dumpsys', 'wm size', 'lastanr', 'pidof', 'identify', 'screencap', 'layout_line'):
                    if w in r.group(2):
                        reads.setdefault((cur, w), []).append(i)
            if VERDICT_LINE.search(line) and cur and cur not in verdict_at:
                verdict_at[cur] = i
            if not (is_def and in_verdict_fn) and first_ender is None and RUN_ENDER.match(body):
                first_ender = i
        verdict_lines = {}
        cur = None
        for i, line in enumerate(lines, 1):
            m = FUNC.match(line)
            if m:
                cur = m.group(1)
            if VERDICT_LINE.search(line) and cur:
                verdict_lines.setdefault(cur, []).append(line)
        for (fn, w), where in reads.items():
            feeds = [v for v in verdict_lines.get(fn, []) if re.search(r'\b[A-Za-z_][A-Za-z0-9_]*\b', v)]
            if fn in verdict_at and len(where) == 1 and feeds:
                bad.append((path, where[0], 'one-sample',
                            'in %s(): %s is read once (line %d) and the row can still emit a verdict - '
                            'the agreement that counts is the last two readings, not the first'
                            % (fn, w, where[0])))
        # A process/window check is only a real "placed where it cannot fire" defect if the run reaches it
        # late in the file's own call order. Textual order is not enough: a check defined at the bottom and
        # called from the verdict function runs on every failure, which is exactly right - ORION's ANR
        # capture is that shape. So the question is asked of the top-level call sequence.
        for line_no, fn in late_checks(lines, funcs):
            bad.append((path, line_no, 'late-check',
                        '%s() checks the process/window state but is called after a row that can already '
                        'end the run, so on that path it never runs - move it into the verdict path' % fn))
        for line_no, fn, defined in fn_order_findings(lines):
            bad.append((path, line_no, 'defined-late',
                        '%s() is called at line %d and defined at line %d, so at that moment the name '
                        'does not exist and the row dies with "command not found" - move the definition '
                        'above every row that can call it' % (fn, line_no, defined)))
    return bad


def self_test():
    global SELFTEST
    SELFTEST = True
    cases = {
        'bare exit in a verdict gate': ('''#!/bin/bash
verdict_fail() { echo "FAIL: $*"; exit 1; }
row_a() { exit 1; }
''', 'bare-exit'),
        'exit inside the verdict function itself': ('''#!/bin/bash
verdict_fail() { echo "FAIL: $*"; exit 1; }
row_a() { verdict_fail "x"; }
''', None),
        'one sample decides': ('''#!/bin/bash
verdict_fail() { echo "FAIL: $*"; exit 1; }
row_layout() {
  W=$(adb shell dumpsys window | grep -o 'w=[0-9]*')
  [ "$W" = "412" ] && verdict_fail "portrait"
}
''', 'one-sample'),
        'two samples agree': ('''#!/bin/bash
verdict_fail() { echo "FAIL: $*"; exit 1; }
row_layout() {
  A=$(adb shell dumpsys window | grep -o 'w=[0-9]*')
  sleep 2
  B=$(adb shell dumpsys window | grep -o 'w=[0-9]*')
  [ "$A" = "$B" ] || verdict_fail "wobble"
}
''', None),
        'a check after the exit it guards': ('''#!/bin/bash
verdict_fail() { echo "FAIL: $*"; exit 1; }
row_a() { verdict_fail "layout"; }
row_b() { adb shell dumpsys activity lastanr; }
row_a
row_b
''', 'late-check'),
        'the check before the exit': ('''#!/bin/bash
verdict_fail() { echo "FAIL: $*"; exit 1; }
row_b() { adb shell dumpsys activity lastanr; }
row_a() { verdict_fail "layout"; }
row_b
row_a
''', None),
        'a guard defined below its first caller': ('''#!/bin/bash
wait_layout() {
  subject_check "the layout wait" soft
  layout_line
}
layout_line() { adb logcat -d; }
wait_layout
subject_check() { adb shell pidof com.aethon.orion; }
''', 'defined-late'),
        'the same guard defined above its caller': ('''#!/bin/bash
subject_check() { adb shell pidof com.aethon.orion; }
layout_line() { adb logcat -d; }
wait_layout() {
  subject_check "the layout wait" soft
  layout_line
}
wait_layout
''', None),
        'a top-level row that names a verdict function defined below it': ('''#!/bin/bash
test -n "$APK" || verdict_fail "no APK"
verdict_fail() { echo "FAIL: $*"; exit 1; }
''', 'defined-late'),
        'a helper whose only caller runs after the definition': ('''#!/bin/bash
scroll_panel() {
  cur=$(panel_text "$1")
}
panel_text() { sed -n 1p "$1"; }
scroll_panel 8
''', None),
        'a continuation line of a quoted document is still data': ('''#!/bin/bash
xml() { cat > "$1"; }
xml notif.xml '  <node text="Don&#39;t allow" bounds="[100,1400][500,1500]" />
t allow
'
t() { echo tick; }
t
''', None),
        'a name that only appears inside a string is not a call': ('''#!/bin/bash
row_a() { echo "verdict_fail would go here"; }
verdict_fail() { echo "FAIL: $*"; exit 1; }
row_a
''', None),
    }
    ok = 0
    for name, (body, want) in cases.items():
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, 'gate.sh')
            open(p, 'w').write(body)
            got = {f[2] for f in gate_rows_findings([p])}
        if want is None:
            good = not got
        else:
            good = want in got
        print(('  ok   ' if good else '  FAIL ') + name + ('' if good else ' (got %s)' % sorted(got)))
        ok += good
    print('gate-rows self-test: %d of %d planted cases behave' % (ok, len(cases)))

    # The frozen list, both directions: an entry that matches is exempt, and an entry that matches
    # nothing is reported. Without these, the only exemption this check has was never exercised.
    import json
    frozen_ok = 0
    with tempfile.TemporaryDirectory() as d:
        gate = os.path.join(d, 'gate.sh')
        open(gate, 'w').write('#!/bin/bash\nverdict_fail() { echo "FAIL: $*"; exit 1; }\n'
                              'row_a() { exit 1; }\n')
        bad_rows = gate_rows_findings([gate])
        global ROOT
        keep, ROOT = ROOT, d
        try:
            matching = os.path.join(d, 'frozen.json')
            entries = sorted({key(p, k, bad_text(p, k, i, t, bad_rows)) for p, i, k, t in bad_rows})
            open(matching, 'w').write(json.dumps({'why': 'planted', 'entries': entries}))
            rc_match = judge_frozen(bad_rows, matching)
            stale = os.path.join(d, 'stale.json')
            open(stale, 'w').write(json.dumps({'why': 'planted', 'entries': entries + ['nowhere.sh|bare-exit|gone']}))
            rc_stale = judge_frozen(bad_rows, stale)
        finally:
            ROOT = keep
    if rc_match == 0:
        frozen_ok += 1
        print('  ok   a frozen row is exempt, and the pass says it is debt rather than a clean bill')
    else:
        print('  FAIL a frozen row was still reported as new')
    if rc_stale == 1:
        frozen_ok += 1
        print('  ok   a frozen entry that matches nothing is reported as stale')
    else:
        print('  FAIL a stale frozen entry was not reported, so the list could only ever grow')
    ok += frozen_ok
    total = len(cases) + 2
    print('gate-rows self-test: %d of %d planted cases behave' % (ok, total))
    return 0 if ok == total else 1


FROZEN = os.path.join(HERE, 'gate-rows-frozen.json')


def bad_text(path, kind, line_no, msg, bad):
    return msg


def key(path, kind, text):
    # The identity of a wrong row is its file, its kind and what it does - not the line number, which
    # moves whenever anything above it is edited. Digits are stripped for that reason: "read once (line
    # 171)" and "(line 200)" are the same row in the same function.
    return '%s|%s|%s' % (os.path.relpath(path, ROOT), kind, re.sub(r'\d+', 'N', text.strip()))


def load_frozen(path=None):
    import json
    try:
        return json.load(open(path or FROZEN))
    except (OSError, ValueError):
        return {'why': '', 'entries': []}


def judge_frozen(bad, path=None):
    """The frozen list, which is this check's only exemption. Returns the exit code.

    It had no test at all until 10 December: the self-test planted shapes and checked that each was
    caught, and nothing proved that a frozen entry is actually exempt or that a stale one is reported.
    An exemption nobody holds is a place where a future finding disappears quietly.
    """
    frozen = set(load_frozen(path)['entries'])
    now = {key(p, k, t) for p, i, k, t in bad}
    new = now - frozen
    stale = frozen - now
    for path_, i, kind, msg in bad:
        k = key(path_, kind, bad_text(path_, kind, i, msg, bad))
        rel = os.path.relpath(path_, ROOT)
        if k in new:
            findings.emit(rel, i, '%s  %s' % (kind, msg))
        else:
            # Frozen debt is printed as debt, not as a finding. Until 11 December these rows went out in
            # the finding shape while the gate exited 0 - 61 of them on every run - so the output and the
            # verdict disagreed, gate-vs-base would have read 61 findings as pre-existing if this gate ever
            # went red, and tools/ci/lint-finding-shape.py could not tell a debt row from a real one. A
            # line that is not a finding does not need a reader to know which kind it is.
            print('  debt %s:%d  %s  %s' % (rel, i, kind, msg))
    for s_ in sorted(stale):
        # A self-test provokes this line on purpose; marked so it cannot be read as a finding in a build log.
        print(('PASS/planted: ' if SELFTEST else '') + '  stale frozen entry, no longer matches anything - delete it: %s' % s_)
    if new or stale:
        print(('PASS/planted: ' if SELFTEST else '') + 'FAIL: %d new finding(s), %d stale frozen entr(ies). The frozen list may only shrink; a new row '
              'that can be wrong about what it checks fails the build.' % (len(new), len(stale)))
        return 1
    print('PASS: %d finding(s) in %d file(s) are frozen and named as debt - %d bare exit(s) in a verdict gate, '
          '%d single-sample reading(s), %d process check(s) placed after a row that can end the run. The list '
          'may only shrink; a green here does NOT mean every row reads twice or that every exit passes the '
          'verdict function.' % (
              len(bad), len({b[0] for b in bad}),
              sum(1 for b in bad if b[2] == 'bare-exit'),
              sum(1 for b in bad if b[2] == 'one-sample'),
              sum(1 for b in bad if b[2] == 'late-check')))
    return 0


def main(argv):
    if '--self-test' in argv:
        return self_test()
    bad = gate_rows_findings(targets())
    if '--freeze' in argv:
        import json
        entries = sorted({key(p, k, bad_text(p, k, i, t, bad)) for p, i, k, t in bad})
        frozen = {'why': 'Frozen on 2026-12-10 when the check landed. The list may only shrink: a row that is '
                         'fixed must come off it, and a new one fails the build. Every entry is a row that can '
                         'still be wrong about the thing it checks - this file is the debt, not a clean bill.',
                  'entries': entries}
        open(FROZEN, 'w').write(json.dumps(frozen, indent=1) + '\n')
        print('froze %d finding(s) into %s' % (len(entries), os.path.relpath(FROZEN, ROOT)))
        return 0
    if '--count' in argv:
        print('gate-rows: %d finding(s) in %d file(s)' % (len(bad), len({b[0] for b in bad})))
        return 0
    return judge_frozen(bad)


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
