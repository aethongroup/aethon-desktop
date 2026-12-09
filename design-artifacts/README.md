# Design artifacts

Published artifacts, saved as they are served. There is no build step and no source
of record behind them: the bytes in this directory are the source of record. Each file
was fetched from its live URL and hashed, and the hash below is the hash of the file
next to it, so a change in either place shows up as a mismatch.

| artifact | live URL | bytes | sha256 | fetched |
| --- | --- | --- | --- | --- |
| datum-marks | https://datum-marks.pages.dev/ | 409,114 | `84c74823042efcd15cb07449ef01f124cf19afe570c2d29261743f49c753422a` | 2026-12-09 |
| datum-button-sheet | https://datum-button-sheet.pages.dev/ | 10,704 | `9b0b3bfa1321e3ee810a91487528a9683a032237de8a89e21a10cc640e437b39` | 2026-12-09 |

## External dependencies

- `datum-marks/index.html` references nothing outside itself.
- `datum-button-sheet/index.html` references `fonts.googleapis.com` (one stylesheet)
  and `fonts.gstatic.com` (two preconnects). The sheet renders in the browser without
  them, but the specimen text will fall back to system faces, so a saved copy is not
  pixel-identical offline. Nothing else is fetched.

Verify a copy:

    sha256sum design-artifacts/*/index.html
