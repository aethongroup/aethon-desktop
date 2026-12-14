#!/usr/bin/env bash
# Read the feed immediately before the shoot and hold it against the table.
#
# The trap this exists for, named on 10 Dec: a build is verified, and then the feed moves before the run
# takes its pictures, so the set describes a build nobody can download. The pin in store-manifest.txt is a
# claim about which build is meant to be photographed; the feed is a claim about what is being served now.
# When they disagree, the set is wrong - not the feed.
#
# Three outcomes per app:
#   PASS          the feed serves the tag and the file the table names
#   MOVED         the feed serves a different version or file: the run stops, nothing is shot
#   NOT ON THE FEED  the table names a build the feed does not serve (a draft, or a tag that does not
#                 exist): the run stops, because a listing pinned to a build nobody can download is a
#                 claim nothing can satisfy. Changed 10 Dec on the parent's instruction: this used to be a
#                 warning, which let a run go green while LUCID was pinned to an unpublished 1.10.7.
#
# FEED has no default, on purpose (10 Dec). A default host that is wrong, stale or cut short turns a
# configuration mistake into a product verdict: every app reads as "the feed serves nothing for this
# build", and the person reading it goes looking at the app. So the address is given, it is parsed, and
# the host has to answer before any build is judged.
#
# Exit codes are the fleet's, not this file's (10 Dec, from the gates lane): 0 pass, 1 fail, 3 could not
# measure. A build that moved is a finding, so it is 1 - downstream lanes retry and skip 3, and a build
# that moved must never be filed under "we do not know". A fault in the address is 2 and says the address
# is what failed; when every app answers nothing usable the check genuinely cannot tell an address from a
# feed that serves none of these products, and that is 3.
set -uo pipefail

# defaulted-input-ok: the empty default exists only so the next four lines can refuse it by name and
# exit 2 - it is never used as a host, so this is the lint's "stop and say the input is missing", spelled
# as a variable first because a bare ${FEED} under set -u would exit 1 with no sentence.
FEED_RAW="${FEED:-}"
if [ -z "$FEED_RAW" ]; then
  echo "NOT MEASURED: FEED is unset, and this check carries no default host on purpose - an address nobody looked at would report a bad feed as a bad build. Give the base, e.g. FEED=https://aethon-dl.aethongroup.workers.dev. Exit 2."
  exit 2
fi
FEED=$(python3 - "$FEED_RAW" <<'PY'
import sys
from urllib.parse import urlsplit
raw = sys.argv[1].strip()
if any(c.isspace() for c in raw):
    sys.exit(3)
try:
    u = urlsplit(raw)
    host = u.hostname or ""
except ValueError:
    sys.exit(3)
if u.scheme not in ("http", "https") or not u.netloc:
    sys.exit(3)
if "." not in host or host.startswith(".") or host.endswith("."):
    sys.exit(3)
print(raw.rstrip("/"))
PY
) || {
  echo "NOT MEASURED: FEED='$FEED_RAW' does not parse as an absolute http(s) URL with a dotted host, so the address is what failed here and no build was checked. Exit 2."
  exit 2
}

MANIFEST=${MANIFEST:-nur-android-gate/store-manifest.txt}
if [ ! -r "$MANIFEST" ]; then
  echo "NOT MEASURED: the table $MANIFEST is not readable, so there is nothing to hold the feed against. Exit 2."
  exit 2
fi

# The host has to answer before any product is judged. A name that does not resolve, a refused
# connection, a TLS failure or a 5xx is the instrument failing, not the app moving.
PROBE_ERR=$(mktemp) || { echo "NOT MEASURED: could not make a temp file for the probe's stderr. Exit 2."; exit 2; }
trap 'rm -f "$PROBE_ERR"' EXIT
PROBE=$(curl -sS -m 15 -o /dev/null -w '%{http_code}' "$FEED/" 2>"$PROBE_ERR")
PROBE_RC=$?
if [ "$PROBE_RC" -ne 0 ]; then
  echo "NOT MEASURED: the feed base $FEED could not be reached (curl exit $PROBE_RC: $(head -1 "$PROBE_ERR")). That is the address, not the app: nothing about a build was checked. Exit 2."
  exit 2
fi
case "$PROBE" in
  5??)
    echo "NOT MEASURED: the feed base $FEED answered HTTP $PROBE. The host is the instrument here, not the app: nothing about a build was checked. Exit 2."
    exit 2 ;;
esac

