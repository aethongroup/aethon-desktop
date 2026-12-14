#!/usr/bin/env python3
"""Which jq programs in this tree are constants, and which have shell data interpolated into them?

Why this exists. `android-migration-gate.yml` built its jq program by interpolating an asset glob into it -
`--jq ".assets[] | select(.name|test(\\"${GLOB//\\*/.*}\\")) | .url"` - so the glob was compiled as jq source
instead of being matched as a glob. On 2026-12-12 that was fixed by hand. The question it raises is the one
this tool answers, and it has to be answered by reading the shell, not by counting a pattern: a program
inside single quotes is a constant even when it holds `$v`, because `$v` is jq's own variable there, and a
program inside double quotes is a program that carries whatever the shell put in it.

The first attempt at this was a regex count, and it was wrong at six of six sites that were opened by hand.
So the count comes from a shell word reader: for every jq invocation it reads the program argument the way
bash would, and it says separately

  CONSTANT        the program word has no shell expansion in it; whatever `$` it holds is jq's
  CARRIES-DATA    the program word expands something the shell owns; the program is built at run time
  NOT-A-LITERAL   the program is not in the command (jq -f prog.jq), or it comes from a heredoc that the
                  shell expands, so what jq receives cannot be read here

and the counts are reported per class, never as one number. A single total would repeat the mistake this
tool exists to correct.

Usage:
  lint-jq-program.py                       # the default set: workflows and every tracked *.sh
  lint-jq-program.py --paths a.yml b.sh    # just these
  lint-jq-program.py --json
  lint-jq-program.py --self-test
"""
import argparse
import json
import os
import re
import subprocess
import sys

# The shell's own metacharacters end a word. `(` and `)` are here because a bare paren in a command line is
# a syntax error in bash, so a word that runs into one has ended.
WORD_END = set(' \t\n;&|<>()')
# jq flags that consume the word after them, so the next word is not the program.
JQ_FLAGS_WITH_VALUE = {
    '--arg', '--argjson', '--slurpfile', '--rawfile', '--indent', '--tab', '-f', '--from-file', '-L',
    '--argfile',
}
JQ_FLAGS_NO_VALUE = {
    '-r', '--raw-output', '-e', '--exit-status', '-c', '--compact-output', '-n', '--null-input', '-s',
    '--slurp', '-a', '--ascii-output', '-S', '--sort-keys', '-C', '--color-output', '-M', '--monochrome-output',
    '--tab', '--seq', '--stream', '--raw-input', '-R', '--join-output', '-j', '--version', '--args',
    '--jsonargs', '-b', '--binary',
}


def read_word(s, i):
    """Read one shell word at s[i:] the way bash would.

    Returns (raw, expansions, end): the word as written, the list of shell expansions inside it (`$name`,
    `${...}`, `$(...)`, a backtick), and the index just past the word. Single quotes are literal, so a `$`
    inside them is not an expansion - which is the distinction the whole tool turns on."""
    n = len(s)
    start = i
    expansions = []
    while i < n:
        c = s[i]
        if c in WORD_END:
            break
        if c == '\\':
            i += 2
            continue
        if c == "'":
            j = s.find("'", i + 1)
            i = n if j < 0 else j + 1
            continue
        if c == '"':
            i += 1
            while i < n and s[i] != '"':
                if s[i] == '\\':
                    i += 2
                    continue
                if s[i] == '$':
                    expr, i = read_dollar(s, i)
                    if expr:
                        expansions.append(expr)
                    continue
                if s[i] == '`':
                    j = s.find('`', i + 1)
                    expansions.append(s[i:(n if j < 0 else j + 1)])
                    i = n if j < 0 else j + 1
                    continue
                i += 1
            i += 1
            continue
        if c == '$':
            expr, i = read_dollar(s, i)
            if expr:
                expansions.append(expr)
            continue
        if c == '`':
            j = s.find('`', i + 1)
            expansions.append(s[i:(n if j < 0 else j + 1)])
            i = n if j < 0 else j + 1
            continue
        i += 1
    return s[start:i], expansions, i


