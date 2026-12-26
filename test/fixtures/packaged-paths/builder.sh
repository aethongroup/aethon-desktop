#!/usr/bin/env bash
# the copy a producer record points at
cp -r src-dir out/missing-dir || { echo "FAIL: nothing to copy"; exit 1; }
test -d out/missing-dir || { echo "FAIL: the copy did not land"; exit 1; }
