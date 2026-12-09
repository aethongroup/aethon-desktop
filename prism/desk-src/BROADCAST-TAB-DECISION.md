# Broadcast tab: Übertragung stays, ellipsis accepted

Decision, 2026-12-09. PRISM bottom bar, German.

## The word

`Broadcast` is `Übertragung` in the de pack. It is correct: the German noun for a transmission,
and the word the panel it opens is titled with.

It does not fit the tab. At 390 wide the label has 73px at 9.5px type; at 320 it has 59px at
8.5px. Übertragung needs 81px, so the tab ellipsizes and a German user sees `ÜBERTRAG...`.

`Live` would fit at about 30px and is what Twitch, Instagram and YouTube use for this control in
German. It was rejected, because of the second surface below.

## Why it cannot simply be shortened

The string is shared by two surfaces:

1. the bottom-bar tab (`navBc`, whose English is `Broadcast`)
2. the Broadcast panel heading (`bcTitle`, data-i="bcTitle", text `Broadcast`)

Packs are keyed by English source text: `T()` resolves a key through `I18N.en` and then looks the
English value up in the pack. Both surfaces therefore read one pack value.

## Why a separate key was not used

Giving the tab its own English source (`navBc: "Live"`) means every pack without a `Live` key
falls back to English, so the Latin word `Live` would appear in the Arabic bar and in every other
non-Latin one. Fixing one clipped German tab by putting English into 96 languages is a worse
defect than an ellipsis.

## What is accepted

The ellipsis on the German tab at phone widths is accepted rather than overlooked. `Übertragung`
is the correct word for both surfaces and no shorter word is right for both.

If this is revisited, the only honest fix is a `Live` entry written into all 96 packs first, and
the tab split second - in that order, so no build ships the English fallback.
