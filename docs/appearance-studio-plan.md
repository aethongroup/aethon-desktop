# Appearance studio: what the interface is made of

Notes taken before building feature 3, so the work starts from the real token set instead of guesses.

## The tokens that exist

Declared in `prism/desk-src/app/index.html`:

- `--bg`, `--panel`, `--panel2`, `--line`, `--txt`, `--dim`, `--acc1`, `--acc2` - the surface, text and
  accent set the whole chrome reads.
- `--cut`, `--cut-s` - the corner cut used by every button's clip-path. Changing these changes the
  shape language of the app, which is why they belong in the appearance studio too.
- `--sat`, `--sab`, `--sal`, `--sar` - safe-area insets from the native shell. Never themeable.

Note: the text token is `--txt`, not `--fg`. `--fg` exists only inside the sign-in modal's own
`html[data-theme=dark] body .aam` scope, so anything outside that scope that uses `var(--fg)` silently
falls back to its own default. That mistake shipped once already in the caption studio.

## Light and dark already exist

Line 37 runs before paint: it reads `localStorage["prism-theme"]`, falls back to
`prefers-color-scheme`, sets `data-theme` on `<html>` and rewrites the `theme-color` meta. So:

- `prism-theme` stays a plain string, `light` or `dark`. Do not turn it into an object; that early
  script is the only thing that prevents a flash of the wrong theme.
- Custom appearance goes in its own key, `prism-appearance`, applied as inline custom properties on
  `document.documentElement`. Inline beats the `:root` and `html[data-theme=...]` rules, which is what
  makes a user palette survive the mode switch.

## Plan

1. Presets that are actual designs, not colour wheels: Studio (today's dark), Paper (light), Ink,
   Signal, plus Custom. A preset writes the whole token set at once.
2. Free controls for accent pair, background, panel, line strength, corner cut, and a text-strength
   slider that moves `--txt`/`--dim` together so a user cannot make labels vanish.
3. A contrast guard: before a custom combination is saved, compute the WCAG ratio of `--txt` on `--bg`
   and of `--txt` on `--panel`. Below 4.5 the studio refuses the save and names the pair that fails,
   rather than letting someone build an unreadable editor. This is the part a plain colour picker gets
   wrong.
4. Persistence in `prism-appearance`, applied by the same early script (read the key, set the props)
   so there is no flash on load, and a Reset that clears the key and removes the inline properties.
5. Verified at 390 px and at 1280 px, in both modes, with a screenshot of each, and the contrast guard
   proven both ways: a planted low-contrast pair is refused, a planted high-contrast pair passes.

## What Drive needs from the same file (found while reading the head)

`_headers` ships a strict CSP that currently blocks every Google endpoint Drive needs:

- `script-src` has no `https://accounts.google.com`, so the Identity Services client script is blocked.
- `connect-src` has no `https://oauth2.googleapis.com` and no `https://www.googleapis.com`, so the token
  exchange and every resumable upload request is blocked.
- there is no `frame-src`, so `default-src 'self'` blocks the Google sign-in frame.

Minimum change for feature 4: add `https://accounts.google.com` to `script-src`, add
`https://accounts.google.com https://oauth2.googleapis.com https://www.googleapis.com` to `connect-src`,
and add `frame-src https://accounts.google.com`. Nothing else in the policy moves.
