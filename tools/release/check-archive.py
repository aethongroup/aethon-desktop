#!/usr/bin/env python3
"""Read a shipped Al-Hayat Room desktop package and answer five questions about it,
from the archive itself rather than from a build log.

A CHECK THAT AGREES WITH YOU IS NOT THE SAME AS A CHECK THAT WORKS. The first version of
this file reported "0 privacy/terms references" on a package whose settings screen plainly
shows Privacy and Terms: it was grepping for the English words, and the rows are drawn from
data-legal="privacy" and the legal_privacy keys. Every rule added here needs the same
treatment - run it against a package known to be bad, and watch it go red, before trusting
it when it is green.

usage: check-archive.py <path-to.deb> [expected-version]
exit 0 only when every check passes.
"""
import json, os, re, struct, subprocess, sys, tempfile, shutil

SIX = ["desktop.css", "tools-more.js", "tools-more-ui.js",
       "vendor/bcrypt.min.js", "vendor/qrcode.min.js", "vendor/xlsx-0.20.3.mini.min.js"]


def extract_deb(deb, dest):
    subprocess.run(["ar", "x", os.path.abspath(deb)], cwd=dest, check=True)
    subprocess.run(["tar", "xf", "data.tar.xz"], cwd=dest, check=True)
    for root, dirs, files in os.walk(dest):
        if "app.asar" in files:
            return os.path.join(root, "app.asar")
    raise SystemExit("no app.asar in the package")


def extract_asar(path, dest):
    data = open(path, "rb").read()
    i = data.find(b'{"files"')
    if i < 0:
        raise SystemExit("app.asar header not found")
    header, end = json.JSONDecoder().raw_decode(data[i:].decode("utf-8", "replace"))
    base = i + end
    base = (base + 3) // 4 * 4
    out = []
    def walk(node, prefix=""):
        for name, v in node.get("files", {}).items():
            rel = prefix + "/" + name if prefix else name
            if "files" in v:
                walk(v, rel)
            else:
                out.append((rel, int(v.get("size", 0)), v.get("offset")))
    walk(header)
    for rel, size, off in out:
        target = os.path.join(dest, rel)
        os.makedirs(os.path.dirname(target), exist_ok=True)
        if off is None:
            open(target, "wb").close()
        else:
            open(target, "wb").write(data[base + int(off):base + int(off) + size])
    return [r for r, _, _ in out]


def main():
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    deb = sys.argv[1]
    want = sys.argv[2] if len(sys.argv) > 2 else None
    work = tempfile.mkdtemp(prefix="ahcheck-")
    try:
        asar = extract_deb(deb, work)
        tree = os.path.join(work, "tree")
        os.makedirs(tree, exist_ok=True)
        files = extract_asar(asar, tree)
        ren = os.path.join(tree, "renderer")
        problems = []

        ver = None
        vj = os.path.join(ren, "version.json")
        if os.path.exists(vj):
            ver = json.load(open(vj)).get("version")
        print("version in package : %s" % ver)
        if want and ver != want:
            problems.append("version is %s, expected %s" % (ver, want))

        missing = [f for f in SIX if not os.path.exists(os.path.join(ren, f))]
        print("six files          : %s" % ("all present" if not missing else "MISSING " + ", ".join(missing)))
        if missing:
            problems.append("missing files: " + ", ".join(missing))

        classroom = os.path.exists(os.path.join(ren, "classroom.html"))
        print("classroom.html     : %s" % ("PRESENT (should be gone)" if classroom else "gone"))
        if classroom:
            problems.append("classroom.html still in the package")

        def scan(name, pattern):
            p = os.path.join(ren, name)
            if not os.path.exists(p):
                return 0
            return len(re.findall(pattern, open(p, encoding="utf-8", errors="replace").read(), re.I))

        privacy = scan("app.js", r"data-legal=|legalRow\(|legal_privacy|legal_terms") + scan("i18n.js", r"legal_privacy|legal_terms")
        print("privacy/terms refs : %d" % privacy)
        if privacy:
            problems.append("%d privacy/terms references still in the page" % privacy)

        perms = scan("app.js", r"askPermissionsAtFirstOpen\s*\(")
        print("first-open prompt  : %s" % ("PRESENT (should be gone)" if perms else "gone"))
        if perms:
            problems.append("askPermissionsAtFirstOpen still in the page")

        stamp = None
        idx = os.path.join(ren, "index.html")
        if os.path.exists(idx):
            m = re.search(r'<meta\s+name="build"\s+content="([^"]+)"', open(idx, encoding="utf-8", errors="replace").read())
            stamp = m.group(1) if m else None
        print("page stamp         : %s" % stamp)

        print()
        if problems:
            print("FAIL")
            for p in problems:
                print("  - " + p)
            return 1
        print("PASS")
        return 0
    finally:
        shutil.rmtree(work, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
