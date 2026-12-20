#!/usr/bin/env python3
"""Two cases for the pointer exclusion in the tree walk, and the one that protects every other product.

The rule: a file a product declares in web.build.not_page_bytes is data the site serves, not page bytes, so
it must not move the page's id. apk.json is that file for alhayat-room - the pointer a cut writes when it
publishes - and while it counted, every pointer commit moved the id under an unchanged label and the bytes
guard refused the deploy the pointer workflow dispatches.

Case 1 (the pointer is not page bytes): a tree with apk.json derives the same id as the same tree without it,
and changing only apk.json does not move the id.
Case 2 (nothing else moved): for a tree with no pointer file at all, the id is exactly what the walk derives
with no exclusion in force - so the change cannot have altered any product that does not declare a pointer.
Plus the two controls that make the above mean something: with no declaration, apk.json does move the id, and
a real page edit moves it either way.
"""
import json, os, shutil, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "build-id.py")
MARK = '\nif len(sys.argv) == 4 and sys.argv[2] == "--published-pointer":'
source = open(SRC, encoding="utf-8").read()
if MARK not in source:
    print("COULD-NOT-RUN: build-id.py no longer has its CLI at the marker, so its functions cannot be borrowed")
    sys.exit(3)
ns = {"__name__": "build-id-under-test", "__file__": SRC}
exec(compile(source.split(MARK)[0], SRC, "exec"), ns)
tree_id = ns["tree_id"]

fails = 0


def ok(name, cond, got=""):
    global fails
    if cond:
        print("PASS " + name)
    else:
        print("FAIL %s%s" % (name, (" - got " + str(got)) if got else ""))
        fails += 1


def tree(files):
    """A committed tree, because the id is a fact about tracked bytes: the walk refuses a disk it cannot read
    a commit out of, which is the right refusal and is why each fixture tree is a one-commit repository."""
    d = tempfile.mkdtemp(prefix="bid-fixture-")
    for rel, body in files.items():
        path = os.path.join(d, rel)
        parent = os.path.dirname(path)
        if parent:
            os.makedirs(parent, exist_ok=True)
        with open(path, "w", encoding="utf-8") as fh:
            fh.write(body)
    run = lambda *a: subprocess.run(a, cwd=d, check=True, capture_output=True)
    run("git", "init", "-q")
    run("git", "add", "-A")
    run("git", "-c", "user.name=fixture", "-c", "user.email=fixture@example.invalid", "commit", "-q", "-m", "fixture")
    return d


page = {"index.html": "<html>one</html>", "sw.js": "self.addEventListener('install',()=>{})",
        "version.json": json.dumps({"version": "1.0.0"})}
declaring = {"id_def": 4, "not_page_bytes": ["apk.json"]}
plain = {"id_def": 4}

base = tree(page)
withA = tree(dict(page, **{"apk.json": json.dumps({"versionName": "1.0.0", "sha256": "a"})}))
withB = tree(dict(page, **{"apk.json": json.dumps({"versionName": "1.0.0", "sha256": "b"})}))
pageEdit = tree(dict(page, **{"index.html": "<html>two</html>"}))

ns["product_spec"] = declaring
id_base = tree_id(base)
id_A = tree_id(withA)
id_B = tree_id(withB)
id_edit = tree_id(pageEdit)
ok("case 1: a pointer beside the page does not change its id", id_A == id_base, "%s vs %s" % (id_A, id_base))
ok("case 1: changing only the pointer does not move the id", id_A == id_B, "%s vs %s" % (id_A, id_B))

ns["product_spec"] = plain
plain_base = tree_id(base)
plain_A = tree_id(withA)
plain_edit = tree_id(pageEdit)
ok("case 2: with no pointer declared, the id is what the walk derives today", plain_base == id_base,
   "%s vs %s" % (plain_base, id_base))
ok("control: without the declaration a pointer does move the id", plain_A != plain_base, "%s vs %s" % (plain_A, plain_base))
ok("control: a page edit moves the id with the declaration in force", id_edit != id_base, "%s vs %s" % (id_edit, id_base))
ok("control: a page edit moves the id without it too", plain_edit != plain_base, "%s vs %s" % (plain_edit, plain_base))

for d in (base, withA, withB, pageEdit):
    shutil.rmtree(d, ignore_errors=True)

print("SELFTEST FAIL (%d)" % fails if fails else "SELFTEST PASS")
sys.exit(1 if fails else 0)
