#!/usr/bin/env bash
# Decide whether a payload may be packed: does the tree it packed carry the version it would claim?
#
# WHY THIS IS A FILE AND NOT A STEP. It lived inline in release-payload.yml, where a case cannot reach it -
# and on 2026-12-24 it read two empty values and wrote a story about them: "the payload would be published
# as 1.0.156 and holds the tree of unstamped. The site is serving , which is unstamped's build, so this run
# packed the cut BEFORE the one it names ... or this dispatch raced it." Every clause of that was invented.
# The site was readable and served 1.0.156; the tree's version.json said the literal "unstamped" because
# PRISM's build id is stamped at deploy and not in the tree. Two blanks compared, and a confident race
# reported. A check that cannot read its inputs must say "could not read", never compose a cause.
#
# Exit: 0 the tree carries the version this payload would claim.
#       1 a real disagreement between two values that were both read.
#       3 COULD-NOT-RUN - one of the inputs could not be read, so nothing was compared.
set -uo pipefail

TREE_VERSION_FILE=""
SITE_VERSION=""
WANT_VERSION=""
SITE_INFO_ONLY=""
while [ $# -gt 0 ]; do
  case "$1" in
    --tree-version-file) TREE_VERSION_FILE=${2:-}; shift 2 ;;
    --site-version)      SITE_VERSION=${2:-};      shift 2 ;;
    --want-version)      WANT_VERSION=${2:-};      shift 2 ;;
    --site-information-only) SITE_INFO_ONLY=1;     shift ;;
    *) echo "CANNOT RUN: unknown argument $1"; exit 3 ;;
  esac
done

# A version of "unstamped" is not a version. PRISM's page is stamped at deploy (products.json declares
# stamped_in_tree: false), so its tree says this word on purpose; comparing it with a real number produces
# a disagreement that describes nothing about the tree.
if [ -z "$TREE_VERSION_FILE" ]; then
  echo "COULD-NOT-RUN: no --tree-version-file was given, so which tree this payload holds was never named"
  exit 3
fi
if [ ! -f "$TREE_VERSION_FILE" ]; then
  echo "COULD-NOT-RUN: the packed tree has no version file at $TREE_VERSION_FILE, so the version it would claim cannot be read from the tree it holds"
  exit 3
fi
TREE_VERSION=$(sed -n 's/.*"version"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$TREE_VERSION_FILE" | head -1)
if [ -z "$TREE_VERSION" ]; then
  echo "COULD-NOT-RUN: $TREE_VERSION_FILE carries no readable \"version\" field, so this run cannot say which cut it packed"
  exit 3
fi
if [ "$TREE_VERSION" = "unstamped" ]; then
  echo "COULD-NOT-RUN: the packed tree at $TREE_VERSION_FILE says its version is \"unstamped\", which is what a tree stamped at deploy says on purpose. This run cannot tell which cut it packed, and it will not compare that word with a number."
  exit 3
fi

if [ -z "$WANT_VERSION" ]; then
  echo "COULD-NOT-RUN: no --want-version was given, so there is no claimed version to check the tree against"
  exit 3
fi

# THE SITE READ IS THE OTHER HALF, and an empty one is a failed read rather than a finding. When the site
# cannot be read, say so and name the read; the caller knows the URL and prints it.
if [ -z "$SITE_VERSION" ] && [ "$SITE_INFO_ONLY" != "1" ]; then
  echo "COULD-NOT-RUN: the site's version.json read returned nothing, so what the site serves was never measured - this is a failed read, not a disagreement"
  exit 3
fi

if [ "$TREE_VERSION" != "$WANT_VERSION" ]; then
  echo "FAIL: the payload would be published as $WANT_VERSION and holds the tree of $TREE_VERSION. The site is serving $SITE_VERSION. Both values were read, so this is a real disagreement between the tree and the version the payload would claim - nothing was packed into a release."
  exit 1
fi

if [ "$SITE_INFO_ONLY" = "1" ]; then
  echo "PASS: the packed tree says $TREE_VERSION and that is what this payload will claim; the site serves ${SITE_VERSION:-nothing readable} (information only for this product, which is packed from its run's own tree)"
else
  echo "PASS: the packed tree says $TREE_VERSION, the site serves $SITE_VERSION, and that is what this payload will claim"
fi
exit 0
