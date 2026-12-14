#!/usr/bin/env python3
"""Read one value out of an app.asar's app-config.json, without unpacking it.

Why this exists: the open check has to know whether the product it just installed ships an engine, and
the only place that is declared is the config the package itself carries. The caller's workflow inputs
are not the answer - FERRY passes no engine input and its package declares one anyway (entry
node/ferry-server.js), so a check driven by the inputs would skip the engine rows for the one product
that has an engine. The artifact is the declaration.

  python3 tools/release/asar-config.py --asar /opt/FERRY/resources/app.asar --key engine.entry
prints the value, or nothing when the key is absent, and exits 0 either way; exit 3 when the file cannot
be read as an asar, so "not declared" and "could not look" are not the same answer.
"""
import argparse
import json
import sys


def load(asar):
    with open(asar, "rb") as f:
        blob = f.read()
    start = blob.find(b'{"files":')
    if start < 0:
        raise ValueError("no asar header in this file")
    depth = 0
    for i in range(start, len(blob)):
        c = blob[i:i + 1]
        if c == b"{":
            depth += 1
        elif c == b"}":
            depth -= 1
            if depth == 0:
                header = json.loads(blob[start:i + 1].decode("utf8"))
                data = i + 1
                if data % 4:
                    data += 4 - (data % 4)
                return header, blob, data
    raise ValueError("the asar header is not closed")


def read_entry(asar, name):
    header, blob, data = load(asar)
    node = header.get("files", {}).get(name)
    if not node or "offset" not in node:
        return None
    off, size = int(node["offset"]), int(node["size"])
    return blob[data + off:data + off + size].decode("utf8")


def main(argv):
    ap = argparse.ArgumentParser()
    ap.add_argument("--asar", required=True)
    ap.add_argument("--key", default="engine.entry")
    a = ap.parse_args(argv)
    try:
        raw = read_entry(a.asar, "app-config.json")
    except Exception as e:  # noqa: BLE001 - any failure to read is "could not look"
        print("COULD-NOT-RUN: %s could not be read as an asar: %s" % (a.asar, e))
        return 3
    if raw is None:
        print("COULD-NOT-RUN: %s carries no app-config.json, so what it declares was not read" % a.asar)
        return 3
    try:
        cfg = json.loads(raw)
    except Exception as e:  # noqa: BLE001
        print("COULD-NOT-RUN: %s's app-config.json is not readable JSON: %s" % (a.asar, e))
        return 3
    cur = cfg
    for part in a.key.split("."):
        if not isinstance(cur, dict) or part not in cur:
            return 0
        cur = cur[part]
    print(cur if isinstance(cur, str) else json.dumps(cur))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
