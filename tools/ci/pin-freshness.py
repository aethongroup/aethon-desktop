#!/usr/bin/env python3
"""Does every consumer pin the rule the fleet publishes?

Adding a product to tools/release/products.json is not finished until every consumer's pin
moves. A consumer pins the tool that derives its build id at a commit, and that commit
carries a copy of the table: a product added afterwards is a product the consumer's
derivation has never heard of, and its deploy goes red naming that product as "derived by a
rule older than the one they publish". That happened four times before 2026-12-21
(cortex/ident/lucid on 14 Dec, forge on 16 Dec, alhayat-room on 17 Dec, hub on 21 Dec) and
the rule was written down after each one and enforced by nothing.

WHAT IS COMPARED, and why not the commit date alone: the table the pin carries against the
table main publishes. A date comparison would red a consumer for an edit that never touched
the derivation (a packs release name is a real change to products.json), and a check that
manufactures a fault gets switched off. So two content questions decide it, per consumer:

  a product the current table has and the pin's table does not   -> FAIL, naming the product
  a product's rule at the pin falls behind main's                 -> FAIL, naming it (lower id_def,
                                                                     or a missing fingerprint block)

Three states, never two:

  ok             the pin's table carries every product and declares no older rule
  STALE          one of the two questions above came back different - a failure
  COULD-NOT-RUN  the pin, or a table, could not be read - exit 3, never a pass

The pin is read out of the consumer's own file, never out of a record here: a record of a
pin goes stale the moment the consumer moves it, and then the record and the truth disagree
in the direction that looks green.

Usage:
  pin-freshness.py [--pins FILE] [--table FILE] [--root DIR] [--local DIR] [--json]
                   [--product NAME]

  --root DIR    the repository whose git log owns the table's last commit (tests)
  --local DIR   read the consumer's file from DIR/<consumer>/<path> and its pinned table
                from DIR/_aethon-desktop-<pin>/... instead of GitHub (tests, and a lane that
                has the repos checked out)

Exits 0 when every pin carries the current rule, 1 when any does not, 3 when anything needed
could not be read.
"""
import base64, json, os, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))  # the repository root
RELEASE = os.path.join(os.path.dirname(HERE), "release")


def arg(name, default=None):
    a = sys.argv
    return a[a.index(name) + 1] if name in a else default


def api(path):
    tok = os.environ.get("GH_TOKEN") or os.environ.get("GITHUB_TOKEN")
    if not tok:
        return None, "no GH_TOKEN or GITHUB_TOKEN, so the API cannot be read"
    cmd = ["curl", "-sfL", "-H", "Authorization: Bearer %s" % tok,
           "-H", "Accept: application/vnd.github+json", "https://api.github.com" + path]
    p = subprocess.run(cmd, capture_output=True, text=True)
    if p.returncode != 0:
        return None, "GET %s failed (curl %d): %s" % (path, p.returncode, p.stderr.strip()[:200])
    try:
        return json.loads(p.stdout), None
    except Exception as e:
        return None, "GET %s returned something that is not JSON: %s" % (path, e)


def table_last_commit(table_path):
    """The commit that last changed the table, for the report. Not the verdict."""
    rel = os.path.relpath(table_path, ROOT)
    p = subprocess.run(["git", "-C", ROOT, "log", "-1", "--format=%H %cI", "--", rel],
                       capture_output=True, text=True)
    if p.returncode != 0 or not p.stdout.strip():
        return None, None, "git log for %s failed: %s" % (rel, (p.stderr or p.stdout).strip()[:200])
    sha, date = p.stdout.split()
    return sha, date, None


def read_consumer_file(entry, local):
    if local:
        f = os.path.join(local, entry["consumer"], entry["path"])
        if not os.path.exists(f):
            return None, "no %s in the local checkout of %s" % (entry["path"], entry["repo"])
        return open(f, encoding="utf-8").read(), None
    d, err = api("/repos/%s/contents/%s" % (entry["repo"], entry["path"]))
    if err:
        return None, err
    if not d or "content" not in d:
        return None, "%s/%s came back without content" % (entry["repo"], entry["path"])
    try:
        return base64.b64decode(d["content"]).decode("utf-8"), None
    except Exception as e:
        return None, "could not decode %s/%s: %s" % (entry["repo"], entry["path"], e)


def read_pinned_table(pin, local):
    """products.json as the pin's commit carries it - the rule that consumer actually applies."""
    if local:
        f = os.path.join(local, "_aethon-desktop-%s" % pin, "tools/release/products.json")
        if not os.path.exists(f):
            return None, "no pinned table at %s" % f
        try:
            return json.load(open(f, encoding="utf-8")), None
        except Exception as e:
            return None, "the pinned table at %s could not be read: %s" % (f, e)
    d, err = api("/repos/aethongroup/aethon-desktop/contents/tools/release/products.json?ref=%s" % pin)
    if err:
        return None, err
    try:
        return json.loads(base64.b64decode(d["content"])), None
    except Exception as e:
        return None, "the pinned table at %s could not be read: %s" % (pin, e)


def products_in(table):
    return set(k for k in table if not k.startswith("_"))


