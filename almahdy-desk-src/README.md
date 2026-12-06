# المهدي desktop

A window around the live store at https://almahdy-store.pages.dev, the same way
the Android wrapper works: nothing is bundled, so a deploy on the site is what
the app shows on its next launch.

- `main.js` - the shell: one window, the store's host only, camera and
  microphone granted to that host, everything else handed to the browser.
- `icon.png` - the same brick mark as the APK's launcher, at 512 px. The site
  serves it at that size; it is not upscaled from a smaller copy.
- `dist/` - electron-builder output: AppImage and deb.

Probe: `ALMAHDY_DESK_PROBE=1` makes the shell print `desk=` lines (start,
shown, loaded, failed) so a build gate can read what the window did instead of
trusting an exit code.