def read_dollar(s, i):
    """Read a `$...` expansion at s[i], with its braces or parentheses nested. Returns (expr, end)."""
    n = len(s)
    if i + 1 >= n:
        return '', i + 1
    if s[i + 1] == '(':
        depth = 0
        j = i + 1
        while j < n:
            if s[j] == '(':
                depth += 1
            elif s[j] == ')':
                depth -= 1
                if depth == 0:
                    return s[i:j + 1], j + 1
            j += 1
        return s[i:], n
    if s[i + 1] == '{':
        depth = 0
        j = i + 1
        while j < n:
            if s[j] == '{':
                depth += 1
            elif s[j] == '}':
                depth -= 1
                if depth == 0:
                    return s[i:j + 1], j + 1
            j += 1
        return s[i:], n
    m = re.match(r'\$[A-Za-z_][A-Za-z0-9_]*', s[i:])
    if m:
        return m.group(0), i + len(m.group(0))
    return '', i + 1


def heredoc_regions(text):
    """[(start, end, expands)] for every heredoc body: quoted delimiters do not expand, bare ones do."""
    out = []
    for m in re.finditer(r'<<(-?)\s*([\'"]?)([A-Za-z_][A-Za-z0-9_]*)\2', text):
        delim = m.group(3)
        quoted = bool(m.group(2)) or bool(re.search(r"<<\s*'", m.group(0)))
        body_start = text.find('\n', m.end())
        if body_start < 0:
            continue
        body_start += 1
        end_re = re.compile(r'^[ \t]*' + re.escape(delim) + r'[ \t]*$', re.M)
        em = end_re.search(text, body_start)
        body_end = em.start() if em else len(text)
        out.append((body_start, body_end, not quoted))
    return out


PLAIN_VAR = re.compile(r'^\$\{?([A-Za-z_][A-Za-z0-9_]*)\}?$')
# Anywhere in a line, not only at its start: `case "$1" in --jq) jqexpr=$2 ;; esac` assigns a program, and a
# rule that only looked at line starts called that variable a literal this file wrote. It is the caller's
# program, which is the one thing this tool exists to name.
ASSIGN = re.compile(r'(?<![\w$])([A-Za-z_][A-Za-z0-9_]*)=(?!=)([^\n;&|]*)')


def literal_assignments(text):
    """{name: value} for the variables this file assigns exactly once from a literal with no expansion.

    The point is the honest count. `rows='[...]'` five lines above `jq "$rows | length"` is a program built
    from a constant this file wrote, not data from an API, and counting the two the same way would make the
    number useless in the other direction - a warning nobody can act on is as bad as no warning."""
    seen = {}
    counts = {}
    for m in ASSIGN.finditer(text):
        counts[m.group(1)] = counts.get(m.group(1), 0) + 1
    for m in ASSIGN.finditer(text):
        name = m.group(1)
        if counts.get(name, 0) > 1:
            seen[name] = None      # assigned twice: which value reaches the program is not readable here
            continue
        raw, exp, end = read_word(text, m.start(2))
        # the word has to be the whole value, not the head of one
        tail = text[end:text.find('\n', end) if text.find('\n', end) >= 0 else len(text)].strip()
        if tail not in ('', ';', ';;', ')', '&&', '||') and not tail.startswith((';', '&', ')')):
            seen[name] = None
            continue
        if len(raw) >= 2 and raw[0] == raw[-1] == "'":
            seen[name] = raw[1:-1]
        elif len(raw) >= 2 and raw[0] == raw[-1] == '"':
            seen[name] = raw[1:-1] if not exp else None
        else:
            seen[name] = None
    return seen


def classify_program(raw, expansions, assignments=None):
    if not expansions:
        return 'CONSTANT'
    if assignments is not None:
        names = []
        for e in expansions:
            m = PLAIN_VAR.match(e)
            if not m or assignments.get(m.group(1)) is None:
                names = None
                break
            names.append(m.group(1))
        if names:
            return 'CONSTANT-FRAGMENT'
    return 'CARRIES-DATA'


