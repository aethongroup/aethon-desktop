#!/usr/bin/env bash
# A gh that answers from a scenario file, so a release gate can be proved without a repository.
#
# Why this exists. publish-gate.sh decides whether a release becomes public, and until now nothing could run it
# without a real release: every branch was reachable only in production, so every branch was proved by shipping.
# The gate's own comments record what that cost - 5.87.0 went public by hand because the check could never pass.
#
# The scenario is a directory named by GH_STUB_DIR:
#   <dir>/responses   one line per call, in order: <argv pattern>\t<exit>\t<stdout file or ->
#                     the first line whose pattern is a substring of "$*" answers that call and is consumed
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
      grep -vFx -- "$line" "$DIR/responses" > "$DIR/responses.tmp" && mv "$DIR/responses.tmp" "$DIR/responses"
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
CODE=$(printf '%s' "$LINE" | cut -f2)
BODY=$(printf '%s' "$LINE" | cut -f3)

if [ "$CODE" != "0" ]; then
  [ "$BODY" = "-" ] || cat "$DIR/$BODY" >&2
  exit "$CODE"
fi
if [ "$BODY" = "-" ]; then exit 0; fi
if [ -n "$JQEXPR" ]; then
  jq -r "$JQEXPR" < "$DIR/$BODY"
else
  cat "$DIR/$BODY"
fi
