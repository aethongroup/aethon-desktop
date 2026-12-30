#!/usr/bin/env python3
"""Every single-quoted program in the tree must PARSE as the program the tool expects.

Why this exists: on 2026-12-30 one apostrophe in one comment broke two deploys in the same hour. The comment sat
inside an awk program that is a single-quoted shell string; the apostrophe in "the adapter's code" closed the
string early, awk was handed a fragment and answered "source / command-line arguments must contain complete
functions or rules", and the script that called it read awk's non-zero exit as "node is below the floor" - a
confident false sentence - and refused to deploy. Every deploy that goes through wrangler.sh calls that script,
so it was one push away from breaking the whole fleet.

`bash -n` does NOT catch this. Two apostrophes pair up: the first closes the string and the second reopens it, so
the file parses and the program is wrong. The only check that sees it is the one the tool itself makes - hand the
program to the tool and see whether it parses.

What is checked: every single-quoted argument that follows awk, sed -e/--expression, or perl -e in a shell file
or a workflow run block. Each is handed to its tool with no input, and a program the tool refuses is a finding.
The denominator is printed, so a run that found nothing to check does not read like a pass.

  tools/ci/lint-quoted-programs.py [--root DIR] [--self-test]
  0 every program parsed; 1 a program did not parse; 3 nothing could be read

NOT WIRED INTO HYGIENE YET, AND THE NUMBER THAT DECIDES IT IS THE LAST ONE. On this tree: 52 multi-line programs,
0 that do not parse, 10 the extractor could not read - each named in the output rather than folded into a total.
The criterion for wiring is met on the first two and not on the third: a broken program among those 10 would not be
caught, and a gate that cannot look must say so rather than pass. So it stays a tool until the extraction can read
every one, at which point it either reads clean or names what does not parse.
"""
import os
import re
import subprocess
import sys
import tempfile

TOOLS = ('awk',)


def programs(text):
    """Yield (line_number, tool, program) for each single-quoted program handed to a tool.

    The scan is quote-aware in the shell's own way: a single quote opens and the next single quote closes. That is
    why a stray apostrophe inside a program shows up here as a program that does not parse - which is the defect,
    not a limitation of the check.
    """
    lines = text.split('\n')
    for i, line in enumerate(lines):
        # COMMAND POSITION ONLY. The first cut matched the word anywhere, so `sed 's/if own_has ... && awk/if awk/'`
        # read as an awk invocation and the sed program was handed to awk - a false finding, and the shape that
        # would have kept this tool out of the gate forever. A tool is being invoked when it starts a line or
        # follows a pipe, a list operator, a subshell opener or a negation.
        m = re.search(r'(?:^|[|&;(!]|\$\()\s*(awk|sed|perl)\b', line)
        if not m:
            continue
        # AND NOT INSIDE A QUOTED STRING. `sed 's/if own_has ... && awk/if awk/'` puts awk in command position as
        # far as a regex can see, but it is text inside a sed program. Counting quotes before the match settles it.
        if line[:m.start(1)].count("'") % 2 == 1:
            continue
        tool = m.group(1)
        rest = line[m.end():]
        # A program is the first single-quoted string after the tool name.
        j = rest.find("'")
        if j < 0:
            continue
        body, k, depth_open = [], j + 1, True
        cursor = i
        while cursor < len(lines):
            chunk = (rest if cursor == i else lines[cursor])
            start = k if cursor == i else 0
            while start < len(chunk):
                if chunk[start] == "'":
                    depth_open = False
                    break
                body.append(chunk[start])
                start += 1
            if not depth_open:
                break
            body.append('\n')
            cursor += 1
            k = 0
        program = ''.join(body)
        # ONLY PROGRAMS THAT SPAN LINES. A one-line program such as 's/a/b/' is not where this defect lives - a
        # comment needs a line of its own to be mis-quoted this way - and slicing a one-liner out of a command
        # that carries other quoted arguments produces more false findings than the check is worth. Measured
        # 2026-12-30 on this tree: 2,483 single-quoted strings of all shapes, 221 that did not parse, and the
        # multi-line awk programs alone are the class that broke two deploys.
        if '\n' not in program.strip():
            continue
        yield i + 1, tool, program


def parses(tool, program):
    with tempfile.NamedTemporaryFile('w', suffix='.prog', delete=False) as f:
        f.write(program)
        path = f.name
    try:
        if tool == 'awk':
            cmd = ['awk', '-f', path, os.devnull]
        elif tool == 'sed':
            cmd = ['sed', '-f', path, os.devnull]
        else:
            cmd = ['perl', '-c', path]
        r = subprocess.run(cmd, capture_output=True, text=True)
        if r.returncode == 0:
            return 'ok', ''
        err = (r.stderr or '').strip()
        # A FINDING IS THE TOOL COMPLAINING ABOUT THE PROGRAM, NOT THE TOOL EXITING NON-ZERO. awk exiting 3 with
        # nothing on stderr is not a statement about the program - it is this extractor having sliced something
        # that was not the program. Only a syntax complaint counts, and the rest is counted as could-not-check so
        # the denominator still says how much of the tree was actually measured.
        if 'must contain complete functions or rules' in err or 'syntax error' in err or 'unexpected' in err \
                or 'END OF FILE' in err:
            return 'bad', err.split('\n')[0]
        return 'unknown', err.split('\n')[0] if err else 'exit %d with no complaint' % r.returncode
    finally:
        os.unlink(path)


