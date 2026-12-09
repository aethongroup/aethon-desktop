# v5.126 — desktop update card

## What shipped
An update card in About, shown only where the desktop shell exposes window.aethonDesktop. States:
idle, checking, no offer, available (Version {v} is available. / Download / Later), downloading with
a progress bar, ready (Install and restart / Later), offline, no release for this system, and a
failed line that names a checksum mismatch. It subscribes to update:progress.

## Defects this build found and fixed
1. Placeholders destroyed by the isolate pass: t('Version {v} is available.') returned "{⁦v⁩}" in
   Arabic, so the substitution never matched. Added tf(key, vars), which substitutes after
   isolation, tolerates the marks, and isolates the substituted value.
2. Untranslated fallbacks rendered backwards in RTL, because each Latin run was isolated separately
   and the runs then ordered right-to-left. t() now isolates an untranslated fallback as one run.
   This affects every untranslated value in every RTL locale, not just the card.
3. Buttons used a class the app does not have and rendered as raw UA buttons. Now cta and ghost.

## Coverage, stated plainly
The card's copy is new: 12 keys, 1,164 locale-key pairs, untranslated in all 97 locales. It ships
in English everywhere until the next translation window, which is acceptable for a build or two and
is pinned in .untranslated-baseline.json (313 -> 1,477 findings). The scanner now also reads t()/
tf()/x() keys from src, which is how these 1,164 were visible at all.

Verified: en and ar at 360px with the bridge stubbed to preload.js's exact shape - available,
downloading (bar at 47%, line "Downloading… 47%"), ready. Arabic mirrors correctly.
Not verified: the download and checksum path end to end, which needs a machine where shell.openPath
can run.