def read_program(text, pos):
    """The program argument that follows a `jq` or `--jq` token, read the way bash reads words.

    Returns (program, expansions, end, why). `program` is None when there is no program in the command."""
    while pos < len(text):
        while pos < len(text) and text[pos] in ' \t':
            pos += 1
        if pos >= len(text) or text[pos] == '\n':
            return None, [], pos, ''
        if text[pos] == '\\' and pos + 1 < len(text) and text[pos + 1] == '\n':
            pos += 2
            continue
        if text.startswith('|', pos) or text.startswith(';', pos):
            return None, [], pos, ''
        raw, exp, end = read_word(text, pos)
        if not raw:
            pos += 1
            continue
        pos = end
        if raw.startswith('-') and not raw.startswith('-$'):
            if raw in JQ_FLAGS_WITH_VALUE:
                skip = 2 if raw in ('--arg', '--argjson', '--slurpfile', '--rawfile', '--argfile') else 1
                for _ in range(skip):
                    while pos < len(text) and text[pos] in ' \t':
                        pos += 1
                    if pos >= len(text) or text[pos] in '\n|;':
                        break
                    _, _, pos = read_word(text, pos)
                if raw in ('-f', '--from-file'):
                    return '<file>', [], pos, 'the program is in a file (-f), so it is not in this command'
                continue
            continue
        return raw, exp, pos, ''
    return None, [], pos, ''


def scan(text, path):
    """Every jq invocation in one file's text, as dicts: line, program, expansions, verdict."""
    sites = []
    heredocs = heredoc_regions(text)
    assignments = literal_assignments(text)
    for m in re.finditer(r'(?<![\w./-])(--jq|jq)(?![\w./-])', text):
        token = m.group(1)
        line_no = text.count('\n', 0, m.start()) + 1
        line_start = text.rfind('\n', 0, m.start()) + 1
        prefix = text[line_start:m.start()]
        # a comment, or a `jq` inside backticks, is prose about jq and not a call
        if prefix.lstrip().startswith('#'):
            continue
        if prefix.count('`') % 2 == 1:
            continue
        in_any_heredoc = any(a <= m.start() < b for a, b, _ in heredocs)
        # Inside a heredoc body quotes are ordinary characters, so the parity test only means something on a
        # real command line.
        if not in_any_heredoc and (prefix.count("'") % 2 == 1 or prefix.count('"') % 2 == 1):
            continue
        pos = m.end()
        if text[pos:pos + 3].lstrip().startswith(')'):
            continue   # a case pattern, not a flag
        program, expansions, _end, why = read_program(text, pos)
        in_expanding_heredoc = any(a <= m.start() < b and expands for a, b, expands in heredocs)
        if program is None:
            sites.append({'path': path, 'line': line_no, 'token': token, 'program': '<none>',
                          'expansions': [], 'verdict': 'NOT-A-LITERAL',
                          'why': why or 'no program argument was found after the command'})
            continue
        if in_expanding_heredoc:
            # In a heredoc the shell expands, quotes are not quotes: what matters is whether the program
            # text holds a $ or a backtick at all. `.build.build` there is a constant; "$prog" is not.
            if '$' in program or '`' in program:
                sites.append({'path': path, 'line': line_no, 'token': token, 'program': program,
                              'expansions': expansions or ['<heredoc>'], 'verdict': 'NOT-A-LITERAL',
                              'why': 'the program sits in a heredoc the shell expands and holds a $, so what jq receives is filled in before it runs'})
            else:
                sites.append({'path': path, 'line': line_no, 'token': token, 'program': program,
                              'expansions': [], 'verdict': 'CONSTANT',
                              'why': 'a constant program inside a heredoc the shell expands, holding no $ to fill'})
            continue
        verdict = 'NOT-A-LITERAL' if program == '<file>' else classify_program(program, expansions, assignments)
        sites.append({'path': path, 'line': line_no, 'token': token, 'program': program,
                      'expansions': expansions, 'verdict': verdict,
                      'why': why or ('the shell expands ' + ', '.join(expansions) + ' into the program' if expansions else '')})
    return sites


