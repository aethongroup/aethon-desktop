# STASH's language tiers, recorded

Why this file exists: on 2026-12-19 the `lib.no_folder` string was filled into 94 packs by authoring values
in one pass, and two packs were left in English. That decision lived only in a commit message. A tier file
is the same decision written where the next string can follow it instead of repeating the judgement call.

## The tiers

| tier | meaning | locales |
| --- | --- | --- |
| authored | the value was written in that language by someone who could check it | the 95 locales listed below |
| english-term | the cell ships the English string on purpose, named, not silently missing | `my` (Burmese), `ti` (Tigrinya) |
| untranslated | the cell holds English because nobody has written it yet - a gap, and the parity record counts it | none in this string |

The two `english-term` cells are deliberate: a wrong sentence about where someone's file went is worse than
an English one. If either is written later, it moves to `authored` in the same commit that fills it, and
this file changes with it.

## The 95 authored locales

af, am, ar, az, be, bg, bn, bs, ca, cs, cy, da, de, el, eo, es, et, eu, fa, fi, fr, ga, gd, gl, gu, ha, haw, he, hi, hr, ht, hu, hy, id, ig, is, it, ja, jv, ka, kk, km, kn, ko, ky, lb, lo, lt, lv, mg, mi, mk, ml, mn, mr, ms, mt, ne, nl, no, ny, pa, pl, pt, pt-BR, ro, ru, rw, si, sk, sl, sm, sn, so, sq, sr, st, su, sv, sw, ta, te, tg, th, tl, tr, uk, ur, uz, vi, xh, yo, zh-CN, zh-TW, zu

(That is the 98 packs minus `en` and minus the two english-term cells. If the count and the list disagree,
the list is what a person reads and the parity gate is what counts - fix whichever is wrong in the same
commit.)

## What this file does not decide

It does not excuse a missing key. A key a pack never received is keyset drift and belongs in
tools/release/i18n-key-parity-stash.json, counted, with the number coming down as packs gain it.
