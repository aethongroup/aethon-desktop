#!/usr/bin/env python3
"""Fail a Python tool that prints non-ASCII text without the stdout guard, and a Windows job that runs
Python without UTF-8 mode.

On 2026-12-11 the Al-Hayat fetcher raised UnicodeEncodeError on a cp1252 stdout while printing the
Arabic sample paths it had skipped - after it had read the page and before it wrote
build-identity.json. The Windows release leg died with "the fetcher exited without saying which files
it compared", which reads like a network failure, and the draft kept a package built against the old
pin. A diagnostic line that cannot print what it diagnosed cost a release.

Two checks, both about the next tool rather than this one:

  1. a tracked .py file whose source carries non-ASCII text and calls print() must carry the guard -
     an import of tools/ci/utf8stdio, a call to it, or the two-line stdout/stderr reconfigure. This is
     the file-side check, and it is what a new tool trips.
  2. a workflow whose job runs on Windows and invokes python must set PYTHONUTF8 (UTF-8 mode makes
     stdout UTF-8 whatever the console code page is). This is the runner-side check, and it is what a
     new Windows workflow trips.

Exit 0 when both are clean, 1 with the list otherwise. It prints what it examined on every run, so a
green says what it looked at.
"""
import os
import re
import subprocess
import sys
import sys as _sys
for _stream in (_sys.stdout, _sys.stderr):
    try:
        _stream.reconfigure(encoding='utf-8', errors='backslashreplace')
    except Exception:
        pass

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
GUARD = ('utf8stdio', "reconfigure(encoding='utf-8'", 'reconfigure(encoding="utf-8"')


def tracked(pattern):
    out = subprocess.run(['git', '-C', ROOT, 'ls-files', pattern], capture_output=True, text=True)
    return [p for p in out.stdout.split('\n') if p.strip()]


def file_offends(text):
    """True when a source that prints non-ASCII text carries no guard."""
    return any(b > 127 for b in text.encode('utf-8')) and 'print(' in text \
        and not any(g in text for g in GUARD)


def workflow_offends(text):
    """True when a workflow runs python on Windows and does not set PYTHONUTF8."""
    return bool(re.search(r'python3?\s', text)) and bool(re.search(r'runs-on:.*windows', text)) \
        and 'PYTHONUTF8' not in text


def guard_uses_sys_too_early(text):
    """True when the stdout guard names sys before anything imported it.

    On 11 December this sweep put the two reconfigure lines above the imports in 43 files. Every one of
    them compiled - py_compile checks syntax, not names - and the Nur gate died at its first line with
    `NameError: name 'sys' is not defined`, which stopped a 1.0.7 publish. A guard is code, and code that
    cannot run is not a guard.
    """
    m = re.search(r'reconfigure\(encoding=', text)
    if not m:
        return False
    g = text.rfind('for _', 0, m.start())
    if g == -1:
        return False
    guard = text[g:m.end()]
    if 'sys.' not in guard:
        return False
    imports = [mm.start() for mm in re.finditer(r'^\s*import sys\b', text, re.M)]
    return not imports or min(imports) > g


def file_check():
    findings = []
    examined = 0
    for path in tracked('*.py'):
        full = os.path.join(ROOT, path)
        try:
            raw = open(full, 'rb').read()
        except OSError:
            continue
        text = raw.decode('utf-8', 'replace')
        if not any(b > 127 for b in raw) or 'print(' not in text:
            continue
        examined += 1
        if file_offends(text):
            findings.append('%s: prints non-ASCII text with no stdout guard' % path)
        if guard_uses_sys_too_early(text):
            findings.append('%s: the stdout guard names sys before it is imported, so the guard itself '
                            'raises NameError' % path)
    print('files: %d tracked .py file(s) print non-ASCII text and were checked for the guard' % examined)
    return findings


def workflow_check():
    findings = []
    examined = 0
    for path in tracked('.github/workflows/*.yml'):
        full = os.path.join(ROOT, path)
        try:
            text = open(full, encoding='utf-8').read()
        except OSError:
            continue
        if not re.search(r'python3?\s', text) or not re.search(r'runs-on:.*windows', text):
            continue
        examined += 1
        if workflow_offends(text):
            findings.append('%s: runs python on Windows and does not set PYTHONUTF8' % path)
    print('workflows: %d workflow(s) run python on Windows and were checked for PYTHONUTF8' % examined)
    return findings