def default_paths(root):
    paths = []
    wf = os.path.join(root, '.github', 'workflows')
    if os.path.isdir(wf):
        for f in sorted(os.listdir(wf)):
            if f.endswith(('.yml', '.yaml')):
                paths.append(os.path.join(wf, f))
    try:
        out = subprocess.run(['git', '-C', root, 'ls-files', '*.sh', '*.yml', '*.yaml'],
                             capture_output=True, text=True, check=True).stdout
        for rel in out.splitlines():
            p = os.path.join(root, rel)
            if os.path.isfile(p) and p not in paths and '/node_modules/' not in p:
                paths.append(p)
    except (subprocess.CalledProcessError, FileNotFoundError):
        for dirpath, dirnames, filenames in os.walk(root):
            dirnames[:] = [d for d in dirnames if d not in ('.git', 'node_modules')]
            for f in filenames:
                if f.endswith(('.sh', '.yml', '.yaml')):
                    paths.append(os.path.join(dirpath, f))
    return paths


def self_test():
    cases = [
        # (label, text, want_verdict, want_expansion)
        ('the glob interpolated into the program (android-migration-gate.yml before 77b5fed94)',
         'url=$(gh release view "$TAG" --json assets \\\n  --jq ".assets[] | select(.name|test(\\"${GLOB//\\*/.*}\\")) | .url" | head -1)\n',
         'CARRIES-DATA', '${GLOB//\\*/.*}'),
        ('a program in single quotes, holding jq\'s own variable',
         "jq -e --arg v \"$VERSION\" '.version == $v' >/dev/null 2>&1\n", 'CONSTANT', None),
        ('a constant program after --jq',
         "gh api repos/x/actions/runs/1 --jq '.artifacts[].name'\n", 'CONSTANT', None),
        ('an unquoted constant program',
         'D=$(gh release view "$TAG" --json isDraft --jq .isDraft)\n', 'CONSTANT', None),
        ('the program itself passed as a variable',
         'jq "$PROG" file.json\n', 'CARRIES-DATA', '$PROG'),
        ('the program built by command substitution',
         'jq "$(cat prog.jq)" file.json\n', 'CARRIES-DATA', '$(cat prog.jq)'),
        ('a program in a file',
         'jq -f prog.jq file.json\n', 'NOT-A-LITERAL', None),
        ('a program in a quoted heredoc (the shell does not expand it)',
         "cat <<'EOF' | jq -r .\n.a\nEOF\n", 'CONSTANT', None),
        ('a program written into an expanding heredoc, so the shell fills it before jq sees it',
         'cat > run.sh <<EOF\njq -r ".assets[] | select(.name == \\"$NAME\\")"\nEOF\n', 'NOT-A-LITERAL', None),
        ('a constant program reading its input from a quoted heredoc',
         'jq -r . <<\'EOF\n{"a":1}\nEOF\n', 'CONSTANT', None),
        ('jq inside a quoted message is not a call',
         'echo "run jq -r on it later"\n', None, None),
        ('jq named in a comment is prose, not a call',
         '# 0 nothing to fix, 1 a bare `jq -r` in a build script, 3 nothing could be checked.\n', None, None),
        ('a constant program inside an expanding heredoc (nur-android.yml:306)',
         'cat <<EOF > meta.json\n  {"build":"$(jq -r \'.build.build\' "$M")"}\nEOF\n', 'CONSTANT', None),
        ('a program built from a literal this file assigns once above it',
         "rows='[.products[] | select(.sha256 != null)]'\ntotal=$(jq \"$rows | length\" versions.json)\n",
         'CONSTANT-FRAGMENT', '$rows'),
        ('a program assigned inside a case branch is the caller\'s, not a fragment',
         'while [ "$#" -gt 0 ]; do case "$1" in --jq) jqexpr=$2; shift 2 ;; esac; done\njq -r "$jqexpr" body\n',
         'CARRIES-DATA', '$jqexpr'),
        ('a program built from a variable assigned twice is not called a fragment',
         "f='.a'\nf='.b'\njq \"$f\" x.json\n", 'CARRIES-DATA', '$f'),
        ('--slurpfile takes a name and a path, so neither is the program',
         'jq -e --slurpfile i "$A/build-identity.json" \'.build==$i[0].build\' "$A/version.json"\n',
         'CONSTANT', None),
    ]
    bad = 0
    for label, text, want, want_exp in cases:
        sites = scan(text, '<case>')
        if want is None:
            if sites:
                print(f"FAIL: {label} was counted as a jq call: {sites}")
                bad = 1
            else:
                print(f"PASS {label} -> not a call")
            continue
        if len(sites) != 1:
            print(f"FAIL: {label} found {len(sites)} sites, expected 1: {sites}")
            bad = 1
            continue
        got = sites[0]
        if got['verdict'] != want:
            print(f"FAIL: {label} classified {got['verdict']}, expected {want} (program {got['program']!r})")
            bad = 1
        elif want_exp and want_exp not in got['expansions']:
            print(f"FAIL: {label} did not name {want_exp!r} among {got['expansions']}")
            bad = 1
        elif want == 'CONSTANT' and got['expansions']:
            print(f"FAIL: {label} is a constant but named expansions {got['expansions']}")
            bad = 1
        else:
            print(f"PASS {label} -> {got['verdict']}")
    if bad:
        return 1
    print("lint-jq-program self-test: a program in single quotes is a constant even when it holds jq's own "
          "$variable, a program that expands the shell is CARRIES-DATA with the expansion named, and a "
          "program that is not in the command is NOT-A-LITERAL rather than one of the two")
    return 0


