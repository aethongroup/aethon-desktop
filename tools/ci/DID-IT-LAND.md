# Did it land

A push route changes hands at the worst possible moment - a rebuild, a lost credential, a lane going quiet - and
the question that follows is always the same: did everything I sent land? On 2026-12-30 that question was answered
by reading a whole night's transcript and testing thirty commits by hand, three hours after a patch had gone
missing. It is one command now.

```
tools/ci/did-it-land.sh --repo DIR --branch origin/main --commits FILE
tools/ci/did-it-land.sh --repo DIR --branch origin/main --patch FILE
tools/ci/did-it-land.sh --repo DIR --stamp https://host/build.json
```

**Commits.** One sha per line in `FILE`; blank lines and `#` comments are ignored. Each line prints `LANDED` (an
ancestor of the branch), `NOT-LANDED` (in this clone, not on the branch - the case a lost push looks like), or
`UNKNOWN` (this clone has never seen the object: a sha that was never pushed, which is itself the answer when the
sender still holds the bytes). Exit 1 if any line is not `LANDED`.

**A patch.** A patch is not a commit, so ancestry cannot answer for it. This prints the patch's sha256 and whether
it still applies clean to the branch tip: `APPLIES-CLEAN` or `DOES-NOT-APPLY` with the reason. A patch that has
already landed does not apply any more, and that is the honest answer - check the commit list for the landing.

**A stamp.** For a repository this machine cannot read, `--stamp` prints the live build stamp and says what it is
worth in the same breath: a stamp corroborates that a publish happened, and it never proves a commit. A private
repository turns the presence check into an inference; record it as accounted for by the lane that cut it, not as
a tree check.

## The procedure, when a route changes hands

1. Fetch the branch, and note its tip - the answer is only true for the tree you read: `git fetch origin main`,
   `git rev-parse --short origin/main`.
2. Put every sha you believe you sent in a file and run `--commits`. `UNKNOWN` lines are the ones to ask about
   first: they were never in this clone, so nothing here can say they landed.
3. For each patch still in hand, run `--patch`. `APPLIES-CLEAN` means those bytes are not in the tree yet;
   `DOES-NOT-APPLY` after a landing is expected, so cross-check the commit list before re-sending.
4. For a private repository, `--stamp` the host and write down what the lane that cut it reported. Say
   "accounted for by that lane" rather than "landed".
5. Anything still in doubt goes back to its author for a re-send, with the patch's sha256 so the re-send can be
   verified rather than hoped for.
