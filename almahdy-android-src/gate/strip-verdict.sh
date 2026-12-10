#!/usr/bin/env bash
# What a run of cold starts means when the poll for the app's own opening mark runs out.
#
#   strip-verdict.sh <attempts> <judged> <refused> <timeout seconds>
#
# `judged` counts the strips the judge could actually read: it saw a launch and said whether the
# mark was in it. `refused` counts the strips it would not read at all - too late, too thin, or no
# launch in them. Only a judged strip can say the mark never painted. A set of nothing but refused
# strips says the instrument failed, and it must not come out as a red: run 48486379076's Android 11
# leg refused all 14 of its strips and then reported "the app's own opening mark never appeared in
# any of the 14 cold starts", over frames it had never accepted as a launch.
set -u
A=${1:?attempts}; J=${2:?judged}; R=${3:?refused}; T=${4:?timeout}
case "$A$J$R$T" in *[!0-9]*) echo "strip-verdict: not numbers: $*" >&2; exit 2 ;; esac
if [ "$J" = "0" ]; then
  echo "COULD NOT RUN: none of the $A cold starts produced a strip that could see the launch - all $R were refused before they judged anything (the reason is printed above each attempt), so this leg has no photograph of a launch to read. A red here would say the opening mark never paints, and nothing here ever photographed a launch to say that from"
  exit 3
fi
echo "FAIL: the app's own opening mark never appeared in $J cold start(s) whose strip saw the launch, out of $A attempts in ${T}s ($R refused as late or thin); an opening mark that never paints is the regression this gate exists for"
exit 1
