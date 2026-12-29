# v5.162.43 — the build id belongs in the release, and two red tests stop being red

## What shipped

Nothing a person will see on screen. This release exists because the tree changed and its carriers did not,
and a version with two ids is worse than a version that waits a day.

- **The dictionary alias import carries its attribute.** `src/i18n.js` imported `key-aliases.json` without
  `with { type: 'json' }`. Node 22 refuses that outright, which is why `test-v520.mjs` had been red since the
  requirement landed: the suite could not even load the module. The import is fixed, and the built bundle is
  the only shipped byte that changes.
- **The build id is restamped and committed with it.** The tree derived v82bfbc7af012 while `sw.js`,
  `index.html`, `manifest-files.json` and `version.json` still carried v125da7e8b5c4 — the same length, a
  different id, which is exactly what the invariant's "different bytes, 34458 vs 34458" reports. The build was
  right and the carriers belonged in the release; the restamp is here, in the commit that made the change.
- **`tools/release/release-artifacts.mjs`.** A version with no changelog, or with no complete zip packed from
  its own tree, is not a release. The tool refuses and names which of the two is missing, and when the zip is
  absent it names the newest one it found, so "one version behind" is visible rather than inferred.

## Tests

The suite is 53 of 53, with no known failures for the first time in this lane.

- `test-v520.mjs` — fixed by the import attribute above.
- `test-v527.mjs` — the source had been hardened to read `response.text()` before parsing, and the test's fetch
  stub answered only `json()`. The source was right and the stub was stale; the stub now answers both, and no
  assertion was weakened. A real failure had been invisible inside that red.
- `test-v5162-36-measure.mjs` — its fixture was pinned to 28 Dec with a request expiring in one day. On 29 Dec
  that request had expired, the risk panel drew four rows instead of five, and it read as a layout regression.
  The fixture follows the clock now, as the page under test does.

## Not tested, and said plainly

Nothing here was rendered or looked at: no pixel of this release changes, and the only shipped byte is the
i18n import in the bundle. The invariant job is the proof that matters for it, and it is green on this commit.

## Numbering

5.162.43 on the live line, after 5.162.42 (the Arabic-keyboard shortcuts). The desk bundle's six remaining
"(s)" strings are still the next feature release.
