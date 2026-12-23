#!/usr/bin/env python3
"""A push may not quietly delete what main's derivation table carries.

tools/release/products.json is the one file every lane writes to and nobody owns. On
2026-12-23 two commits in one hour carried an older branch's copy of it onto main and
deleted 679 lines - every product's bump and web block, and the version_series table -
and both times a person reading the diff caught it, not a check. The file has no
single owner to ask, so it needs a rule that fails instead of a convention that asks.

WHAT IS REFUSED, per product key that main carries and the push does not:

  the product key itself      a product main knows disappears from the table
  its "web" block             the product stays but its web derivation goes
  its "bump" block            the product stays but its version bump goes
  a version_series entry      a series declaration main carries disappears

and the same for the top-level product keys and the version_series object as a whole.
A removal is allowed when the push's own commit messages say it is a retirement and
name the product: a line carrying "retire"/"retired"/"retirement" and the product key.
That is how alhayat was retired, and it is the one shape where the removal is the
intent rather than the accident.

Three states, never two:

  0  nothing main carries was removed, or every removal is a named retirement
  1  a removal nobody declared - refused, with the removed keys named
  3  COULD-NOT-RUN: a ref or a file could not be read, so nothing was measured

Usage:
  products-removal-guard.py [--repo DIR] [--before REF] [--after REF] [--messages FILE]
                            [--self-test]
"""
import json
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
TABLE = "tools/release/products.json"


def arg(name, default=None):
    a = sys.argv
    return a[a.index(name) + 1] if name in a else default


def git(repo, *args):
    p = subprocess.run(["git", "-C", repo] + list(args), capture_output=True, text=True)
    return p.returncode, p.stdout, p.stderr


def read_table(repo, ref):
    """The table at ref. (None, None) when the ref carries no table at all."""
    rc, out, err = git(repo, "show", "%s:%s" % (ref, TABLE))
    if rc != 0:
        if "does not exist" in err or "exists on disk, but not in" in err or "path '" in err:
            return None, None
        return None, "git show %s:%s failed: %s" % (ref, TABLE, err.strip()[:200])
    try:
        return json.loads(out), None
    except Exception as e:
        return None, "the table at %s is not JSON: %s" % (ref, e)


def products(doc):
    return {k: v for k, v in (doc or {}).items() if not k.startswith("_")}


def series(doc):
    s = (doc or {}).get("version_series") or {}
    return s if isinstance(s, dict) else {}


def removals(before, after):
    """What main carries that the push does not, as (product, what) pairs."""
    b, a = products(before), products(after)
    out = []
    for name, block in b.items():
        if name not in a:
            out.append((name, "the product itself"))
            continue
        nb = block if isinstance(block, dict) else {}
        na = a[name] if isinstance(a[name], dict) else {}
        for part in ("web", "bump"):
            if part in nb and part not in na:
                out.append((name, "its %s block" % part))
    bs, as_ = series(before), series(after)
    for name in bs:
        if name not in as_:
            out.append((name, "its version_series entry"))
    return out


def declared(messages, product):
    """A retirement line that names this product, in the push's own commit messages."""
    for line in (messages or "").splitlines():
        low = line.lower()
        if product.lower() not in low:
            continue
        if "retire" in low or "retirement" in low:
            return True
    return False


def main():
    repo = arg("--repo", os.getcwd())
    before = arg("--before", "FETCH_HEAD")
    after = arg("--after", "HEAD")
    messages = arg("--messages")
    if messages and os.path.exists(messages):
        text = open(messages, encoding="utf-8", errors="replace").read()
    else:
        rc, text, err = git(repo, "log", "--format=%B", "%s..%s" % (before, after))
        if rc != 0:
            print("COULD-NOT-RUN: the commits between %s and %s could not be read (%s), so whether a removal "
                  "was declared is not known" % (before, after, err.strip()[:200]))
            return 3

    bdoc, berr = read_table(repo, before)
    if berr:
        print("COULD-NOT-RUN: %s" % berr)
        return 3
    if bdoc is None:
        print("ok: %s carries no %s, so this push cannot remove anything from it" % (before, TABLE))
        return 0
    adoc, aerr = read_table(repo, after)
    if aerr:
        print("COULD-NOT-RUN: %s" % aerr)
        return 3
    if adoc is None:
        print("REFUSED: this push removes %s itself, which main carries. A table that disappears is every "
              "product's derivation gone at once." % TABLE)
        return 1

    found = removals(bdoc, adoc)
    if not found:
        print("ok: nothing main's table carries was removed (%d product(s), %d series entr(y/ies) intact)"
              % (len(products(bdoc)), len(series(bdoc))))
        return 0

    undeclared = [(p, w) for p, w in found if not declared(text, p)]
    for p, w in found:
        state = "declared retirement" if (p, w) not in undeclared else "NOT DECLARED"
        print("  removed: %-16s %s (%s)" % (p, w, state))
    if undeclared:
        print("REFUSED: this push removes %d thing(s) main's %s carries and its commits do not say why: %s. "
              "If it is a retirement, say so in the commit message and name the product, e.g. "
              "'retire: <product> is retired end to end'. If it is not, the file came from an older branch - "
              "take main's copy and change only what you meant to change."
              % (len(undeclared), TABLE, ", ".join("%s (%s)" % (p, w) for p, w in undeclared)))
        return 1
    print("ok: %d removal(s), every one declared as a retirement in this push's own messages" % len(found))
    return 0


