#!/usr/bin/env python3
"""A script may not build a product's host out of its name.

THE COSTUME THIS CATCHES is not a wrong hostname, it is a hostname nobody ever wrote down. On 2026-12-30 a
workflow went red about aethoneon.pages.dev and eon.aethongroup.com - two names that appear in no file in this
repository, because the measurement built them by joining a product name to a suffix. A red about a host that
is constructed at run time cannot be checked by reading the tree, and a construction that goes stale fails in
every reader at once.

The hosts live in tools/release/product-hosts.json and its one reader, tools/release/host-from-config.sh, which
exits 3 naming the key it could not find. A file that needs a host reads it from there. This lint fails on a
file that joins a name to .pages.dev, .workers.dev or .aethongroup.com instead.

ALLOWED STARTS EMPTY, BY CONDITION. An allow-list that begins with the current exceptions already in it is a
list that has stopped asking. Each entry added here carries the sentence that says why that file builds a host
by hand, so the exception is a decision with a reason rather than a silence.

Exit: 0 no hand-built host, 1 at least one, 3 the vocabulary could not be read.

Usage: lint-host-construction.py [--self-test]
"""
import json
import re
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
HOSTS = ROOT / "tools" / "release" / "product-hosts.json"
READER = "host-from-config.sh"

SCAN_DIRS = [ROOT / "tools", ROOT / ".github" / "workflows"]
SUFFIXES = {".mjs", ".js", ".py", ".sh", ".yml", ".yaml"}
SKIP_DIRS = {"node_modules", "__pycache__", ".git"}

# A file may build a host by hand when it says why. The list is printed on every run, and every entry is
# checked on every run: an entry whose file no longer builds a host is a FAIL, so the list can only shrink.
ALLOWED = {
    ".github/workflows/almahdy-gate-store.yml":
        "checked 2027-01-01: the two POST probes build https://$PROJECT.pages.dev/api/fresh and /api/login, and PROJECT is the literal almahdy-store-gate set on the deploy line of that same step (line 278), not a dispatch input; the two later reads in the file name https://almahdy-store-gate.pages.dev in full. The address is the project this step deploys, so the construction is the subject of the read; it retires when those probes take the host from tools/release/product-hosts.json like deploy-prism.sh does.",
    ".github/workflows/console-versions.yml":
        "the console lane: a preview worker host is <id>-<script>.<sub>.workers.dev, which a static table cannot "
        "carry because the first two parts are the deployment",
    ".github/workflows/datum-tr-deploy-from-source.yml":
        "checked 2027-01-01: the translate and health reads build https://$WORKER.aethongroup.workers.dev, where WORKER is the env value datum-tr set at line 29 of this file; product-hosts.json already carries exactly that host under translate-worker, so this entry retires when the two reads take it from tools/release/host-from-config.sh translate-worker instead.",
    ".github/workflows/translation-worker-deploy.yml":
        "checked 2027-01-01: the spend and health reads build https://$WORKER.aethongroup.workers.dev, where WORKER is the env value datum-tr set at line 47, and line 48 of the same file names https://datum-tr.aethongroup.workers.dev in full. Same host as translate-worker in product-hosts.json, so this entry retires with the one above it, when the reads take the host from host-from-config.sh.",
    ".github/workflows/dl-pages-tail-probe.yml":
        "the download-feed lane: the probe's address is either the alias passed in or <deployment>.<project>.pages.dev",
    ".github/workflows/dl-worker-push-deploy.yml":
        "the download-feed lane: the worker host is built from the name the deploy just published",
    ".github/workflows/dl-worker-token.yml":
        "the download-feed lane: the token probe addresses the worker by the name under test",
    ".github/workflows/lucid-build-refusal.yml":
        "checked 2027-01-01: the branch read builds https://$BRANCH.lucid-aethon.pages.dev, one host per branch, and the control read at line 146 names https://lucid-aethon.pages.dev in full. product-hosts.json carries that project host under lucid, so this entry retires when the branch is prepended to that key rather than to a written host - a three-line change in the LUCID lane's file, not this one.",
    ".github/workflows/retire-pages-host.yml":
        "the deploy lane: this workflow retires a host BY NAME, so the name it builds is its subject",
    "tools/ci/lint-readback-proxy.py":
        "the hit is inside a fixture string that lint feeds its own cases - text describing a shape, not an "
        "expression this file runs; nothing here fetches the host it names",
    "tools/release/deploy-guard.mjs":
        "it builds the deployment-suffixed address (https://<deployment-id>.<project>.pages.dev) from the two "
        "inputs the caller must pass, and the deployment id is the subject of the check: a static host table "
        "cannot carry a per-deployment address, so the construction is the read rather than a default",
}

