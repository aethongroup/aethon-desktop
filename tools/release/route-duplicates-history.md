# The route-duplicates table: what is baseline and what is growth

The duplicate report (`tools/release/route-freshness.py`) names every file name that appears in more
than one release with different bytes. It compares the table this run read against the previous run's
table, restored from the `route-duplicates-*` cache, and fails when a name **enters** a class.

## 2027-01-02: the baseline was reset, deliberately

The pre-rename alhayat-room helper names entered a duplicate class on 2027-01-02 when the product's
assets took the Al-Hayat.Room spelling; releases before that date carry the old names and are history,
not growth.

The four names, each present in three releases cut before the rename - alhayat-room-desktop-v1.5.335
(2026-12-28), v1.5.352 and v1.5.354 (both 2027-01-01) - with different bytes under one name:

- `alhayat-linux-unblock.sh`
- `alhayat-linux-unblock.txt`
- `alhayat-windows-unblock.cmd`
- `alhayat-windows-unblock.txt`

From 1.5.363 the release carries `Al-Hayat.Room-linux-unblock-<version>.sh` and its siblings, so this
class is closed: no cut after the rename can add to it.

Run 53267112657 (2 Jan 2027) read 32 payload and 94 installer/other duplicates, printed the growth,
and saved its own table under cache key `route-duplicates-53267112657`. That save IS the reset: the
next run restores it as the previous table, so these four names are in the baseline rather than in the
diff. Anything that enters a class from 2027-01-02 onward still fails, which is the point of the reset
- the class is closed in a line a person reads, not absorbed into a number nobody looks at.

The three older releases were not touched. A published tag is not rewritten, and deleting a helper
asset from one would change what somebody who already downloaded it can find.