def self_test():
    import tempfile
    tmp = tempfile.mkdtemp()
    rc, _, err = git(tmp, "init", "-q", ".")
    if rc != 0:
        print("COULD-NOT-RUN: git init failed: %s" % err.strip()[:200])
        return 3
    git(tmp, "config", "user.email", "t@example.com")
    git(tmp, "config", "user.name", "t")
    os.makedirs(os.path.join(tmp, "tools", "release"), exist_ok=True)
    base = {
        "eon": {"version_from": "eon/VERSION", "bump": {"stamp": None}, "web": {"dir": "eon/web"}},
        "forge": {"version_from": "forge/VERSION", "bump": {"stamp": None}},
        "version_series": {"alhayat": {"android": "own"}},
        "_note": "a note",
    }
    path = os.path.join(tmp, TABLE)
    cases = []

    def write(doc):
        json.dump(doc, open(path, "w", encoding="utf-8"), indent=2, ensure_ascii=False)

    def commit(msg):
        git(tmp, "add", "-A")
        git(tmp, "commit", "-qm", msg)

    def run_case(name, want, before, after, msg):
        p = subprocess.run([sys.executable, os.path.abspath(__file__), "--repo", tmp,
                            "--before", before, "--after", after], capture_output=True, text=True)
        cases.append((name, want, p.returncode, (p.stdout + p.stderr).strip()))
        return p.returncode

    write(base)
    commit("base")
    first = git(tmp, "rev-parse", "HEAD")[1].strip()

    write({k: v for k, v in base.items() if k != "eon"})
    commit("release: FERRY's android lane is its own family")
    second = git(tmp, "rev-parse", "HEAD")[1].strip()
    run_case("a product key main carries disappears", 1, first, second, "")

    write({k: (v if k != "eon" else {"version_from": "eon/VERSION", "bump": {"stamp": None}}) for k, v in base.items()})
    commit("release: drop eon's web block")
    third = git(tmp, "rev-parse", "HEAD")[1].strip()
    run_case("a web block disappears", 1, first, third, "")

    write({k: v for k, v in base.items() if k != "version_series"})
    commit("release: drop the series table")
    fourth = git(tmp, "rev-parse", "HEAD")[1].strip()
    run_case("a version_series entry disappears", 1, first, fourth, "")

    write(base)
    commit("retire: eon is retired end to end")
    fifth = git(tmp, "rev-parse", "HEAD")[1].strip()
    run_case("the same product gone, declared as a retirement naming it", 0, first, fifth, "")

    # a branch of its own, so the range holds this commit and not the earlier retirement line: a push
    # carries the commits it carries, and an earlier line in the same push is a legitimate declaration.
    git(tmp, "checkout", "-q", "-b", "other", first)
    write({k: v for k, v in base.items() if k != "eon"})
    commit("retire: forge is retired end to end")
    sixth = git(tmp, "rev-parse", "HEAD")[1].strip()
    run_case("a retirement that names another product does not cover this one", 1, first, sixth, "")

    write(dict(base, prism={"version_from": "prism/VERSION"}))
    commit("release: add prism")
    seventh = git(tmp, "rev-parse", "HEAD")[1].strip()
    run_case("a product added is not a removal", 0, first, seventh, "")

    run_case("an unreadable before-ref is could-not-run", 3, "deadbeefdeadbeef", seventh, "")

    ok = 0
    for name, want, got, out in cases:
        if got == want:
            ok += 1
            print("PASS self-test: %s (exit %d)" % (name, got))
        else:
            print("FAIL self-test: %s: exit %d, wanted %d" % (name, got, want))
            print("    " + out.replace("\n", "\n    ")[:600])
    # the refusal must name what it removed, or a person cannot act on it
    for name, want, got, out in cases:
        if want == 1 and "REFUSED" not in out:
            print("FAIL self-test: %s refused without naming the removal" % name)
            ok = -1
    print("self-test: %d/%d" % (ok, len(cases)))
    return 0 if ok == len(cases) else 1


if __name__ == "__main__":
    if "--self-test" in sys.argv:
        sys.exit(self_test())
    sys.exit(main())
