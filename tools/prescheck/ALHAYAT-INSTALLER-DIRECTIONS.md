# The Al-Hayat installer: four looks, and what he actually said about this product

Recorded 2026-12-25 from the four frames main sent to the owner at 15:00, and from what the owner said
about Al-Hayat itself. The first version of this file applied the setup kit's fixed items to this
installer; that was wrong, and the correction is the first thing below, because a rule recorded in the
tree that contradicts his instruction is worse than no rule at all.

## Fixed for Al-Hayat, in his own terms

- **No DATUM name anywhere.** His words: «والحياة مش عايزة من داتوم» - Al-Hayat does not want anything
  from DATUM. What sits under the brand is the ministry line, not a publisher line.
- **The ministry line under the brand.** `مرخص من وزارة العمل` under `الحياة الإعداد`, in all four
  frames.
- **Full screen.** The page is the whole window, not a panel inside a larger frame.
- **Lift buttons.** The action buttons carry the lift press: raised at rest, sinking under the press.
- **The window is the subject.** He asked for the windows without a desktop behind them, so a frame is
  the window and nothing else.

## Not recorded, and refused by name until he answers

**Whether the installer's own window carries the three dots.** The violet `#6c5bff`, blue `#5b8cff`,
cyan `#5bceff` trio is a rule about app windows. These four are window interiors with no chrome at all:
measured, zero pixels inside any of the four match any of the three colours within a tolerance of 12
(violet 0, blue 0, cyan 0, all four frames). That is not a failure - it is a question nobody has asked
him, and it is written here as unrecorded rather than decided in a manifest. The rows stay refused by
name until he answers.

## The four frames, as received

| # | direction | file | sha256 | picture | window, measured | window, logical |
| --- | --- | --- | --- | --- | --- | --- |
| 04 | زجاج (glass) | `d04-530edd97.png` | `842b65b52b7e30b1c8ccd764caa9ab4299bfe174f3906d7a6894147301a73242` | 3200x2000 | 1278x877 | 639x438 |
| 07 | ملصق (sticker) | `d07-e3b8322d.png` | `23f81a047f4a24f1db05e316f784a16137af4a246614282aec2de3cd2bbe6e9c` | 3200x2000 | 1512x598 | 756x299 |
| 08 | شريط (strip) | `d08-5d30104b.png` | `948e167911ee4e38b2482b66368b9ab6d1c316209d30df157a17a3d6e34565a2` | 3200x2000 | 1376x910 | 688x455 |
| 09 | طبقات (layers) | `d09-d030240d.png` | `11f9ee5daf2c2a27c5f3d78bd12df98223ced0e42f7e81d06115cb40ea7f02f7` | 3200x2000 | 1216x926 | 608x463 |

Every frame is a 3200x2000 screenshot at 2x, the window floating on the trial page's own background.
The window rectangle is measured: the largest region that differs from the page background, with the
trial's legend row (the top 260px) excluded.

## What each look is

- **04 زجاج** - a translucent card on a dark navy page. Brand at the top right, a word tab strip
  (`اللغة` `المجلد` `التثبيت`), three language rows with the selected one in white, `التالي` and
  `إلغاء` at the bottom left, the install path across the bottom. Window 639x438.
- **07 ملصق** - a light sheet with a dark blue side panel on the right. The panel carries the brand and
  a numbered step list (1 `اللغة`, 2 `المجلد`, 3 `التثبيت`). Window 756x299.
- **08 شريط** - a violet-to-blue gradient header band across the top of a dark card, the step strip
  inside the band as numbered circles. Window 688x455.
- **09 طبقات** - a light page of stacked sheets, the step line `1 اللغة 2 المجلد 3 التثبيت` inline
  under the brand, word tabs at the top right. Window 608x463.

Common to all four: the brand `الحياة الإعداد` with the book mark, `مرخص من وزارة العمل` under it, the
heading `اختر لغتك`, three rows (العربية selected, English, Français), `يمكنك تغيير اللغة لاحقاً من
الإعدادات`, `التالي` and `إلغاء`, and the path `C:\Users\Abdelrhman\AppData\Local\Programs\Al-Hayat`.

## The one deviation that survives

**The step strip.** Three of the four carry numerals: 07 numbers its panel steps 1/2/3, 08 numbers the
circles in its band, 09 writes `1 اللغة 2 المجلد 3 التثبيت` inline. 04 uses word tabs and carries no
numeral. That is a real difference between the four, and it is one row, not four failures - the pattern
he was shown for the rest of the fleet reads `Language > Folder` with no numerals, and three of these
four do not.

## Verdict

The round went out unmeasured, and it could not have been otherwise: no direction was recorded for this
installer, so the check that exists refused every row and nothing called it. Of the three rules the
first version of this file applied, one survives contact with what he said about Al-Hayat - the
numerals. The DATUM line was wrong for this product and is gone; the dots are a question for him, not a
failure.

## What is NOT recorded here

No machine-checkable spec (a `specs/*.json` with control boxes) is recorded for these four, so the
manifest refuses them by name and no picture of them can be cleared. A spec needs a page to measure, and
these pages ship inside the installer build, not in main - the same shape as the kit's two recorded
directions, which name a direction and no page.
