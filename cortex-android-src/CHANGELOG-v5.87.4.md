# v5.87.4 (Android): the number moves, the app does not

## What changed on Android
Nothing. There is no content change in this build. It exists so the desktop and Android carry one number:
the desktop 5.87.4 fixes a packaging defect that made the 5.87.2 and 5.87.3 desktop builds fail on start
(a file the updater loads was left out of the package), and the version moved on both lines rather than
letting them drift apart.

## What is not in this build, said plainly
The desktop fix is not here. Android has no packaged JavaScript shell and was not affected. This note does not
claim the Android build was checked for that class of defect beyond that fact.