SUFFIX = r"(?:pages\.dev|workers\.dev|aethongroup\.com)"

# The shapes a construction takes. Each is a joining expression whose result is a host, not a host that was
# written out in full - a literal 'https://datumhq.pages.dev' is a value somebody can read and grep.
# A URL IS BUILT WHEN THE SCHEME AND THE JOINED NAME ARE IN THE SAME EXPRESSION. That is the line between a
# construction and a test: `if (host.endswith('.pages.dev'))` and a sentence naming a host are neither, and a
# lint that reds on them is a lint a lane learns to ignore. What remains is an expression that produces an
# address nobody wrote down.
SCHEME = r"https?://"
PATTERNS = [
    # JS/TS template literal: `https://${id}.${project}.pages.dev`
    ("template", re.compile(r"`[^`\n]*" + SCHEME + r"[^`\n]*\$\{[^}`\n]+\}[^`\n]*\." + SUFFIX + r"[^`\n]*`")),
    # JS/Python f-string: f"https://{project}.workers.dev"
    ("fstring", re.compile(r"""f["'][^"'\n]*""" + SCHEME + r"""[^"'\n]*\{[^}\n]+\}[^"'\n]*\.""" + SUFFIX)),
    # Shell: "https://$PROJECT.pages.dev", ${CORTEX_BASE:-https://${PROJECT}.pages.dev}
    ("shell", re.compile(SCHEME + r"""[^"'\s]*\$\{?[A-Za-z_][A-Za-z0-9_]*\}?[^"\'\s]*\.""" + SUFFIX)),
    # %-format or .format: 'https://%s-%s.%s.workers.dev' % (...)
    ("format", re.compile(r"""["'][^"'\n]*""" + SCHEME + r"""[^"'\n]*(%s|\{\})[^"'\n]*\.""" + SUFFIX)),
    # String concatenation in a JS/TS/Python expression: 'https://' + project + '.pages.dev'
    ("concat", re.compile(r"""\+\s*["']\.""" + SUFFIX)),
]

COMMENT_START = re.compile(r"^\s*(#|//|\*|/\*|<!--|--)")
# A HOST NAMED IN A MESSAGE IS NOT A HOST BUILT TO BE READ. `echo "Pass the address, for example
# https://$value.pages.dev"` shows a caller the shape of an address; nothing fetches it. Excluding it by the
# rule rather than by an allowlist entry is the difference between a rule with a boundary and a list of names.
MESSAGE_LINE = re.compile(r"^\s*(echo|printf|console\.(log|error|warn)|print\(|say\(|log\()\b")


def read_hosts(path):
    doc = json.loads(Path(path).read_text(encoding="utf-8"))
    hosts = doc.get("hosts")
    if not isinstance(hosts, dict):
        raise ValueError("product-hosts.json has no hosts object")
    return sorted(k for k in hosts if not k.startswith("_"))


def scan(dirs):
    """Every hand-built host: [(path, line, shape, text)]."""
    found = []
    for base in dirs:
        if not base.exists():
            continue
        for path in sorted(base.rglob("*")):
            if path.suffix not in SUFFIXES or not path.is_file():
                continue
            if any(part in SKIP_DIRS for part in path.parts):
                continue
            rel = path.relative_to(ROOT).as_posix()
            try:
                text = path.read_text(encoding="utf-8", errors="replace")
            except OSError:
                continue
            if READER in text or "product-hosts.json" in text:
                # It resolves hosts through the one reader. That is the behaviour this lint is asking for.
                continue
            for number, line in enumerate(text.splitlines(), 1):
                if COMMENT_START.match(line) or MESSAGE_LINE.match(line):
                    continue
                for shape, pattern in PATTERNS:
                    if pattern.search(line):
                        found.append((rel, number, shape, line.strip()[:160]))
                        break
    return found


