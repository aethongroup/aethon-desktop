# Two rules about reading a remote thing from a shell

Both were measured in this repository on 2026-12-27, in the same script, within ten minutes of each other. Both
had the same shape: a reader that looked right, answered confidently, and answered wrong.

## 1. A heredoc replaces a pipe. A program cannot be fed its own source and a stream on the same stdin.

```sh
# WRONG. The heredoc is the interpreter's stdin, so the pipe is discarded: python reads its
# own source to EOF, then reads an empty stdin, and the loop over the input does nothing.
ident=$(some_lister | python3 - "$TAG" <<'PY'
import json, sys
for line in sys.stdin.read().splitlines():
    ...
PY
)

# RIGHT. The program comes from -c (or a file), the data comes from the pipe.
ident=$(printf '%s\n' "$LIST" | TAG="$TAG" python3 -c '
import json, os, sys
for line in sys.stdin.read().splitlines():
    ...
')
```

Measured on `assert-tag-is-free.sh`: the asset id came back blank for every draft, the build-identity was never
fetched, and every draft was reported as naming `payload 'unreadable'` and `source 'unreadable'` - a refusal
that reads like a fact about the draft. It refused a retry that should have been adopted.

Same rule for `bash -s`, `sh -s`, `node -`, `ruby -`, and anything else that takes its program on stdin.

Searched for the shape across `tools/` and `.github/` on 2026-12-27: one occurrence, and it is the comment in
`assert-tag-is-free.sh` that records the fix. None left live.

## 2. Follow a redirect, never with the Authorization header.

```sh
# WRONG. -L re-sends the Authorization header to whatever the redirect points at. GitHub's asset host
# refuses a request that arrives with our token, and the body is an error document, not the file.
body=$(curl -sSL -H "Authorization: Bearer $GH_TOKEN" .../releases/assets/$id)

# RIGHT. Ask the API, read the Location, fetch that URL with no header.
hdrs=$(mktemp)
curl -sS -D "$hdrs" -o /dev/null -H "Authorization: Bearer $GH_TOKEN" \
  -H "Accept: application/octet-stream" .../releases/assets/$id
loc=$(tr -d '\r' < "$hdrs" | awk 'tolower($1) == "location:" { print $2 }' | tail -1)
curl -sS -L "$loc"
```

The signed URL carries its own time-limited signature; it needs no token, and it must not be given one.

**What this cost, and what it did not.** The header went to GitHub's own release-asset host on a redirect from
GitHub's own API - nothing left GitHub, and no credential was exposed to a third party. No rotation was needed.
The cost was the same as the first rule's: an empty or error body read as a fact about the file.

The same rule holds for job logs (`/actions/jobs/<id>/logs`), artifact downloads, and any signed URL: the API
call carries the token, the redirect target does not.

## Why these are written down rather than fixed and forgotten

Both failures were silent in the same way. The script exited 1 with a sentence that named the draft rather than
the reader, and a person reading that sentence would go and delete a draft that was perfectly good. A reader
that cannot read its input must say so in terms of the input it could not read, not in terms of the thing it was
asked about.
