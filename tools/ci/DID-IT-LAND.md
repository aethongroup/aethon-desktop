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

**A patch.** A patch is not a commit, so ancestry cannot answer for it. This prints the patch's sha256 and one of
three answers:

- `APPLIES-CLEAN` - these bytes are not in the tree and they fit it.
- `ALREADY-LANDED` - every line the patch adds is already on the branch, so it would apply them twice. The tool
  names the commit that put them there, found by asking git which commit introduced the patch's longest added
  line. This is a pass, not a failure: a landed patch cannot apply again, and the reader should not have to run a
  second command to learn that.
- `DOES-NOT-APPLY` - the branch does not carry these changes and they do not fit it either. That one is a real
  answer: re-cut against the tip the line names.

**A stamp.** For a repository this machine cannot read, `--stamp` prints the live build stamp and says what it is
worth in the same breath: a stamp corroborates that a publish happened, and it never proves a commit. A private
repository turns the presence check into an inference; record it as accounted for by the lane that cut it, not as
a tree check.

## The procedure, when a route changes hands

1. Fetch the branch, and note its tip - the answer is only true for the tree you read: `git fetch origin main`,
   `git rev-parse --short origin/main`. `--patch` REFUSES to answer from a checkout that is not the branch it was
   asked about: uncommitted changes, or a HEAD that is not the branch tip, are exit 3 with the condition named.
   `git apply --check` reads the working tree, so from a worktree that already has the patch applied the honest
   answer is "you are standing in it", not "it does not apply". `--allow-dirty` answers anyway and prints what that
   answer is worth in the same breath. `--commits` needs neither: it reads the object store.
2. Put every sha you believe you sent in a file and run `--commits`. `UNKNOWN` lines are the ones to ask about
   first: they were never in this clone, so nothing here can say they landed.
3. For each patch still in hand, run `--patch` from a clean checkout of the branch (or accept the caveat with
   `--allow-dirty`). `APPLIES-CLEAN` means those bytes are not in the tree yet;
   `ALREADY-LANDED` names the commit that landed them, so nothing is re-sent; `DOES-NOT-APPLY` means the change is
   in neither the tree nor the patch's reach, and it is the one to re-cut.
4. For a private repository, `--stamp` the host and write down what the lane that cut it reported. Say
   "accounted for by that lane" rather than "landed".
5. Anything still in doubt goes back to its author for a re-send, with the patch's sha256 so the re-send can be
   verified rather than hoped for.
