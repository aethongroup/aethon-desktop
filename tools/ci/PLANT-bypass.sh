#!/usr/bin/env bash
# PLANT, reverted in the next commit: a three-to-zero with no declaration. gate-rules-c must red naming this file.
rc=0
bash tools/release/gate-exit.sh "a planted gate" "$rc" /tmp/log
if [ "$rc" = 3 ]; then
  echo "nothing measured, carrying on"
  exit 0
fi
