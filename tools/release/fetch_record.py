#!/usr/bin/env python3
"""The fetch record a product's fetcher writes, so a release can check a package against it.

    from fetch_record import write_record
    write_record(DEST, 'Nur', stamp, fetched_from)

The desktop readback checks a built package against the record its fetcher wrote, not against the live
address: a gate that compares to a moving alias goes red because somebody else deployed, which teaches
people to ignore it. A product whose fetcher writes no record cannot be checked that way at all, and the
readback says so in those words rather than passing it.

The record is what the fetcher wrote, measured on disk after it finished, so it cannot claim a file the
fetcher did not write or a hash it did not produce:

    {"product": ..., "shellStamp": ..., "fetchedFrom": ..., "page": {path,bytes,sha256},
     "files": [{"path","bytes","sha256"}, ...]}
"""

import hashlib
import json
import os
import time


def _entry(path, rel):
    with open(path, "rb") as f:
        body = f.read()
    return {"path": rel, "bytes": len(body), "sha256": hashlib.sha256(body).hexdigest()}


def write_record(dest, product, shell_stamp, fetched_from, extra=None):
    """Write dest/build-identity.json from the files that are actually in dest.

    extra carries what a product can honestly say about its source. A site that publishes no immutable
    deployment address cannot have one invented for it: the record then names the alias it read, says
    so with addressKind, and carries the digest of the tree that was served, which does not move even
    when the address does.
    """
    files = []
    for dirpath, _dirs, names in os.walk(dest):
        for name in names:
            path = os.path.join(dirpath, name)
            rel = os.path.relpath(path, dest).replace(os.sep, "/")
            if rel == "build-identity.json":
                continue
            files.append(_entry(path, rel))
    files.sort(key=lambda f: f["path"])
    page = next((f for f in files if f["path"] == "index.html"), None)
    record = {
        "fetchedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "product": product,
        "shellStamp": shell_stamp or "",
        "fetchedFrom": (fetched_from or "").rstrip("/") + "/" if fetched_from else "",
        "page": page,
        "files": files,
    }
    if extra:
        record.update(extra)
    out = os.path.join(dest, "build-identity.json")
    with open(out, "w", encoding="utf-8") as f:
        json.dump(record, f, indent=2, sort_keys=True)
        f.write("\n")
    print("fetch record: %d file(s) from %s -> %s" % (len(files), record["fetchedFrom"], out))
    return record
