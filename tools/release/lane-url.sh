#!/usr/bin/env bash
# A repository variable is written by a person, and a person may type the scheme or not.
#
# Measured 2026-12-15: vars.DL_WORKER_HOST is stored as https://aethon-dl.aethongroup.workers.dev, and
# alhayat-pointer-site.yml prefixed https:// to it, so the lane was asked at
# "https://https://aethon-dl.aethongroup.workers.dev/version/alhayat/android". curl answered
# "Could not resolve host: https", the retry loop ran its ten minutes, and the run ended
# COULD-NOT-MEASURE - a pointer not written, for a variable that was correct all along.
#
# So: one function that takes the variable and a path, and answers a URL with exactly one scheme.
#   lane_url "$DL_WORKER_HOST" /version/alhayat/android
lane_url() { # lane_url <host-or-url> <path>
  local h=${1-} p=${2-}
  [ -n "$h" ] || { echo "lane_url: no host was given" >&2; return 2; }
  h=${h#https://}; h=${h#http://}
  h=${h%/}
  case "$p" in
    /*) ;;
    *) p="/$p" ;;
  esac
  printf 'https://%s%s\n' "$h" "$p"
}