def stale_entries(found, allowed=None):
    """Allowlist entries whose file no longer builds a host by hand: each is a red, not a quiet exception."""
    allowed = ALLOWED if allowed is None else allowed
    seen = {rel for rel, _n, _s, _t in found}
    return [rel for rel in allowed if rel not in seen]


def report(found, allowed=ALLOWED):
    for rel, reason in sorted(allowed.items()):
        print(f"allowed: {rel} - {reason}")
    stale = stale_entries(found)
    live = [f for f in found if f[0] not in allowed]
    for rel, number, shape, text in live:
        print(f"FAIL: {rel}:{number} builds a host out of a name ({shape}): {text}")
    for rel in stale:
        print(f"FAIL: {rel} is on the allowlist and no longer builds a host by hand, so its entry is stale: "
              f"delete the entry in this commit.")
    files = sorted({f[0] for f in live})
    print(f"files that build a host by hand: {len(files)} file(s), {len(live)} site(s), and the list may only "
          f"shrink. {len(found) - len(live)} of the tree's {len(found)} site(s) are on the allowlist with a "
          f"reason, {len(stale)} entr{'y is' if len(stale) == 1 else 'ies are'} stale. Hosts belong in "
          f"tools/release/product-hosts.json, read with tools/release/{READER}.")
    return live, stale


