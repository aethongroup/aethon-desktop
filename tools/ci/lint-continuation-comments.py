#!/usr/bin/env python3
"""A # inside a line-continued command is not a comment on the next line - it is a comment on the whole rest
of the command. Find that shape before a release step dies silently on it.

Bash removes a backslash-newline BEFORE it reads a line as a comment, so

    gh release view "$TAG" >/dev/null 2>&1 \\
      # --target pins the tag ...
      || gh release create "$TAG" ...

is one line, and the # comments out the || as well. What runs is a bare `gh release view`. On 2026-12-11 that
killed the publish step of Al-Hayat, Nur and ORION in every leg, exit 1, with no message at all - and it had
been in the file for months, because the only way to reach it is a tag that does not exist yet.

The shape this looks for: a physical line ending in a backslash whose next physical line begins with a #.

  lint-continuation-comments.py FILE...      exit 0 clean, 1 the shape is present, 3 nothing was read
  lint-continuation-comments.py --self-test  exit 0 both branches proved
"""
import sys


def scan(path):
    hits = []
    checked = 0
    try:
        lines = open(path, encoding="utf-8", errors="replace").read().split("\n")
    except OSError as exc:
        return None, 0, [f"{path}: could not read: {exc}"]
    for i, line in enumerate(lines):
        stripped = line.rstrip()
        if not stripped.endswith("\\"):
            continue
        if stripped.lstrip().startswith("#"):
            continue  # a comment block's own line ending in a backslash runs nothing
        checked += 1
        nxt = lines[i + 1] if i + 1 < len(lines) else ""
        if nxt.strip().startswith("#"):
            hits.append(f"{path}:{i + 1}: a line ending in a backslash is followed by a comment, so the "
                        f"comment swallows the rest of the command: {stripped.strip()[:80]}")
    return True, checked, hits


def self_test():
    import tempfile, os
    d = tempfile.mkdtemp()
    bad = os.path.join(d, "bad.yml")
    open(bad, "w").write('run: |\n  gh release view x \\\n    # a comment\n    || gh release create x\n')
    good = os.path.join(d, "good.yml")
    open(good, "w").write('run: |\n  # a comment above the command\n  gh release view x \\\n    || gh release create x\n')
    ok_b, _, hits_b = scan(bad)
    ok_g, _, hits_g = scan(good)
    fails = 0
    if not (ok_b and hits_b):
        print("self-test FAILED: the planted case was not caught"); fails += 1
    if hits_g:
        print("self-test FAILED: a comment above the command was flagged: " + str(hits_g)); fails += 1
    if fails:
        return 1
    print("self-test passed: the planted case is caught and a comment above the command is not")
    return 0


def main(argv):
    if "--self-test" in argv:
        return self_test()
    files = [a for a in argv if not a.startswith("-")]
    if not files:
        print("COULD-NOT-RUN: no files given, so nothing was read")
        return 3
    total = 0
    hits = []
    read = 0
    for f in files:
        ok, checked, h = scan(f)
        if ok is None:
            hits.extend(h)
            continue
        read += 1
        total += checked
        hits.extend(h)
    if read == 0:
        print("COULD-NOT-RUN: not one file could be read")
        return 3
    for h in hits:
        print(h)
    print(f"{read} files read, {total} line continuations checked, {len(hits)} of them with a comment inside")
    return 1 if hits else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
