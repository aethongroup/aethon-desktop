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
# A CLONE THAT ALREADY CARRIES A CREDENTIAL SENDS TWO AUTHORIZATION HEADERS, AND GITHUB ANSWERS 400.
#
# Measured 2026-12-30 on dl-worker-push-deploy's trailing-run step: actions/checkout persists
# http.https://github.com/.extraheader into the clone, this script added a second one with -c, and the read died with
# `remote: Duplicate header: "Authorization"` / `HTTP 400` / exit 128 - so the step's own guard fired on every run,
# four deploys in a row could not ask for their trailing run, and the site served bytes eighteen hours older than the
# tree while every one of those runs was red for a reason that had nothing to do with the deploy. Reproduced on a
# clean clone by setting that key and running this script: the same three lines.
#
# A -c flag cannot unset a key, only add a second one, so the clone's own value is removed first. Ours replaces it:
# the caller passed this token precisely because it is the credential the command needs.
HDR="AUTHORIZATION: basic $(printf 'x-access-token:%s' "$TOK" | base64 -w0)"
if git config --local --get-all http.https://github.com/.extraheader >/dev/null 2>&1; then
  git config --local --unset-all http.https://github.com/.extraheader >/dev/null 2>&1 || true
  echo "git-auth: removed the credential this clone already carried, so the request does not send two Authorization headers" >&2
fi
exec git -c "http.https://github.com/.extraheader=${HDR}" "$@"
