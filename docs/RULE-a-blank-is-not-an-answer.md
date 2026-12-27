# A blank is not an answer, and green is not all clear

THE RULE, ONCE. A check that could not look must say so in the same breath as it reports. A missing line, an empty
list, a zero, a skipped step, a cancelled measurement and a blank summary all render as the same thing to the next
reader - nothing to report - and that is the one reading they must never be given. If the instrument could not look,
the output says COULD-NOT-RUN and names what it could not read. If it looked and found nothing, the output says that
it looked and found nothing. Green never means "all clear" unless the run also states what it measured.

WHERE IT IS ALREADY SAID, in this repository, in nine places and nine sentences. Each of those now points here, so
the rule has one home and the incidents keep their own record:

- `.github/workflows/feed-freshness.yml` - a gap "reads exactly like 'nothing to do'".
- `.github/workflows/hygiene-full.yml` - "green never reads as all clear"; the count stays in the line.
- `.github/workflows/android-migration-gate.yml` - "A migration that reports keys=0, or never reports at all, fails".
- `.github/workflows/almahdy-android.yml` - "SKIPPED - which reads as a green tick in the run list over a version
  that was never published"; and "a heading that reads like a pass, which is worse than saying nothing".
- `.github/workflows/apk-self-update.yml` - how a gap reads as green.
- `.github/workflows/android-offline-frame.yml` - "A cancelled measurement is a gap that reads like" one.
- `.github/workflows/alhayat-room-android-selfupdate.yml` - the instrument could not look, "which is not a pass".
- `.github/workflows/almahdy-gate-store.yml` - "410 is not a pass".

WHY IT KEEPS BEING LEARNED AGAIN. Nine lanes paid for this separately because each found it in its own output and
wrote it down where it happened. The fix is not a tenth sentence; it is this file, and the pointers beneath the nine.
When a new case appears, add the pointer, not the paragraph.

## The other half: a notifier must never be the thing that stops telling you

Written after 2026-12-27, when following the first half of this rule produced the opposite failure.

The hygiene gate's receipt to issue #4032 had been posting 154 comments that promised "each row below names the file
and the line a check printed when it refused" and carried none, because it read three files no step wrote. The fix
was a guard: refuse to post when all three are empty. That guard obeyed "a blank is not an answer" exactly, and it
was still wrong. From the moment it landed, every red posted nothing at all - two runs went unreported - because on a
notifier the blank WAS the alarm: a receipt going silent is the only way a person learns that a red happened, and a
silent receipt tells them nothing happened.

So the rule has two halves and they are not the same rule:

- A CHECK that could not look must say so in the same breath as it reports. It fails closed, because a check that
  passes while measuring nothing is the defect this whole file is about.
- A PATH THAT EXISTS TO TELL A PERSON SOMETHING must never be the thing that stops telling them. It degrades out
  loud: it posts what it has, and when it has no rows it posts a row saying it could not read them. The fallback
  sentence is the alarm, not a blank.

A gate fails closed. A notifier degrades out loud. Before adding a guard to something, ask which of the two it is.