def self_test():
    bad = 0
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        (root / "tools" / "x").mkdir(parents=True)
        # A declared host, written out in full, is what the reader returns and must not be flagged.
        (root / "tools" / "x" / "ok.mjs").write_text(
            "const host = 'https://datumhq.pages.dev';\nconst other = `https://${process.env.HOST}`;\n",
            encoding="utf-8")
        # A reader of the config is fine whatever it does with the value.
        (root / "tools" / "x" / "reader.mjs").write_text(
            "const host = `https://${id}.${project}.pages.dev`; // reads product-hosts.json via host-from-config.sh\n",
            encoding="utf-8")
        found = scan_under(root)
        if not found:
            print("ok   a full literal host and a config reader are not flagged")
        else:
            print(f"FAIL a full literal host or a config reader was flagged: {found}")
            bad += 1

        # The three shapes that cost a run: a JS template, a shell default, an f-string.
        (root / "tools" / "x" / "bad.mjs").write_text("const h = `https://${id}.${project}.pages.dev`;\n",
                                                      encoding="utf-8")
        (root / "tools" / "x" / "bad.sh").write_text('BASE=${CORTEX_BASE:-https://${PROJECT}.pages.dev}\n',
                                                     encoding="utf-8")
        (root / "tools" / "x" / "bad.py").write_text('host = f"https://{project}.workers.dev"\n', encoding="utf-8")
        found = scan_under(root)
        shapes = sorted({f[2] for f in found})
        if len(found) == 3 and shapes == ["fstring", "shell", "template"]:
            print(f"ok   all three construction shapes are caught ({', '.join(shapes)})")
        else:
            print(f"FAIL the construction shapes were not all caught: {found}")
            bad += 1

        # A comment that mentions the shape is prose, not a host.
        (root / "tools" / "x" / "bad.mjs").unlink()
        (root / "tools" / "x" / "bad.sh").unlink()
        (root / "tools" / "x" / "bad.py").unlink()
        (root / "tools" / "x" / "note.mjs").write_text(
            "// never build `${project}.pages.dev` by hand; read product-hosts.json\n", encoding="utf-8")
        found = scan_under(root)
        if not found:
            print("ok   a comment that mentions the shape is not a finding")
        else:
            print(f"FAIL a comment was read as a host: {found}")
            bad += 1

        # THE CASE THAT MAKES THE ALLOWLIST SHRINK. An entry whose file no longer builds a host is a red, so
        # the moment a lane fixes its file the entry has to be deleted rather than left behind.
        allowed = {"tools/x/bad.sh": "a reason that has stopped being true"}
        (root / "tools" / "x" / "bad.sh").write_text("BASE=https://cortex-datum.pages.dev\n", encoding="utf-8")
        found = scan_under(root)
        live2, stale2 = report_into(found, allowed)
        if not live2 and stale2 == ["tools/x/bad.sh"]:
            print("ok   an allowlist entry whose file no longer builds a host is a red")
        else:
            print(f"FAIL a stale allowlist entry was not caught: live={live2} stale={stale2}")
            bad += 1
        (root / "tools" / "x" / "bad.sh").write_text('BASE="https://${PROJECT}.pages.dev"\n', encoding="utf-8")
        live3, stale3 = report_into(scan_under(root), allowed)
        if not live3 and not stale3:
            print("ok   an allowlist entry whose file still builds a host stays quiet")
        else:
            print(f"FAIL a live allowlist entry was reported: live={live3} stale={stale3}")
            bad += 1
        (root / "tools" / "x" / "bad.sh").unlink()

        # THE BOUNDARY, PINNED BY FIXTURES RATHER THAN BY MEMORY. Three shapes that name a host and build
        # nothing: a usage line in an error message, a test on a host, and a sentence about one.
        (root / "tools" / "x" / "boundary.sh").write_text(
            'echo "      Pass the address, for example https://$value.pages.dev"\n', encoding="utf-8")
        (root / "tools" / "x" / "boundary.py").write_text(
            'if host.endswith(".pages.dev"):\n    pass\nprint("the link %s.pages.dev is not ours" % name)\n',
            encoding="utf-8")
        (root / "tools" / "x" / "boundary.mjs").write_text(
            'if (".workers.dev" in host) { console.log(`the host is ${name}.workers.dev`); }\n', encoding="utf-8")
        found = scan_under(root)
        if not found:
            print("ok   a host named in a message, a test on a host, and a sentence are not built hosts")
        else:
            print(f"FAIL the boundary leaked: {found}")
            bad += 1
        for f in ("boundary.sh", "boundary.py", "boundary.mjs"):
            (root / "tools" / "x" / f).unlink()

        hosts = root / "hosts.json"
        hosts.write_text(json.dumps({"hosts": {"a": "https://a.pages.dev"}}), encoding="utf-8")
        if read_hosts(hosts) == ["a"]:
            print("ok   the host table reads")
        else:
            print("FAIL the host table did not read")
            bad += 1
        hosts.write_text("{}", encoding="utf-8")
        try:
            read_hosts(hosts)
            print("FAIL a host table with no hosts object did not raise")
            bad += 1
        except ValueError:
            print("ok   a host table with no hosts object is a cannot-look, not an empty vocabulary")

    print("self-test: " + ("all cases behaved" if bad == 0 else f"{bad} case(s) misbehaved"))
    return 0 if bad == 0 else 1


def report_into(found, allowed):
    """report() without printing, for the self-test."""
    stale = stale_entries(found, allowed)
    live = [f for f in found if f[0] not in allowed]
    return live, stale


def scan_under(root):
    """scan() over a fixture root, with the same rules."""
    found = []
    for path in sorted(root.rglob("*")):
        if path.suffix not in SUFFIXES or not path.is_file():
            continue
        text = path.read_text(encoding="utf-8", errors="replace")
        if READER in text or "product-hosts.json" in text:
            continue
        for number, line in enumerate(text.splitlines(), 1):
            if COMMENT_START.match(line) or MESSAGE_LINE.match(line):
                continue
            for shape, pattern in PATTERNS:
                if pattern.search(line):
                    found.append((str(path.relative_to(root)), number, shape, line.strip()[:160]))
                    break
    return found


def main():
    if "--self-test" in sys.argv:
        return self_test()
    try:
        read_hosts(HOSTS)
    except (OSError, ValueError) as exc:
        print(f"COULD-NOT-RUN: tools/release/product-hosts.json could not be read ({exc}), so where hosts are "
              f"supposed to come from was not measured.")
        return 3
    found = scan(SCAN_DIRS)
    live, stale = report(found)
    return 1 if (live or stale) else 0


if __name__ == "__main__":
    sys.exit(main())