# THE RULE, as tools/release/pin-def-guard.mjs reads it, and only that. A pin is older when
# its table declares a LOWER id_def for a product, or lacks the fingerprint block that
# product's rule now needs - the two facts that decide how an id is derived. Everything else
# in products.json (a packs release name, a destination, a note) is a real change to the file
# and not a reason to red a consumer; a check that manufactures a fault gets switched off.
# This is deliberately the same rule as pin-def-guard, so the central sweep and the guard
# inside each deploy cannot disagree about what "older" means.
def rule_of(entry):
    build = ((entry or {}).get("web") or {}).get("build") or {}
    return {"id_def": build.get("id_def"), "fingerprint": bool(build.get("fingerprint"))}


def rule_regressions(cur_table, pin_table, product):
    """How the pin's rule for one product falls behind main's. Empty means it does not."""
    cur, pin = rule_of(cur_table.get(product)), rule_of(pin_table.get(product))
    out = []
    if cur["id_def"] is not None and pin["id_def"] is not None and pin["id_def"] < cur["id_def"]:
        out.append("%s id_def %s at the pin, %s on main" % (product, pin["id_def"], cur["id_def"]))
    if cur["fingerprint"] and not pin["fingerprint"]:
        out.append("%s has no fingerprint block at the pin, main's rule carries one" % product)
    return out


def main():
    global ROOT
    if arg("--root"):
        ROOT = os.path.abspath(arg("--root"))
    pins_path = arg("--pins", os.path.join(RELEASE, "build-id-pins.json"))
    table_path = arg("--table", os.path.join(RELEASE, "products.json"))
    local = arg("--local")
    only = arg("--product")
    as_json = "--json" in sys.argv

    try:
        pins = json.load(open(pins_path, encoding="utf-8"))
        table = json.load(open(table_path, encoding="utf-8"))
    except Exception as e:
        print("COULD-NOT-RUN: a record could not be read: %s" % e)
        return 3

    table_sha, table_date, err = table_last_commit(table_path)
    if err:
        print("COULD-NOT-RUN: " + err)
        return 3

    consumers = pins.get("consumers") or []
    if only:
        consumers = [c for c in consumers if c.get("consumer") == only]
        if not consumers:
            print("COULD-NOT-RUN: no consumer named %r in %s" % (only, pins_path))
            return 3
    if not consumers:
        print("COULD-NOT-RUN: %s names no consumers, so this check would pass by having nothing to read" % pins_path)
        return 3

    current = products_in(table)
    rows, stale, could_not = [], [], []
    for entry in consumers:
        name = entry["consumer"]
        body, err = read_consumer_file(entry, local)
        if err:
            could_not.append((name, err)); continue
        m = re.search(entry["regex"], body, re.M)
        if not m:
            could_not.append((name, "no pin matching %r in %s" % (entry["regex"], entry["path"]))); continue
        pin = m.group(1)
        pin_table, err = read_pinned_table(pin, local)
        if err:
            could_not.append((name, err)); continue

        missing = sorted(current - products_in(pin_table))
        own = entry.get("product")
        changed = []
        if own and own not in pin_table:
            missing = sorted(set(missing) | {own})
        # every product present in both, because one pinned table serves every derivation the
        # consumer runs - that is the hub case: eon's own entry was current and hub's was not
        for prod in sorted(current & products_in(pin_table)):
            changed.extend(rule_regressions(table, pin_table, prod))
        fresh = not missing and not changed
        rows.append({"consumer": name, "pin": pin, "product": own,
                     "products_added_since": missing, "rule_regressions": changed,
                     "fresh": fresh})
        if not fresh:
            stale.append(name)

    for r in rows:
        if r["fresh"]:
            # THE TWO COMMITS ARE PRINTED, because they are usually different and the difference is the whole
            # answer. A pin is a CONTENT pointer: a consumer is current when its pinned table carries every
            # product and no older rule, whatever commit that content came from. Saying only "ok" left a reader
            # looking at a pin sha and a table sha that did not match with nothing to tell them it was fine -
            # and the workflow's own sentence used to promise the pins move to the table's commit, which this
            # check never asked. Print both, name which is which, and the gap explains itself.
            print("ok    %-10s pin %s carries every product and no older rule than the table at %s%s"
                  % (r["consumer"], r["pin"][:9], table_sha[:9],
                     "" if r["pin"][:9] == table_sha[:9] else
                     " - different commits are normal: the pin is a content pointer, and what is compared is the table it carries"))
        else:
            why = []
            if r["products_added_since"]:
                why.append("the pin's table has never heard of: " + ", ".join(r["products_added_since"]))
            if r["rule_regressions"]:
                why.append("the rule falls behind main: " + "; ".join(r["rule_regressions"]))
            print("STALE %-10s pin %s - %s" % (r["consumer"], r["pin"][:9], "; ".join(why)))

    for name, why in could_not:
        print("COULD-NOT-RUN %-10s %s" % (name, why))

    if as_json:
        print(json.dumps({"table_commit": table_sha, "table_commit_date": table_date,
                          "rows": rows, "stale": stale,
                          "could_not_run": [{"consumer": n, "why": w} for n, w in could_not]}))

    if could_not:
        print("COULD-NOT-RUN: %d consumer(s) could not be read, so this is not a pass" % len(could_not))
        return 3
    if stale:
        print("FAIL: %d consumer pin(s) do not carry the table main publishes (%s): %s"
              % (len(stale), table_sha[:9], ", ".join(stale)))
        return 1
    print("ok: all %d consumer pin(s) carry the CONTENT of the table main publishes at %s - a pin naming an older "
          "commit is current when its table still carries every product and no older rule" % (len(rows), table_sha[:9]))
    return 0


if __name__ == "__main__":
    sys.exit(main())
