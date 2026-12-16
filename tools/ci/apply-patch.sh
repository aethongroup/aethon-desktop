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

# every path the patch names, as it names them (b/... is the post-image)
mapfile -t paths < <(sed -n 's|^+++ b/||p' "$patch_file" | sort -u)
[ "${#paths[@]}" -gt 0 ] || { echo "FAIL: the patch names no paths, so there is nothing to verify" >&2; exit 2; }

before=()
for p in "${paths[@]}"; do
  if [ -f "$p" ]; then before+=("$(sha256sum "$p" | cut -d' ' -f1)"); else before+=("ABSENT"); fi
done

git apply "${apply_args[@]}" "$patch_file" || { echo "FAIL: git apply refused $patch_file" >&2; exit 1; }

changed=0
for i in "${!paths[@]}"; do
  p="${paths[$i]}"
  now="ABSENT"; [ -f "$p" ] && now="$(sha256sum "$p" | cut -d' ' -f1)"
  if [ "$now" = "${before[$i]}" ]; then
    echo "FAIL: $p is byte identical after applying $(basename "$patch_file") - the patch did not land there" >&2
  else
    changed=$((changed+1))
  fi
done
[ "$changed" -gt 0 ] || { echo "FAIL: $(basename "$patch_file") changed nothing; it was already present or is reversed" >&2; exit 1; }
echo "applied $(basename "$patch_file"): $changed of ${#paths[@]} named path(s) changed"