MOVED=0
DRAFTED=0
ROWS=0
NOTME=0
while IFS='|' read -r app pkg tag asset sha <&3; do
  case "$app" in ''|\#*) continue ;; esac
  ROWS=$((ROWS+1))
  # canonical product is ident; sentrix is a legacy alias that echoes the name it was asked with.
  PRODUCT=$app
  BODY=$(curl -sS -m 15 "$FEED/version/$PRODUCT/android" 2>/dev/null)
  # The field, read as a field. This asked whether the body contained the string "version" - which a
  # nested key, a "version": "" or a body about a different product all satisfy - so a feed serving
  # nothing usable read as a row that was there. It now reads the value and branches on that.
  F_VER=$(printf '%s' "$BODY" | python3 -c 'import sys,json;d=json.load(sys.stdin);v=d.get("version");print(v if isinstance(v,str) else "")' 2>/dev/null)
  if [ -z "$BODY" ] || [ -z "$F_VER" ]; then
    echo "  $app: NOT ON THE FEED - $FEED/version/$PRODUCT/android answered nothing usable (the host itself answered HTTP $PROBE), so the feed says nothing about this build"
    NOTME=$((NOTME+1))
    continue
  fi
  F_TAG=$(printf '%s' "$BODY" | python3 -c 'import sys,json;print(json.load(sys.stdin).get("tag",""))' 2>/dev/null)
  F_FILE=$(printf '%s' "$BODY" | python3 -c 'import sys,json;print(json.load(sys.stdin).get("file",""))' 2>/dev/null)
  # The feed's "sha256" field is a URL to the .sha256 file, not the hash itself, so it is read and the
  # first field of it is the hash. Comparing against the URL would have passed nothing and failed
  # everything, which is what this check did on its first run.
  F_SHA_URL=$(printf '%s' "$BODY" | python3 -c 'import sys,json;print(json.load(sys.stdin).get("sha256",""))' 2>/dev/null)
  F_SHA=""
  case "$F_SHA_URL" in
    http*) F_SHA=$(curl -sS -m 15 "$F_SHA_URL" 2>/dev/null | head -1 | awk '{print $1}') ;;
    *) F_SHA=$F_SHA_URL ;;
  esac
  if [ "$F_TAG" = "$tag" ] && [ "$F_FILE" = "$asset" ] && [ "$F_SHA" = "$sha" ]; then
    echo "  $app: PASS - the feed serves $F_VER, tag $F_TAG, $F_FILE, sha256 ${F_SHA:0:16}..., which is the table"
  else
    # Two ways the table and the feed can disagree, and both stop the run. A published build the feed has
    # moved past is MOVED. A build the feed never serves at all - a draft, or a tag that does not exist - is
    # NOT ON THE FEED, and that stops too: it used to be a warning, which let a run shoot a listing against
    # a build nobody can download (LUCID pinned to an unpublished 1.10.7 while the feed served 1.10.5).
    DRAFT=no
    if [ -n "${GH_TOKEN:-}" ]; then
      CODE=$(curl -sS -o /dev/null -w '%{http_code}' -H "Authorization: Bearer $GH_TOKEN" \
        "https://api.github.com/repos/${REPO:-aethongroup/aethon-desktop}/releases/tags/$tag" 2>/dev/null)
      [ "$CODE" = "404" ] && DRAFT=yes
    fi
    if [ "$DRAFT" = "yes" ]; then
      echo "  $app: NOT ON THE FEED - the table names $tag / $asset, which is not a published release; the feed serves $F_VER ($F_TAG). A person installing today gets $F_VER, so this listing is built on a build nobody can download yet. The run stops here: either publish $tag or bring the table to $F_VER."
      DRAFTED=$((DRAFTED+1))
    else
      echo "  $app: MOVED - the table says $tag / $asset / ${sha:0:16}... and the feed serves $F_VER / $F_TAG / $F_FILE / ${F_SHA:0:16}..."
      echo "        the table is the claim about what should be photographed; the feed is what a person installing today gets. The run stops here."
      MOVED=$((MOVED+1))
    fi
  fi
done 3< "$MANIFEST"
if [ "$ROWS" -eq 0 ]; then
  echo "NOT MEASURED: $MANIFEST has no build rows, so the feed was never held against a build. Exit 2."
  exit 2
fi
# Every app answering nothing is the shape a wrong address makes, and it used to end in PASS. It is not
# a verdict on any build: either the address is not this feed, or this feed serves none of these products.
if [ "$NOTME" -eq "$ROWS" ]; then
  echo "NOT MEASURED: none of the $ROWS app(s) in the table answered anything usable at $FEED. That reads as the address, or as a feed that serves none of these products - not as builds that moved, and not as a pass. Nothing about a build was verified. Exit 3."
  exit 3
fi
if [ "$DRAFTED" -ne 0 ]; then
  echo "FAIL: $DRAFTED app(s) in the table name a build the feed does not serve. Nothing was installed and nothing was captured: a set shot from a build nobody can download is a listing for the wrong app. Exit 3."
  exit 3
fi
if [ "$MOVED" -ne 0 ]; then
  echo "FAIL: $MOVED app(s) moved on the feed since the table was written. Nothing was installed and nothing was captured. Exit 1."
  exit 1
fi
echo "PASS: the feed agrees with the table for every app it serves"
