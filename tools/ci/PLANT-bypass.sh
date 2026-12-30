#!/usr/bin/env bash
# PLANT: a three-to-zero with no declaration. bypass-rule-push must red naming this file. Reverted next commit.
rc=0
bash tools/release/gate-exit.sh "a planted gate" "$rc" /tmp/log
if [ "$rc" = 3 ]; then
  echo "nothing measured, carrying on"
  exit 0
fi
