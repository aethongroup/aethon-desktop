# STASH directions - ten working pages

Open `index.html` from a static host. Nothing to build, no dependencies, no server: plain HTML, one shared
`core.js`, one `theme.css`, one `shell.js`.

    python3 -m http.server 8099        # then open http://127.0.0.1:8099/index.html

## What is real, and how

- **The files are real.** A link you paste is fetched with `fetch`, its bytes are counted as they arrive, and the
  blob is stored in this browser's IndexedDB. Nothing is seeded and no number is drawn.
- **Storage is the browser's own figure** (`navigator.storage.estimate()`), not a percentage of an invented disk.
- **The player plays the stored blob**, and the seconds it plays are recorded as events; the statistics page
  counts those events.
- **The assistant answers from that library** (count, space, today's downloads, biggest file, play a file) and says
  plainly that it has no model behind it for anything else.
- **Sync says what it needs**: a server and an account, neither of which exists. It does not draw three devices
  joined by a line.
- **Premium does not sell anything**: payments are off, and the card says so.

## Two limits worth knowing before showing it to anyone

1. **A page can only fetch what a server allows it to read.** A direct file URL that sends no CORS headers cannot
   be read by any browser, whatever the page does; the failure is reported in words on the page. The STASH app
   can download those links because it is not a browser; a page cannot.
2. **The Instinct File viewer sandbox is not a host for this.** It blocks browser storage (`localStorage`, and
   with it the IndexedDB this uses) and blocks downloads a page creates from a Blob - both of which are exactly
   what makes these pages real. So they need a real static host (Cloudflare Pages and the like), not a File.

## Layout

    index.html        the ten, one line each, and the pick
    d1..d10.html      one direction per page, each its own structure
    core.js           the store, the downloader, the numbers, language and theme
    theme.css         the shared skin: violet ground, glowing edges, tabular numbers, mono labels
    shell.js          only navigation: the tab bar and the language/theme switches
    _demo/            two sample files for trying it out (not used by the pages)

Arabic is complete and the layout flips; day and night are in every direction.