def self_test():
    """The rule still flags a planted offender, and still passes a guarded file.

    A guard whose own check has never been seen to fail is a wish, so the check is fed both sides:
    the shape that killed the Windows leg, and the same shape with the guard on it.
    """
    arabic = '\u0645\u0641\u064a\u0634'
    unguarded = 'print("%s")\n' % arabic
    guarded = unguarded + ("\nfor _s in (sys.stdout, sys.stderr):\n    try:\n"
                           "        _s.reconfigure(encoding='utf-8', errors='backslashreplace')\n"
                           "    except Exception:\n        pass\n")
    via_module = 'import utf8stdio  # noqa\n' + unguarded
    guard_early = ('for _stream in (sys.stdout, sys.stderr):\n    try:\n'
                   "        _stream.reconfigure(encoding='utf-8', errors='backslashreplace')\n"
                   '    except Exception:\n        pass\nimport sys\nprint("ok")\n')
    guard_late = ('import sys\nfor _stream in (sys.stdout, sys.stderr):\n    try:\n'
                  "        _stream.reconfigure(encoding='utf-8', errors='backslashreplace')\n"
                  '    except Exception:\n        pass\nprint("ok")\n')
    guard_own_import = ('import sys as _sys\nfor _stream in (_sys.stdout, _sys.stderr):\n    try:\n'
                        "        _stream.reconfigure(encoding='utf-8', errors='backslashreplace')\n"
                        '    except Exception:\n        pass\nprint("ok")\n')
    cases = [
        ('a file that prints Arabic with no guard is flagged', file_offends(unguarded), True),
        ('the same file with the reconfigure passes', file_offends(guarded), False),
        ('the same file importing utf8stdio passes', file_offends(via_module), False),
        ('a file with no non-ASCII text passes', file_offends('print("ok")\n'), False),
        ('a windows job running python without PYTHONUTF8 is flagged',
         workflow_offends('runs-on: windows-latest\n  steps:\n    - run: python3 x.py\n'), True),
        ('the same job with PYTHONUTF8 passes',
         workflow_offends("runs-on: windows-latest\n  env:\n    PYTHONUTF8: '1'\n  steps:\n    - run: python3 x.py\n"), False),
        ('a guard that names sys before importing it is flagged', guard_uses_sys_too_early(guard_early), True),
        ('the same guard after the import passes', guard_uses_sys_too_early(guard_late), False),
        ('a guard that imports sys itself passes', guard_uses_sys_too_early(guard_own_import), False),
        ('a linux job running python is not flagged',
         workflow_offends('runs-on: ubuntu-latest\n  steps:\n    - run: python3 x.py\n'), False),
    ]
    bad = 0
    for name, got, want in cases:
        ok = got == want
        print(('PASS  ' if ok else 'FAIL  ') + name)
        if not ok:
            bad += 1
    print()
    print('%d self-test case(s) %s' % (len(cases), 'pass' if not bad else 'FAILED'))
    return 1 if bad else 0


def main():
    # AN ARGUMENT THIS SCRIPT DOES NOT KNOW IS REFUSED, NOT IGNORED. On 2026-12-29 a script that took
    # --self-test quietly ran its live check for --selftest, the spelling used elsewhere in the tree: a
    # misspelling produced a green that read like a passing selftest. Both spellings are accepted here, and
    # any other argument that starts with -- stops the script by name. A positional argument is left alone.
    _unknown = [a for a in sys.argv[1:] if a.startswith('--') and a not in ('--self-test', '--selftest')]
    if _unknown:
        print(f'REFUSED: this script does not take {_unknown[0]!r}. It accepts --self-test (or --selftest), and nothing else.')
        sys.exit(2)
    if '--self-test' in sys.argv or '--selftest' in sys.argv:
        return self_test()
    findings = file_check() + workflow_check()
    if findings:
        print()
        print('FAIL: %d place(s) where a non-ASCII print can kill a run:' % len(findings))
        for f in findings:
            print('  ' + f)
        print()
        print('      A tool: import tools/ci/utf8stdio, or reconfigure sys.stdout and sys.stderr to')
        print('      utf-8 with backslashreplace at the top. A Windows workflow: set PYTHONUTF8: "1".')
        return 1
    print('every Python tool that prints non-ASCII text carries the guard and imports what the guard names, '
          'and every Windows job that runs Python sets PYTHONUTF8')
    return 0


if __name__ == '__main__':
    sys.exit(main())
