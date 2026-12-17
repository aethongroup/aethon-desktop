#!/bin/bash
# Apply a patch and prove it changed the tree.
#
#   tools/ci/apply-patch.sh /path/to/thing.patch [--threeway]
#
# Why: on 2026-12-16 `git apply --3way` printed "Applied patch to X cleanly" for three files and wrote nothing, so a
# patch that never landed looked landed to every step after it. A report from the tool is not the measurement; the
# blobs are. So every path the patch names is hashed before and after, and an apply that leaves any of them byte
# identical is a failure with the paths named - that is a no-op apply, a reversed apply, or a patch already present.
set -uo pipefail
patch_file="${1:?usage: apply-patch.sh PATCH [--threeway]}"
shift || true
apply_args=()
[ "${1:-}" = "--threeway" ] && apply_args=(--3way)

[ -f "$patch_file" ] || { echo "FAIL: no patch at $patch_file" >&2; exit 2; }

# every path the patch names, as it names them (b/... is the post-image). A DELETION has no post-image: its
# +++ line is /dev/null and the only place the path appears is the --- line, so a reader that only looks at
# +++ b/ finds nothing to verify and refuses a patch that is nothing but a deletion - which is what
# 0083-dead-art-list-removed does. The deleted paths are tracked separately because their assertion is the
# opposite one: the file must be GONE afterwards, not changed.
mapfile -t paths < <(sed -n 's|^+++ b/||p' "$patch_file" | sort -u)
mapfile -t deleted < <(awk '/^--- a\//{a=$2} /^\+\+\+ \/dev\/null$/{print substr(a,3)}' "$patch_file" | sort -u)
if [ "${#paths[@]}" -eq 0 ] && [ "${#deleted[@]}" -gt 0 ]; then
  paths=("${deleted[@]}")
  deletion_only=1
else
  deletion_only=0
fi
[ "${#paths[@]}" -gt 0 ] || { echo "FAIL: the patch names no paths, so there is nothing to verify" >&2; exit 2; }

before=()
for p in "${paths[@]}"; do
  if [ -f "$p" ]; then before+=("$(sha256sum "$p" | cut -d' ' -f1)"); else before+=("ABSENT"); fi
done

git apply "${apply_args[@]}" "$patch_file" || { echo "FAIL: git apply refused $patch_file" >&2; exit 1; }

changed=0
for i in "${!paths[@]}"; do
  p="${paths[$i]}"
  if [ "${deletion_only:-0}" = "1" ]; then
    if [ -e "$p" ]; then
      echo "FAIL: $p is still here after applying $(basename "$patch_file"), which deletes it" >&2
    else
      echo "deleted $(basename "$patch_file"): $p is gone"
      changed=$((changed+1))
    fi
    continue
  fi
  now="ABSENT"; [ -f "$p" ] && now="$(sha256sum "$p" | cut -d' ' -f1)"
  if [ "$now" = "${before[$i]}" ]; then
    echo "FAIL: $p is byte identical after applying $(basename "$patch_file") - the patch did not land there" >&2
  else
    changed=$((changed+1))
  fi
done
[ "$changed" -gt 0 ] || { echo "FAIL: $(basename "$patch_file") changed nothing; it was already present or is reversed" >&2; exit 1; }
echo "applied $(basename "$patch_file"): $changed of ${#paths[@]} named path(s) changed"
