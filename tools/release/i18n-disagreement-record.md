# The values no script can judge, and how they are graded (measured 2026-12-14)

38,007 translated values across the products are the ones a script cannot grade: a script can prove a string
exists, is not empty, keeps its placeholders and fits the layout, and it cannot prove the string means what it
should in that language. This is the record of how they are graded, and the policy that follows from it.

## The method

A second, independent translation pass over a sample, used as a **disagreement finder, not a judge**. The two
renderings are compared mechanically: identical, close, or different. It never says which of two renderings is
right - it says which cells two independent passes could not agree on, and those are the cells worth a person's
time. It costs one route call per cell and nothing else.

- Sample: 2,480 cells drawn across 38 locales, 40 per locale. 1,520 were measurable (the rest had no second
  rendering to compare).
- Run 2026-12-14 13:31, before the route began throttling. Raw result: `tools/release/i18n-disagreement-experiment.json`.

## The rates

| | cells | share |
| --- | --- | --- |
| identical | 1,024 | 67.4% |
| close | 207 | 13.6% |
| different | 289 | 19% |

By length, the disagreements are concentrated in short labels - which is where a wrong word is most visible:

| length | cells | identical | close | different |
| --- | --- | --- | --- | --- |
| 6-12 words | 209 | 114 | 74 | 21 |
| 1-2 words | 837 | 624 | 10 | 203 |
| 3-5 words | 354 | 228 | 71 | 55 |
| 13+ words | 120 | 58 | 52 | 10 |

## The shortlist

Of the 1,520 measured cells, 496 (33%) were flagged for a person to look at. Scaled to
the 38,007 that is **7,226 cells if only the different ones count, or 12,402 if identical renderings also need a
look** - a bounded list someone can read, with a per-locale count to start from:

| locale | sampled | to look | share |
| --- | --- | --- | --- |
| lb | 40 | 25 | 62% |
| ku | 40 | 23 | 58% |
| la | 40 | 21 | 52% |
| az | 40 | 18 | 45% |
| de | 40 | 18 | 45% |
| mg | 40 | 18 | 45% |
| eo | 40 | 17 | 42% |
| eu | 40 | 17 | 42% |
| hu | 40 | 17 | 42% |
| ig | 40 | 17 | 42% |
| ha | 40 | 16 | 40% |
| et | 40 | 15 | 38% |
| ga | 40 | 15 | 38% |
| hr | 40 | 14 | 35% |
| is | 40 | 14 | 35% |
| nl | 40 | 14 | 35% |
| ceb | 40 | 13 | 32% |
| bs | 40 | 12 | 30% |
| fi | 40 | 12 | 30% |
| it | 40 | 11 | 28% |
| lt | 40 | 11 | 28% |
| lv | 40 | 11 | 28% |
| mt | 40 | 11 | 28% |
| pl | 40 | 11 | 28% |
| ca | 40 | 10 | 25% |
| cs | 40 | 10 | 25% |
| es | 40 | 10 | 25% |
| fr | 40 | 10 | 25% |
| gl | 40 | 10 | 25% |
| id | 40 | 10 | 25% |
| ny | 40 | 10 | 25% |
| af | 40 | 8 | 20% |
| da | 40 | 8 | 20% |
| fy | 40 | 8 | 20% |
| haw | 40 | 8 | 20% |
| ht | 40 | 8 | 20% |
| ms | 40 | 8 | 20% |
| cy | 40 | 7 | 18% |

## The two caveats, in plain words

1. **It cannot say which rendering is right.** Two passes disagreeing means one of them is probably wrong, not
   which one. A cell on this shortlist still needs a reader of that language to settle it.
2. **The shortlist size is an extrapolation from a sample, not a count of the 38,007.** 38 locales of 40 cells
   each is a sample, and scaling it assumes the rest behave like it. The per-locale table is the honest unit;
   the two totals are an estimate.

## The policy

These values are **machine-graded**. The grade is a measured disagreement rate, not a claim that any cell was
read. A bounded shortlist exists for human review, and it is the only thing here that a person is asked to work
through. Nothing in this repository describes these values as verified, no gate reports them as covered, and no
document should - the script gate says on every run what it can and cannot judge.

That is the defensible answer for all 98 languages: for every locale, either the strings are mechanically
proven (existence, placeholders, script, brand, layout), or they are on a counted shortlist awaiting a reader,
or they are declared ungraded. What is not claimed is that they were all read.