def main(argv):
    ap = argparse.ArgumentParser(add_help=True)
    ap.add_argument('--root', default=os.getcwd())
    ap.add_argument('--paths', nargs='*')
    ap.add_argument('--json', action='store_true')
    ap.add_argument('--self-test', action='store_true')
    ap.add_argument('--list', choices=('all', 'data', 'none'), default='data')
    a = ap.parse_args(argv)
    if a.self_test:
        return self_test()
    paths = a.paths or default_paths(a.root)
    sites = []
    for p in paths:
        try:
            with open(p, encoding='utf8', errors='replace') as fh:
                text = fh.read()
        except OSError as e:
            print(f"COULD-NOT-RUN: {p}: {e}", file=sys.stderr)
            return 3
        sites.extend(scan(text, os.path.relpath(p, a.root) if os.path.isabs(p) else p))
    counts = {'CONSTANT': 0, 'CONSTANT-FRAGMENT': 0, 'CARRIES-DATA': 0, 'NOT-A-LITERAL': 0}
    for s in sites:
        counts[s['verdict']] += 1
    if a.json:
        print(json.dumps({'files_read': len(paths), 'counts': counts, 'sites': sites}, indent=1))
        return 0
    print(f"jq invocations read in {len(paths)} files:")
    print(f"  CONSTANT          {counts['CONSTANT']:4d}  the program is written in the command")
    print(f"  CONSTANT-FRAGMENT {counts['CONSTANT-FRAGMENT']:4d}  built from a literal this file assigns once, above the call")
    print(f"  CARRIES-DATA      {counts['CARRIES-DATA']:4d}  the shell builds the program from something it does not write here")
    print(f"  NOT-A-LITERAL     {counts['NOT-A-LITERAL']:4d}  the program is not in the command (a file, an expanding heredoc)")
    show = (sites if a.list == 'all'
            else [s for s in sites if s['verdict'] in ('CARRIES-DATA', 'CONSTANT-FRAGMENT')] if a.list == 'data'
            else [])
    for s in show:
        exp = ', '.join(s['expansions']) if s['expansions'] else '-'
        print(f"  {s['verdict']:<13} {s['path']}:{s['line']}  program={s['program']}  expands={exp}")
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
