# v5.162.47 - the app starts: a stored mode nobody renders, a cover that called a running app dead, and the shell marker that never came off

5.162.46's web surface served bytes that were not these, so the fixes below could not ship under that
number. Everything moves to 5.162.47 together - site, desktop and Android - because a product live on two
numbers is the rule this repository keeps breaking.

## The blank screen
`body[data-desk]` hides the only home view (`body[data-desk] .home.os { display:none !important }`), and
`applyUi` set that attribute for any stored `omni.deskMode` that was not `classic`. Older builds kept a
boolean there, so `omni.deskMode` `"true"` reached the attribute, no desk renderer existed for the name, and
the product was an empty screen. `deskMode()` now returns the stored value only when it names a layout this
build renders, and `classic` otherwise.

Measured on cortex-datum, 2027-01-02: blank screen with `data-desk=true`, and the opening screen told the
person a file had failed to load. A fresh visitor was never affected; the state is the one older installs
carry.

## The sentence
The opening screen's eight-second backstop printed "CORTEX could not start: a file it needs did not load".
That is a cause it never checked: a desk shell renders into `#deskroot`, beside `#screen`, so a painted desk
read as an empty page. A visible `#deskroot` now counts as up, the sentence is only said when no desk
rendered, and it is taken back if the app arrives after it spoke. The words changed with the condition: it
now says the app has not shown itself, which is what was measured.

## The shell marker
`<html class="shell-pending">` carries the no-stylesheet identity, and `src/main.js` clears it when
`--shell-css` is non-empty. Nothing in the tree defined that property, so the marker never came off and
`structure.css` kept two theme colour blocks scoped away under `html:not(.shell-pending)`. The sentinel is
now defined in the sheet whose arrival it reports.

## Tests
- `tests/desk-mode-legacy.mjs`: `"true"`, `"orbit"` and nothing stored; the home view must be visible, the
  desk must render, and a working page is the control.
- `tests/desk-up-not-failed.mjs`: a painted desk must report up with no sentence, and an empty page must
  still say so without naming a cause.
- `tests/shell-sentinel-clears.mjs`: the marker clears when the sheet is on and stays when it is not.
- `tests/host-starts.mjs`: the same three facts against the deployed site, in a browser with nothing stored,
  with a legacy boolean, and with a real desk mode.
Each serves its own tree over http on an ephemeral port and resolves the site from its own location.
