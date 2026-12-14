# What the translation route cannot do

Written 2026-12-13 after two independent measurements said the same thing from opposite directions.

## No term goes through the route, in any language, ever

A term is a string short enough to be a single word or a short label. The route is a sentence
translator. Asked for a term, it does not translate it, it guesses, and the guesses are confidently
wrong:

| asked | answered | what it is |
| --- | --- | --- |
| chat (pt) | Gatos | cats |
| chat (ar, ar-EG, ar-SA) | القطط | cats |
| chat (bs-BA) | Mačke | cats |
| chat (cs-CZ) | kočky | cats |
| chat (fa-IR) | گربه | cat |
| chat (az-AZ) | Qadınlar | women |
| chat (af-ZA) | die chat / Katjies | the chat / kittens |

Measured on 2026-12-13: 88 of 104 locales answered the isolated term at all, and the answers that
came back were wrong in the majority of those read. In the same session, 9 of 22 short labels in
pt-BR came back unprovable for the same reason - a back-translation of four words proves nothing, so
there is no check that can catch a wrong one.

Two consequences, both permanent until the route changes:

1. Terms are hand work. A machine answer for a term is never written to a pack, however plausible,
   and a read-back cannot rescue it because there is nothing to read back.
2. A term the route has already written into a pack is not evidence of anything. It is a value
   nobody read, and it belongs in the missing count until a person reads it.

## What the route is good for

Whole sentences, with a back-translation check that compares content words and polarity. That check
proves sense, not register: it allowed "Kept on your device" to become "Permaneça no seu dispositivo",
an instruction where the English is a statement, and it cannot see a missing space after a full stop.
Read every value it writes.

## The instrument that must not be rebuilt

Comparing the route's isolated rendering of a term with what a pack uses inside sentences was proposed
on 2026-12-13 and refused the same day: run against pt-BR it flagged 12 of 14 correct values, because
the isolated rendering was itself the defect. Any check whose reference comes from this route's
term behaviour measures the route, not the pack.

## No pack is filled in a language where nothing can check the result

Policy set by main on 2026-12-13, after the prover proved "Removido; gatos mantidos" for
"Removed; chats kept". The prover compares content words and polarity, and a substitution the
model makes consistently survives both, so the prover is a formality and not a check. What
stands behind a written cell is a person reading it, or a dictionary and an animal-word scan
over the language - and where neither exists, the cell is not written.

The measurements behind that, from the first drift batch on 2026-12-13:

| | cells attempted | proved | kept after reading |
| --- | --- | --- | --- |
| six packs, batch one | 132 | 29 (22%) | 24 (18%) |

Of the 132, 54 were short labels the prover refuses to judge and 14 were refused by the route,
so of the 64 cells it could actually judge, 29 proved - about 45%. Ten of those 29 were then
thrown away on reading, which is the definition of done this lane uses: a cell is done when a
person read it.

A second batch of six ran immediately afterwards and proved nothing: the route refused about
half of every pack's cells with model_error. That is the route's budget, not the languages, and
it is recorded here so the next session does not read a zero as a measurement of those locales.

## Versions and release chains

A pack change that needs a version bump is a pack change that waits for that product's release chain, or goes in
with its next cut. On 2026-12-13 the language lane moved lucid to 1.10.30 while LUCID was mid-chain publishing
1.10.29, so the tree said one number while the APK being published said another. Nothing was broken, because the
deploy turned out to be payload-pinned, but the tree and the release disagreed for a while and that is the state
the version rule exists to prevent.

From where a task agent sits, a release chain in flight is invisible. So: if a fix needs a version bump, say so to
main first and let main say whether the tree is free. Do not infer it from the tree, and do not revert a bump that
is already in - the value is usually right and the number is the thing to resolve.
