# color-mix, and why a fallback before it does not work

Written 2026-12-20 after measuring it on a phone WebView (Chrome/109) and in Chromium. Read this before
adding a `color-mix()` to any product's CSS, and before "fixing" one that looks wrong on a device.

## The measurement

cortex's `app.css` rendered three ways, reading `getComputedStyle(el).backgroundColor`:

| surface      | as written                         | mix renamed to an unknown function | mix line deleted, flat value only |
|--------------|------------------------------------|------------------------------------|-----------------------------------|
| `.nt-card`   | `color(srgb .914 .969 .937 / .06)` | `rgba(0, 0, 0, 0)`                 | `rgba(233, 247, 239, 0.06)`       |
| `#vol-panel` | `color(srgb .031 .133 .102 / .7)`  | `rgba(0, 0, 0, 0)`                 | `rgb(8, 34, 26)`                  |
| `#shade`     | `color(srgb .031 .133 .102 / .72)` | `rgba(0, 0, 0, 0)`                 | `rgb(8, 34, 26)`                  |

And on the device, in dark, on LUCID 1.10.83: the settings card, the composer and the tools menu all
computed `rgba(0, 0, 0, 0)` while the top bar (`rgb(6, 6, 13)`) and the active tab
(`rgba(255, 255, 255, 0.086)`) painted, because those two use plain values. The palette resolved
(`--bg: #06060d`, `--bg2: #0d0d1a`), so nothing was missing but the value.

## The rule

1. An engine without `color-mix` does **not** reject `background: color-mix(...)` at parse time. It keeps
   the tokens and fails at **computed-value time**. A property that fails there takes **no value at all**.
   It does not fall back to an earlier declaration of the same property in the same rule.

2. Therefore the flat-before pattern is theatre:

   ```css
   background: var(--bg2);                       /* does NOT rescue anything */
   background: color-mix(in srgb, #fff 9%, var(--bg2));
   ```

   Delete the mix line and the flat value paints, which is what makes this pattern look as though it
   works. Leave it in and the surface is transparent on that engine.

3. A `@supports` test does not save you either. `@supports (background: color-mix(in srgb, red 50%, blue))`
   is **true** on an engine that cannot compute the value, for the same reason: the tokens parse. LUCID's
   `@supports not (background: color-mix(...))` block in `lucid-web/styles.css` has never fired on the
   phone, which is why the sheet it was meant to keep opaque was transparent.

## What to do instead

- **Preferred: a plain winning value.** Put the flat colour in a rule that wins the cascade on its own -
  more specific, or `!important`, or later with the same specificity - so nothing depends on the invalid
  declaration being skipped. LUCID's sheet fix is this shape:
  `#settings .modal-card{background:var(--bg2)!important}`.
- **Safety net, not primary: read the colour back.** Set the value, read
  `getComputedStyle(el).backgroundColor`, and if it comes back empty/transparent set a class on `<html>`
  that carries plain values. That is measurable, and it is a check rather than a hope.
- If a translucent mix is the design, the honest degradation is the flat colour the mix is made of, not
  transparency.

## Counting the exposure

At origin/main, 2026-12-20: 313 `color-mix` declarations across six trees have no plain value before them
(lucid-web 149, cortex 74, alhayat-room 43, prism 22, eon-web 13, eon-android-src 11), and 1 `@supports`
fallback exists for `color-mix` (lucid-web/styles.css, the block described above). Of the 313, 54 paint a
surface a person sees rather than a hover state or a decorative wash - see the per-tree list in the LUCID
lane's report of 14:55.