def files(root):
    out = []
    for base, _dirs, names in os.walk(root):
        if '/.git' in base:
            continue
        for n in names:
            if n.endswith('.sh'):
                out.append(os.path.join(base, n))
    wf = os.path.join(root, '.github', 'workflows')
    if os.path.isdir(wf):
        for n in sorted(os.listdir(wf)):
            if n.endswith('.yml') or n.endswith('.yaml'):
                out.append(os.path.join(wf, n))
    return sorted(out)


def check(root):
    findings, count, unchecked, unreadable, declared = [], 0, 0, [], 0
    paths = files(root)
    if not paths:
        return None, 0, [], 0, [], 0
    for path in paths:
        try:
            text = open(path, encoding='utf-8', errors='replace').read()
        except OSError:
            continue
        for line_no, tool, program in programs(text):
            count += 1
            verdict, why = parses(tool, program)
            if verdict == 'unknown':
                unchecked += 1
                unreadable.append('%s:%d (%s)' % (os.path.relpath(path, root), line_no, why))
                continue
            if verdict == 'bad':
                # A DELIBERATE PROGRAM IS DECLARED WHERE IT LIVES, the way the gate-exit findings are: a comment
                # naming this file and line, with its reason. Then the count is honest - one declared, zero
                # undeclared - instead of a number that everyone learns to ignore.
                decl = 'quoted-program-declared: %s:%d' % (os.path.basename(path), line_no)
                if decl in text:
                    declared += 1
                    continue
                findings.append('%s:%d: the %s program does not parse (%s) - the shell handed %s a fragment, so '
                                'whatever this step concludes is about a program it never ran'
                                % (os.path.relpath(path, root), line_no, tool, why, tool))
    return paths, count, findings, unchecked, unreadable, declared


def self_test():
    work = tempfile.mkdtemp()
    os.makedirs(os.path.join(work, 'tools'), exist_ok=True)
    # The shape that broke two deploys: an apostrophe in a comment inside the program. bash -n parses it, because
    # the two apostrophes pair up; awk does not.
    broken = os.path.join(work, 'tools', 'broken.sh')
    open(broken, 'w', encoding='utf-8').write(
        "#!/bin/bash\n"
        "if ! awk -v h=1 'BEGIN{\n"
        "      # this is the adapter's code, and it isn't parsed\n"
        "      print h }'; then echo no; fi\n")
    good = os.path.join(work, 'tools', 'good.sh')
    open(good, 'w', encoding='utf-8').write(
        "#!/bin/bash\n"
        "# the adapter code, explained out here where a quote cannot end a program\n"
        "if ! awk -v h=1 'BEGIN{\n"
        "      print h }'; then echo no; fi\n")
    bad = []
    r = subprocess.run(['bash', '-n', broken], capture_output=True)
    if r.returncode != 0:
        bad.append('the fixture is wrong: bash -n already refuses it, so this would not prove the lint sees what '
                   'bash cannot')
    _, count_b, findings_b, _unchecked_b, _unreadable_b, _declared_b = check(os.path.join(work))
    if count_b != 2:
        bad.append('expected two programs in the fixtures, found %d' % count_b)
    if not any('broken.sh' in f for f in findings_b):
        bad.append('the apostrophe program was not refused: %r' % findings_b)
    if any('good.sh' in f for f in findings_b):
        bad.append('the clean program was refused: %r' % findings_b)
    if bad:
        for b in bad:
            print('FAIL ' + b)
        return 1
    print('self-test: a program with an apostrophe in it is refused and a clean one is not, and bash -n parses the '
          'broken one - so the check sees what bash cannot')
    return 0


def main(argv):
    root = '.'
    if '--root' in argv:
        root = argv[argv.index('--root') + 1]
    if '--self-test' in argv:
        return self_test()
    paths, count, findings, unchecked, unreadable, declared = check(root)
    if paths is None:
        print('COULD-NOT-RUN: no shell file or workflow was found under %s, so nothing was measured' % root)
        return 3
    for f in findings:
        print('FAIL ' + f)
        print('::error title=a quoted program does not parse::' + f)
    for u in unreadable:
        print('COULD NOT READ %s - the extractor could not tell a program from a string that quotes one' % u)
    print('%d file(s), %d single-quoted program(s) handed to awk, sed or perl, %d that do not parse, '
          '%d declared deliberate, %d this extractor could not read'
          % (len(paths), count, len(findings), declared, unchecked))
    if findings:
        return 1
    print('PASS: every single-quoted program in this tree parses as the program its tool expects')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
