#!/usr/bin/env bash
# Wait for every platform's asset to be in the draft release, but stop the moment a sibling leg is red.
#
# Publishing is shipping: one release serves every platform's route, so it is published only once every
# platform's asset is inside it. The wait for that is right. Waiting 90 checks for a sibling that has
# already failed is not: a failed job does not un-fail, and the loop then ends in silence after 45 minutes
# instead of saying what is wrong. Run 48703631714 sat in exactly that shape.
#
# Three outcomes, and the message says which:
#   all needed assets present      -> exit 0, the caller publishes
#   a sibling concluded failure    -> exit 1 immediately, naming its run id and conclusion
#   checks exhausted, nobody red   -> exit 1, printing the asset state and any sibling that never started
# A sibling with no run since this one started is a different condition from a red one, and it is printed
# as such ("has not started") rather than being read as a failure.
#
# usage: publish-wait.sh --tag TAG --need .exe,.AppImage,.deb [--checks 90] [--interval 30]
#                        [--siblings lucid-build-mac.yml,lucid-build-linux.yml] [--since ISO8601]
set -uo pipefail

tag=""; need=""; checks=90; interval=30; siblings=""; since=""
while [ $# -gt 0 ]; do
  case "$1" in
    --tag) tag="$2"; shift 2 ;;
    --need) need="$2"; shift 2 ;;
    --checks) checks="$2"; shift 2 ;;
    --interval) interval="$2"; shift 2 ;;
    --siblings) siblings="$2"; shift 2 ;;
    --since) since="$2"; shift 2 ;;
    *) echo "FAIL: unknown argument $1"; exit 1 ;;
  esac
done
[ -n "$tag" ] || { echo "FAIL: nothing was compared: no --tag was given"; exit 1; }
[ -n "$need" ] || { echo "FAIL: nothing was compared: no --need was given"; exit 1; }
repo="${GITHUB_REPOSITORY:-aethongroup/aethon-desktop}"

if [ -z "$since" ]; then
  if [ -n "${GITHUB_RUN_ID:-}" ]; then
    # A run whose createdAt cannot be read widens the window rather than narrowing it: the line below
    # turns the empty read into 1970, and seeing more runs cannot make this wait report a publish that
    # did not happen.
    # no-fail: a failed read widens the window, and the next line is what turns the empty value into it.
    since="$(gh run view "$GITHUB_RUN_ID" --repo "$repo" --json createdAt --jq .createdAt 2>/dev/null || true)"
  fi
  [ -n "$since" ] || since="1970-01-01T00:00:00Z"
fi
echo "publish-wait: tag=$tag need=$need watching since $since; siblings=${siblings:-none}"

not_started_printed=""
for i in $(seq 1 "$checks"); do
  # This is the poll. An empty read is either the release not existing yet or the call failing, and both
  # are the state the loop exists to wait out: the emptiness is what `missing` reports below, so
  # discarding the message loses no verdict.
  # no-fail: the emptiness is the thing being waited for and is reported by `missing` on this pass.
  names="$(gh release view "$tag" --repo "$repo" --json assets --jq '.assets[].name' 2>/dev/null || true)"
  missing=""
  for ext in ${need//,/ }; do
    printf '%s\n' "$names" | grep -q -- "$ext\$" || missing="$missing $ext"
  done
  if [ -z "$missing" ]; then
    echo "every needed asset is in $tag after $i check(s): $need"
    exit 0
  fi

  if [ -n "$siblings" ]; then
    for wf in ${siblings//,/ }; do
      line="$(gh run list --repo "$repo" --workflow "$wf" --limit 10 \
                --json databaseId,status,conclusion,createdAt \
                --jq "[.[] | select(.createdAt >= \"$since\")] | sort_by(.createdAt) | last | \"\\(.databaseId // \"-\") \\(.status // \"-\") \\(.conclusion // \"-\")\"" 2>/dev/null || true)"
      id="$(printf '%s' "$line" | awk '{print $1}')"
      st="$(printf '%s' "$line" | awk '{print $2}')"
      cc="$(printf '%s' "$line" | awk '{print $3}')"
      if [ -z "$id" ] || [ "$id" = "-" ]; then
        case "$not_started_printed" in *"$wf"*) ;; *)
          echo "waiting: $wf has not started a run since $since, so nothing about it can be measured yet"
          not_started_printed="$not_started_printed $wf" ;;
        esac
      elif [ "$cc" = "failure" ] || [ "$cc" = "cancelled" ] || [ "$cc" = "timed_out" ]; then
        echo "BLOCKED: $wf run $id concluded $cc, so $tag cannot complete. Nothing is published; the release stays a draft."
        echo "         the leg to read: https://github.com/$repo/actions/runs/$id"
        exit 1
      fi
    done
  fi

  echo "waiting for:$missing (check $i/$checks)"
  sleep "$interval"
done

echo "FAIL: $tag never received every platform's asset in $checks checks; missing:$missing"
echo "      the release is left as a draft so nothing half-served is published"
exit 1
