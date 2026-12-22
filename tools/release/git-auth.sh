#!/usr/bin/env bash
# git with the token in an HTTP header on the command line, never in a URL.
#
# WHY. A remote URL carrying a token is written into the clone's .git/config, and a .git/config is
# copied by caches, archives and artifact steps without anyone deciding to. Measured 2026-12-22: ten
# workflows cloned or pushed with https://x-access-token:$TOKEN@github.com/..., and every clone they
# made held a push-capable token in .git/config. The two shapes that leave nothing behind are an
# Authorization header passed with -c on the command line (this) and GIT_ASKPASS for a push.
#
# usage: tools/release/git-auth.sh TOKEN <git args...>
#   tools/release/git-auth.sh "$TOKEN" clone --depth 1 https://github.com/aethongroup/eon.git eon
#   tools/release/git-auth.sh "$TOKEN" push -f https://github.com/aethongroup/x.git HEAD:branch
#   tools/release/git-auth.sh "$TOKEN" ls-remote https://github.com/aethongroup/x.git refs/heads/main
#
# The header is built here and never echoed. An empty token is refused rather than passed on: git
# would then prompt, and a prompt in CI is a hang that reads as a network problem.
set -uo pipefail
TOK=${1:-}
if [ -z "$TOK" ]; then
  echo "git-auth: no token given, so nothing was run" >&2
  exit 2
fi
shift
[ "$#" -gt 0 ] || { echo "git-auth: no git command given" >&2; exit 2; }
HDR="AUTHORIZATION: basic $(printf 'x-access-token:%s' "$TOK" | base64 -w0)"
exec git -c "http.https://github.com/.extraheader=${HDR}" "$@"
