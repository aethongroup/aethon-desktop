# v5.162.42 — the shortcuts work on a keyboard that is not English

## What shipped

Every shortcut in the launcher was matched on `e.key` — the letter the keyboard's layout produces. On an
Arabic keyboard Ctrl+K arrives as Ctrl+ن, Alt+W as Alt+ص and Alt+Q as Alt+ض, so not one of them fired.

- **The shortcuts read the position on the keyboard, not the letter.** A single normaliser reads `e.code` —
  `KeyK`, `KeyW`, `KeyQ` — which is the same physical key under every layout, and falls back to `e.key` only
  for a WebView that reports no code. Every shortcut in the launcher goes through it.
- **What works on any layout now:** Ctrl+K (or Cmd+K) opens the start menu, Alt+W closes the focused window,
  Alt+Q cycles the windows. The window-move shortcuts keep `e.key`, because an arrow is an arrow everywhere.
- **The six desktop styles and the TV surface changed with it**; each carried its own copy of the comparison.

## Tests

`scripts/test-v5162-42-keys.mjs`, 4 groups, against the real launcher in Chrome: an Arabic letter with
`code: 'KeyK'` opens the start menu, the same key closes it, a Latin `k` on `code: 'KeyQ'` does not open it,
and the bare key without the modifier does not. The fixture was proved able to say no: with both normalisers
deliberately broken it fails at the first assertion, and on the tree it passes.

## The commit the build was cut from

The served build's `source_commit` is a restamp whose message names the keyboard fix and whose diff contains
only carriers. The fix is fe21a3a, one commit earlier. `tools/release/stamp-message.mjs` now refuses a
carrier-only commit whose message reads as a change: a stamp says `restamp: <id> for <version>`.

## Numbering

5.162.42 on the live line, after 5.162.41.
