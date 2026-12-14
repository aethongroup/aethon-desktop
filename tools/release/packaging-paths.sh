#!/usr/bin/env bash
# Every path a packaging config names must resolve from where the packager resolves it.
#
# On 2026-12-14 a commit set deb.afterInstall to the bare name "after-install.sh" in three products.
# electron-builder resolves that key against the PROJECT directory, not build/, so each .deb build would
# have failed with ENOENT on work/after-install.sh - a defect that reaches a build only after everything
# before it has passed. This reads the configs and refuses before the packager runs.
#
#   tools/release/packaging-paths.sh [<package.json> ...]     (default: every *desk-src/package.json)
# Exit 0 all paths resolve; 1 a named path does not exist; 3 a config could not be read (not a verdict).
set -uo pipefail
say() { printf '%s\n' "$*"; }

check_one() { # <package.json>
  local f=$1 dir bad=0
  dir=$(dirname "$f")
  [ -f "$f" ] || { say "COULD-NOT-RUN: $f does not exist"; return 3; }
  local out
  out=$(python3 - "$f" <<'PY'
import json,sys,os
f=sys.argv[1]; d=json.load(open(f)); b=d.get('build') or {}
keys=[]
for sect in ('deb','nsis'):
    s=b.get(sect) or {}
    for k,v in s.items():
        if isinstance(v,str) and k in ('afterInstall','afterRemove','preInstall','preRemove','license','icon','include','script','installerIcon','uninstallerIcon'):
            keys.append(f"{sect}.{k}\t{v}")
for e in (b.get('extraResources') or []):
    if isinstance(e,dict) and isinstance(e.get('from'),str): keys.append("extraResources.from\t"+e['from'])
for k in ('icon','files'):
    pass
for line in keys:
    k,v=line.split('\t',1)
    if '$' in v or '{' in v: continue          # a pattern, not a path
    p=os.path.join(os.path.dirname(f), v)
    print(("OK" if os.path.exists(p) else "MISSING")+"\t"+k+"\t"+v)
PY
) || { say "COULD-NOT-RUN: $f could not be read as JSON"; return 3; }
  while IFS=$'\t' read -r st k v; do
    [ -n "${st:-}" ] || continue
    if [ "$st" = MISSING ]; then
      bad=$((bad+1)); say "  FAIL: $f names $k = $v, and $dir/$v does not exist (the packager resolves it from $dir)"
    fi
  done <<< "$out"
  [ "$bad" = 0 ] && say "ok: every path in $f resolves" || return 1
}

self_test() {
  local d bad=0 rc
  d=$(mktemp -d); mkdir -p "$d/good/build" "$d/bare" "$d/noicon/build"
  printf '#!/bin/sh\n' >"$d/good/build/after-install.sh"
  printf '{"build":{"deb":{"afterInstall":"build/after-install.sh"}}}' >"$d/good/package.json"
  printf '{"build":{"deb":{"afterInstall":"after-install.sh"}}}' >"$d/bare/package.json"
  printf '{"build":{"nsis":{"installerIcon":"build/icon.ico"}}}' >"$d/noicon/package.json"
  printf 'not json' >"$d/broken.json"
  rc=0; out=$(check_one "$d/good/package.json" 2>&1) || rc=$?
  if [ "$rc" = 0 ]; then say "self-test ok: a path that resolves passes"; else bad=$((bad+1)); say "self-test FAIL: good config refused: $out"; fi
  rc=0; out=$(check_one "$d/bare/package.json" 2>&1) || rc=$?
  if [ "$rc" = 1 ] && printf '%s' "$out" | grep -q 'afterInstall'; then say "self-test ok: a bare name that does not exist is refused, and the key is named"; else bad=$((bad+1)); say "self-test FAIL: bare name not caught (exit $rc): $out"; fi
  rc=0; out=$(check_one "$d/noicon/package.json" 2>&1) || rc=$?
  if [ "$rc" = 1 ] && printf '%s' "$out" | grep -q 'installerIcon'; then say "self-test ok: a missing icon is refused by key"; else bad=$((bad+1)); say "self-test FAIL: missing icon not caught (exit $rc): $out"; fi
  rc=0; out=$(check_one "$d/broken.json" 2>&1) || rc=$?
  if [ "$rc" = 3 ]; then say "self-test ok: an unreadable config answers 3, not a pass"; else bad=$((bad+1)); say "self-test FAIL: unreadable config answered $rc"; fi
  rm -rf "$d"
  [ "$bad" = 0 ] && say "PASS self-test" || say "FAIL self-test: $bad case(s)"
  return "$bad"
}

[ "${1:-}" = "--self-test" ] && { self_test; exit $?; }
files=("$@")
if [ ${#files[@]} -eq 0 ]; then
  mapfile -t files < <(ls -1 */desk-src/package.json */desk-src/*/package.json 2>/dev/null | sort -u)
fi
[ ${#files[@]} -gt 0 ] || { say "COULD-NOT-RUN: no packaging config was found, so nothing was checked"; exit 3; }
bad=0
for f in "${files[@]}"; do check_one "$f" || bad=$((bad+1)); done
[ "$bad" = 0 ] && say "every packaging path in ${#files[@]} config(s) resolves" || say "FAIL: $bad config(s) name a file that does not exist"
[ "$bad" = 0 ]
