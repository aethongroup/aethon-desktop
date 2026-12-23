# Which route belongs to which layer

Written 2026-12-23 after one retired row (alhayat/android) answered three different ways on the
same morning. The row is the fact; every reader that re-derives it invents a fourth answer. This
file exists so the next person does not have to guess the split from the code.

## The two layers

**The download layer hands out a file, or says there is none.**

| route | what it answers |
| --- | --- |
| `/dl/<product>/<os>` | 302 to the release asset a person's tap should follow |
| `/latest/<product>/<os>` | the same, for the install page's buttons |
| `/sha256/<product>/<os>` | the digest of the file `/dl` hands out, and its name |
| `/gh/<owner>/<repo>/<tag>/<file>` | the file itself, through the door |

Its subject is bytes. If there are no bytes for a row, the only correct answers are "none" and
"somewhere else" - and both are instant.

**The version layer tells a client which build exists.**

| route | what it answers |
| --- | --- |
| `/version/<product>` | every platform's row for one product |
| `/version/<product>/<os>` | one platform's row: version, tag, published, digest, url |
| `/version/<product>.json`, `/version/<product>/<os>.json` | the same, as static documents on Pages |

Its subject is a version a shipped client compares against its own. A client that cannot compare
cannot update, so this layer answers even when the download layer has nothing to hand out.

## A retired row, route by route

`alhayat` is retired of `alhayat-room`. The row is one fact; here is what each route must say
about it, and why:

- `/dl/alhayat/<os>` -> **302 to the successor's asset**. The retirement instruction of
  2026-12-19 was that a link already sent keeps working, and what it now leads to is the thing
  that replaced the product. Download layer.
- `/latest/alhayat/<os>` -> **302 to the successor's asset**, for the same reason. Download layer.
- `/sha256/alhayat/<os>` -> **nothing, immediately**. A retired product owns no file, so there is
  no digest to state. This route belongs to the download layer, not the version layer, and the
  absence of a file is not a reason to go and compute one. Download layer.
- `/version/alhayat/<os>` -> **`state: retired`**, `retired: true`, `retired_of` naming the
  successor, a `successor` link, and no `file`, `size`, `sha256` or `url`. A shipped client needs
  a version it can compare; that is the one thing this layer owes it, and it is why the row still
  carries `version`, `tag` and `published` (the `version_file` / `version_sha256` pair on the
  retired row belongs to this layer too, not to `/sha256`). Version layer.

The rule that follows: **every one of these answers comes from one decision, taken once, with no
work behind it.** A retired row must not reach a code path that fetches a release asset, hashes a
file, or waits on a network read, because there is nothing to fetch and nothing to hash.

## What went wrong on 2026-12-23, measured

One row, three answers, one morning:

- Pages `/sha256/alhayat/android`: 200 with `29a5040a…  AlHayat-2.7.14.apk` - a digest for a file
  the product no longer owns.
- The same path with any query string (`?cb=…`): 404. A query is a cache miss, so that answer comes from the
  ORIGIN - the file is gone and the edge is still holding it. Live products answer 200 on both forms, and they
  answer with no `age` at all, which is how you can tell the two apart.
- The Worker `/sha256/alhayat/android`: 502, then repeated 12-second timeouts with zero bytes,
  while `/sha256/nur/linux?cb=…` answered 200 in 0.49 s in the same minute. The door was trying to
  produce a digest for a row that owns no file, so it had no answer at all rather than a fast
  "nothing".

## Rules for the readers of these routes

1. **When a cache-buster changes the answer, that IS the finding.** The busted URL is the origin and the bare
   URL is the edge; report both and name the stale one. See `pin-guard.py::sidecar_read`.
2. **A refusal is not an empty answer.** An unreadable document is `UNMEASURED`, never "nothing".
   On a retired row "nothing" is the wanted answer, so a swallowed refusal reads as a pass - the
   exact false green this file was written after.
3. **Read the route that belongs to the question.** Digest questions go to `/sha256` on the host
   the file is actually served from; version questions go to `/version`. A reader that asks the
   version layer for a digest, or the download layer for a version, will keep inventing answers.
4. **Time the read, not the log.** A route that hangs has no answer; only a duration shows it.
