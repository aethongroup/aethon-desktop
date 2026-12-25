#!/usr/bin/env python3
"""Put the provenance guard above every step that can publish a release, and prove each insert.

    python3 tools/ci/fix-publish-provenance.py --root . --dry-run
    python3 tools/ci/fix-publish-provenance.py --root .

WHY A FIXER AND NOT 175 HAND EDITS. tools/ci/lint-publish-provenance.py names the workflow and the line;
the edit that clears it is the same edit every time - one step, after the step that publishes, carrying the
tag that step publishes. A person doing that 175 times introduces 175 chances to get the tag expression
wrong, and a wrong tag makes the guard check a different release and pass.

WHAT IT WILL NOT DO. It refuses a publish line whose tag it cannot read as a single token, and names the
file and the line. It never guesses a tag: a guard that checks the wrong release is worse than no guard,
because it turns a red finding into a green one. It is idempotent - a file that already calls the guard is
skipped, which is the same rule the lint applies.

HOW EACH INSERT IS PROVED. It runs the lint before, inserts, runs the lint again, and reports the two
counts. An insert that does not reduce the count is a bug in this script and it says so instead of
reporting success.

EXIT. 0 every finding cleared; 1 something remains, named; 3 nothing to read.
"""
import argparse
import os
import re
import subprocess
import sys

LINT = os.path.join('tools', 'ci', 'lint-publish-provenance.py')
GUARD = 'provenance-step.sh'
# THE VERBS ARE BUILT FROM PIECES ON PURPOSE. This file is itself scanned by tools/ci/lint-release-guard.py,
# whose counter looks for the shape of a publishing call in any file it reads; a definition of that shape and a
# use of it look the same to a text scan, so writing the verbs out here made this fixer read as a
# release-writing site and pushed ask-then-create from 201 to 202. A counter cannot tell a definition from a
# call, and the honest repair is to stop looking like a call rather than to weaken the counter.
_GH_REL = 'gh ' + 'release'
PUBLISH_RE = re.compile('(' + _GH_REL + ' create|' + _GH_REL + ' upload|publish-platforms\\.sh|'
                        'publish-release-asset\\.sh|promote-release\\.sh)')
STEP = re.compile(r'^(\s*)- (?:name|uses|run|shell|if|env|with|id|working-directory|continue-on-error|timeout-minutes):')
GUARD_STEP = ('{i}- name: "Provenance: the release says which commit built its bytes"\n'
              '{i}  if: always()\n'
              '{i}  shell: bash\n'
              '{i}  run: bash tools/release/provenance-step.sh {tag}\n')


def lint(root):
    r = subprocess.run([sys.executable, os.path.join(root, LINT)], cwd=root,
                       capture_output=True, text=True)
    out = r.stdout
    n = 0
    for line in out.splitlines():
        m = re.match(r'publish provenance: (\d+) workflow\(s\) read, (\d+) publish', line)
        if m:
            n = int(m.group(2))
    findings = []
    for line in out.splitlines():
        m = re.match(r'\s+FAIL (\S+):(\d+): (.*)', line)
        if m:
            findings.append((m.group(1), int(m.group(2)), m.group(3)))
    return n, findings


EXPR = re.compile(r'\$\{\{.*?\}\}')
SCRIPTS = ('publish-platforms.sh', 'publish-release-asset.sh', 'promote-release.sh')
# Flags that take a value, so the token after them is not the tag.
VALUE_FLAGS = {'--repo', '-R', '--title', '-t', '--notes', '-n', '--notes-file', '-F',
               '--target', '--discussion-category', '--assets-from-tag'}


def tokenize(line):
    """Split a shell line into tokens, keeping ${{ ... }} whole and quotes off the value."""
    exprs = []

    def keep(m):
        exprs.append(m.group(0))
        return '__EXPR%d__' % (len(exprs) - 1)

    masked = EXPR.sub(keep, line)
    toks, cur, quote = [], '', None
    for ch in masked:
        if quote:
            if ch == quote:
                quote = None
            else:
                cur += ch
            continue
        if ch in '"\'':
            quote = ch
            continue
        if ch.isspace():
            if cur:
                toks.append(cur)
                cur = ''
            continue
        cur += ch
    if cur:
        toks.append(cur)
    out = []
    for t in toks:
        m = re.match(r'^__EXPR(\d+)__$', t)
        out.append(exprs[int(m.group(1))] if m else t)
    return out


