# The three languages, and what "translated" means here

His words, 2026-12-23 23:51: «لغة البرنامج هي عربي وانجليزي وفرنساوي بس». Three languages, not ninety-eight - the
multi-locale rule that governs the other products does not apply to Al-Hayat.

- **ar** is the reference. The product was written in Arabic, by him, for a centre licensed by the Ministry of Labour.
  Where English and French disagree with the Arabic about what a button does, the Arabic is right.
- **en** exists.
- **fr** exists since 2026-12-25, written by the language lane: the same 259 keys as `ar`, plus the picker's own
  label. It is **unreviewed** - no native reader has been through it yet, so it is machine-free but not vouched for,
  and the review debt is carried in the lane's reports until it is paid. (This paragraph said 120 strings until
  2026-12-25; the `ar` object had grown to 259 and nobody had recounted.)

## The register for French

It is a school's French, not a tourist's. The reader is a student at a training centre in Egypt and, behind them, a
member of staff: `s'inscrire`, `se connecter`, `leçon`, `exercice`, `matière`, `emploi du temps`, `bulletin`. Not
`cours en ligne`, not `plateforme`, not `apprenant`. Keep the app's own voice: short, plain, no exclamation marks, no
marketing. A button says what it does in one or two words.

## The rule that keeps it honest

The language picker shows a language only when that language's key set is complete. A button that leads to English
under a French label is worse than two honest buttons, so a build check compares the key sets of every language object
in `i18n.js` and fails when one is missing a key. The check is the promise; the button is the consequence.

That check is `check/i18n-langs.mjs`, and it runs in `build.sh`. It refuses: a picker language with no block, a block
the picker does not list, a key the reference has and another language lacks (named), a key the page asks for by name
that a block lacks, a block with no `dir`, an empty value, and a block with no label for a language the picker draws.
It carries a planted case for each rule (`--self-test`), and it exits 3 when it read no blocks rather than printing a
green line over nothing.

## Scope

The whole app, including the door and the login screen. A French visitor reading the sign-in screen in Arabic is the
same defect in a different place.
