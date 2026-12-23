# The three languages, and what "translated" means here

His words, 2026-12-23 23:51: «لغة البرنامج هي عربي وانجليزي وفرنساوي بس». Three languages, not ninety-eight - the
multi-locale rule that governs the other products does not apply to Al-Hayat.

- **ar** is the reference. The product was written in Arabic, by him, for a centre licensed by the Ministry of Labour.
  Where English and French disagree with the Arabic about what a button does, the Arabic is right.
- **en** exists.
- **fr** does not exist yet. It is 120 strings (the key count in the `ar` object), a translation job rather than a
  third button.

## The register for French

It is a school's French, not a tourist's. The reader is a student at a training centre in Egypt and, behind them, a
member of staff: `s'inscrire`, `se connecter`, `leçon`, `exercice`, `matière`, `emploi du temps`, `bulletin`. Not
`cours en ligne`, not `plateforme`, not `apprenant`. Keep the app's own voice: short, plain, no exclamation marks, no
marketing. A button says what it does in one or two words.

## The rule that keeps it honest

The language picker shows a language only when that language's key set is complete. A button that leads to English
under a French label is worse than two honest buttons, so a build check compares the key sets of every language object
in `i18n.js` and fails when one is missing a key. The check is the promise; the button is the consequence.

## Scope

The whole app, including the door and the login screen. A French visitor reading the sign-in screen in Arabic is the
same defect in a different place.