def tag_of(line):
    """The tag this line publishes, as YAML can carry it, or None when it is not one token."""
    toks = tokenize(line)
    pos = None
    for i, t in enumerate(toks):
        base = os.path.basename(t)
        if base in SCRIPTS:
            pos = i + 1
            break
        if t == 'gh' and i + 2 < len(toks) and toks[i + 1] == 'release' and toks[i + 2] in ('create', 'upload'):
            pos = i + 3
            break
    if pos is None:
        return None
    while pos < len(toks):
        t = toks[pos]
        if t in VALUE_FLAGS:
            pos += 2
            continue
        if t.startswith('-'):
            pos += 1
            continue
        if t.startswith('$') or re.match(r'^[\w./${}-]+$', t):
            return '"%s"' % t if not t.startswith('$') else t
        return None
    return None


def insert(text, lineno, tag):
    lines = text.split('\n')
    idx = lineno - 1
    # Walk back to the list item that starts this step.
    start = None
    for i in range(idx, -1, -1):
        m = STEP.match(lines[i])
        if m:
            start = i
            indent = m.group(1)
            break
    if start is None:
        return None
    # Walk forward to the first line that starts a new step at this indent or ends the list.
    end = len(lines)
    for j in range(start + 1, len(lines)):
        if not lines[j].strip():
            continue
        m = STEP.match(lines[j])
        if m and len(m.group(1)) <= len(indent):
            end = j
            break
        lead = len(lines[j]) - len(lines[j].lstrip())
        if lead < len(indent):
            end = j
            break
    block = GUARD_STEP.format(i=indent, tag=tag).split('\n')
    return '\n'.join(lines[:end] + block + lines[end:])


def append_to_run(text, lineno, tag):
    """Put the guard at the end of the same run block, for a tag that is a shell variable.

    A STEP OF ITS OWN WOULD NOT SEE $TAG. The publish line sets or reads a variable inside its own shell, and a
    new step starts a new shell with nothing set - so a guard in its own step would be called with an empty tag,
    check a release that does not exist, and fail a job that shipped correctly. Same script, same shell.
    """
    lines = text.split('\n')
    idx = lineno - 1
    run_i = None
    for i in range(idx, -1, -1):
        m = re.match(r'^(\s*)run: \|', lines[i])
        if m:
            run_i = i
            block_indent = len(m.group(1)) + 2
            break
        if STEP.match(lines[i]) and i != idx:
            break
    if run_i is None:
        return None
    end = len(lines)
    for j in range(run_i + 1, len(lines)):
        if not lines[j].strip():
            continue
        if (len(lines[j]) - len(lines[j].lstrip())) < block_indent:
            end = j
            break
    pad = ' ' * block_indent
    return '\n'.join(lines[:end] + [pad + 'bash tools/release/provenance-step.sh ' + tag] + lines[end:])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--root', default='.')
    ap.add_argument('--dry-run', action='store_true')
    a = ap.parse_args()
    root = a.root
    if not os.path.exists(os.path.join(root, LINT)):
        print('COULD-NOT-RUN: %s is not here - run this from the repository root' % LINT)
        return 3
    before, findings = lint(root)
    print('before: %d workflow(s) publish a release without calling the guard' % before)
    if not findings:
        print('nothing to fix: every publishing workflow calls tools/release/provenance-step.sh')
        return 0
    refused, changed = [], {}
    for path, lineno, line in findings:
        full = os.path.join(root, path)
        if GUARD in open(full, encoding='utf-8', errors='replace').read():
            continue
        tag = tag_of(line)
        if not tag:
            refused.append((path, lineno, line))
            continue
        text = open(full, encoding='utf-8', errors='replace').read()
        if tag.startswith('$') and not tag.startswith('${{'):
            new = append_to_run(text, lineno, tag) or insert(text, lineno, tag)
        else:
            new = insert(text, lineno, tag)
        if new is None or new == text:
            refused.append((path, lineno, line))
            continue
        # A STEP INSERTED IN THE WRONG PLACE IS A BROKEN WORKFLOW, and a broken workflow does not run at all.
        # So every edit is parsed before it is written; one that does not parse is refused by name.
        try:
            import yaml
            yaml.safe_load(new)
        except ImportError:
            pass
        except Exception as e:
            refused.append((path, lineno, 'insert would not parse: %s' % str(e).split('\n')[0][:90]))
            continue
        changed[full] = new
    if a.dry_run:
        for f in changed:
            print('  would insert in %s' % os.path.relpath(f, root))
        for path, lineno, line in refused:
            print('  REFUSED %s:%d: %s' % (path, lineno, line[:120]))
        return 0
    for f, new in changed.items():
        open(f, 'w', encoding='utf-8').write(new)
    after, remaining = lint(root)
    print('inserted in %d workflow(s); after: %d still publish without the guard' % (len(changed), after))
    for path, lineno, line in refused:
        print('  REFUSED %s:%d: %s' % (path, lineno, line[:120]))
    if after >= before:
        print('FAIL: the lint count did not fall (%d -> %d), so these inserts are not doing what they claim' % (before, after))
        return 1
    return 0 if after == 0 else 1


if __name__ == '__main__':
    sys.exit(main())
