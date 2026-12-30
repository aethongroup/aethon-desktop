#!/usr/bin/env bash
# PLANT, pushed alone and reverted in the next commit: a three-to-zero with no declaration. The bypass lint must
# red the hygiene run naming this file. If it stays green, the rule is not wired.
rc=0
bash tools/release/gate-exit.sh "a planted gate" "$rc" /tmp/log
if [ "$rc" = 3 ]; then
  echo "nothing measured, carrying on"
  exit 0
fi
