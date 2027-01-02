#!/usr/bin/env bash
# A gh that answers from a scenario file, so a release gate can be proved without a repository.
#
# Why this exists. publish-gate.sh decides whether a release becomes public, and until now nothing could run it
# without a real release: every branch was reachable only in production, so every branch was proved by shipping.
# The gate's own comments record what that cost - 5.87.0 went public by hand because the check could never pass.
#
# The scenario is a directory named by GH_STUB_DIR:
#   <dir>/responses   one line per call: <argv pattern>\t<exit>\t<stdout file or ->[\trepeat]
#                     the first line whose pattern is a substring of "$*" answers that call. A line is
#                     consumed by default, which is how a scenario says "the first read fails and the second
#                     succeeds". A fourth field of `repeat` keeps the line available: a call the gate makes
#                     once per item - a `release view` for each sampled tag, a `release list` in three
#                     different steps - would otherwise eat the lines the later steps need, and a fixture
#                     written around that ordering tests the ordering rather than the gate.
#                     The fourth field is a comma-separated flag list, because a line can be both: `download,repeat`.
#                     A flag of `download` makes the call behave like `gh release download`: it writes
#                     each --pattern name into the -D directory, and a name ending .sha256 gets the sha256 of
#                     its own base file, so the gate's hash check runs on real bytes instead of on a fixture
#                     that cannot answer it. A release gate that verifies a download cannot be tested by a stub
#                     that only prints JSON.
#   <dir>/default     optional: the same three fields, used when no line matches
# A call with no matching line and no default is itself a finding: the gate asked something the fixture did
# not describe, and a stub that invents an answer turns "this run cannot tell" into a pass.
#
# The three answers a real gh gives are all here, and the third is the one that matters: 200 exists, 404 does
# not, and anything else means this run cannot tell. A scenario says which one it is with the exit code and
# the stderr, and the gate has to reach the right verdict for each.
set -uo pipefail

DIR="${GH_STUB_DIR:?GH_STUB_DIR is not set: a stub with no scenario would answer from nothing}"
CALLS="$DIR/calls.log"
printf '%s\n' "$*" >> "$CALLS"

# gh's --jq is applied to the payload the stub prints, so a fixture can describe the release once and let the
# gate's own filter run on it - the same code path a real run uses.
JQEXPR=""
args=("$@")
for ((i = 0; i < ${#args[@]}; i++)); do
  if [ "${args[i]}" = "--jq" ]; then JQEXPR="${args[i + 1]}"; fi
done

pick() {
  local line="" pat rest
  if [ -f "$DIR/responses" ] && [ -s "$DIR/responses" ]; then
    while IFS= read -r candidate; do
      pat="${candidate%%$'\t'*}"
      if printf '%s' "$*" | grep -qF -- "$pat"; then line="$candidate"; break; fi
    done < "$DIR/responses"
    if [ -n "$line" ]; then
      case ",$(printf '%s' "$line" | cut -sf4)," in
        *,repeat,*) : ;;  # stays in the scenario: this call answers every time it is asked
        *) grep -vFx -- "$line" "$DIR/responses" > "$DIR/responses.tmp" && mv "$DIR/responses.tmp" "$DIR/responses" ;;
      esac
    fi
  fi
  [ -n "$line" ] || { [ -f "$DIR/default" ] && line=$(cat "$DIR/default"); }
  if [ -z "$line" ]; then
    echo "STUB: no scenario line describes 'gh $*'. The fixture is incomplete, so this call cannot be answered." >&2
    return 99
  fi
  printf '%s\n' "$line"
}

LINE=$(pick "$@") || exit 99

# A WRITER'S OUTPUT IS THE EVIDENCE, SO THE STUB KEEPS IT. `gh release edit --notes-file X` writes the body, and
# a caller that splices a block into that body can only be checked against the text it produced. The stub copies
# the file to <dir>/body.out, which is where a case reads what was written rather than what was meant.
prev=""
for a in "$@"; do
  case "$prev" in
    --notes-file) [ -f "$a" ] && cp "$a" "$DIR/body.out" ;;
  esac
  prev="$a"
done
CODE=$(printf '%s' "$LINE" | cut -f2)
BODY=$(printf '%s' "$LINE" | cut -f3)
KIND=$(printf '%s' "$LINE" | cut -sf4)

# A download is answered by writing the files it would have fetched. The content is the file's own name, which
# is all the gate reads it for: it hashes the binary and compares it with the sidecar, and both are ours.
case ",$KIND," in
*,download,*) DOWNLOAD=1 ;;
*) DOWNLOAD=0 ;;
esac
if [ "$DOWNLOAD" = "1" ] && [ "$CODE" = "0" ]; then
  dest=""
  pats=()
  prev=""
  for a in "$@"; do
    case "$prev" in
      -D|--dir) dest="$a" ;;
      --pattern) pats+=("$a") ;;
    esac
    prev="$a"
  done
  [ -n "$dest" ] || { echo "STUB: a download with no -D directory cannot be answered" >&2; exit 99; }
  mkdir -p "$dest"
  for name in ${pats[@]+"${pats[@]}"}; do
    case "$name" in
      *.sha256) continue ;;
    esac
    # A NAMED FIXTURE WINS OVER THE NAME. The default content is the file's own name, which is all a hash check
    # needs; but a caller that downloads a build-identity file parses it as JSON, and a stub that answered a
    # JSON read with a filename would make every identity assertion refuse for the stub's reason instead of the
    # release's. A file of that name in the scenario directory is copied verbatim.
    if [ -f "$DIR/$name" ]; then cp "$DIR/$name" "$dest/$name"; else printf '%s' "$name" > "$dest/$name"; fi
  done
  for name in ${pats[@]+"${pats[@]}"}; do
    case "$name" in
      *.sha256) printf '%s  %s\n' "$(sha256sum "$dest/${name%.sha256}" | cut -d' ' -f1)" "${name%.sha256}" > "$dest/$name" ;;
    esac
  done
  exit 0
fi

if [ "$CODE" != "0" ]; then
  [ "$BODY" = "-" ] || cat "$DIR/$BODY" >&2
  exit "$CODE"
fi
if [ "$BODY" = "-" ]; then exit 0; fi
# THE API REMEMBERS WHAT A WRITER LAST WROTE. A script that edits a release body and then reads it back to prove the
# write landed is the shape this project asks for everywhere, and a stub that kept answering the fixture's original
# body made that read-back fail for the stub's reason: annotate-platforms.sh wrote its block, read the old body back,
# and answered "COULD-NOT-RUN: written but reads back differently". body.out is what --notes-file was last handed, so
# when the fixture being served is a release object, that is its body now.
PAYLOAD="$DIR/$BODY"
if [ -f "$DIR/body.out" ] && jq -e 'type == "object" and has("body")' "$PAYLOAD" >/dev/null 2>&1; then
  jq --rawfile b "$DIR/body.out" '.body = $b' "$PAYLOAD" > "$DIR/payload.with-body.json" && PAYLOAD="$DIR/payload.with-body.json"
fi
if [ -n "$JQEXPR" ]; then
  jq -r "$JQEXPR" < "$PAYLOAD"
else
  cat "$PAYLOAD"
fi
