# A workflow run does not name its product

Written 14 Dec 2026, after eleven FERRY desktop failures were attributed to a missing
`tools/release/icon-png-check.py` that was in the tree the whole time.

## The shape

One repository carries several products, and the shared workflows are dispatched per product:
`desktop-release.yml` runs for EON, for Al-Hayat, for FERRY, with the product in an input, not in the
workflow's name. The run list shows the workflow and the branch. It does not show the product.

So a run list reads like this, and every row looks the same:

    desktop-release.yml   main   failure   09:50Z
    desktop-release.yml   main   failure   09:31Z
    desktop-release.yml   main   failure   08:54Z

Those three are EON's. They failed on "the release carries no asset matching .dmg" and on a tag that
was not on the remote after the ref was created. None of them is about FERRY, and none of them says so
anywhere a reader would look first. A summary built from the workflow name attributes another
product's failure to whichever lane is being discussed, and the lane then goes looking for a fault
that is not there.

The same window also held FERRY's own failures, which were real and were two other things: a
VERSION-ORDER with two lines in it, and a release note that could not name the committed tree its
package was built from.

## What it cost here

An hour of a lane chasing a file that was present on both branches, executing on all three platforms -
the check prints its own SyntaxWarning, which only a script that ran can print. The claim was plausible
and came from a trusted summary, which is what makes this shape expensive: nobody doubts a summary
that names a file.

## What to do instead

- Attribute a run by its product, not its workflow: the tag it creates (`ferry-v*`, `eon-desktop-v*`),
  the release it names, or the artifact names in its log. If none of those is in the summary, the
  summary has not established which product the run was for.
- Read the failing line, not the workflow name. `grep "##\[error\]\|FAIL:" <job>.txt` and the line
  above it names the check that stopped the run.
- When a lane is told a file is missing, look for the file before writing it. `git cat-file -e
  <sha>:<path>` on the commit the run built answers it in one command, and it is the same command on
  every branch.

**Earned by:** FERRY desktop runs 49229073050 to 49257324762, 14 Dec 2026, and the four
`desktop-release.yml` runs on main in the same window that belonged to EON.
