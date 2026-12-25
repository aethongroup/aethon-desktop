# The installer's eight directions, and what the shipped kit shows

Written down 2026-12-25 from the owner's own text, because this is the only place the eight are
described together. Two of them are recorded against the shipped kit page; the other six have no page
in main yet and are refused by name in `screens.json`.

## Fixed on all eight (the owner's words)

> the window is its own frame with the three buttons inside it; the window dots are violet #6c5bff,
> blue #5b8cff, cyan #5bceff; the publisher line reads "DATUM"; the language list fades at its bottom
> edge instead of cutting a row; the step strip reads "Language > Folder" with a chevron and no numerals.

## The eight

1. **minimal-light** - a quiet paper sheet, one blue accent, the language list as the whole page.
   Window 640x440. States language, folder, installing, done.
2. **dark-glass** - the same flow inside a dark translucent card, accents violet and blue, install
   progress as one calm line. Window 640x440.
3. **named-stages** - steps named rather than numbered: extracting, installing, shortcuts, finishing,
   each lighting up in place. Window 660x470.
4. **where-it-goes** - before anything is written, the folder page shows what lands where: program
   files, shortcuts, registry, project file types, and what will not be touched. Window 900x520.
5. **the-shelf** - a pieces page: tick what to install, every line carries its real size, the total
   updates as you tick, the core marked required rather than locked. Window 780x580.
6. **the-receipt** - before Install, a receipt: what will be written in two columns and what will be
   verified after - file count, size, signature, where the record is kept. Window 860x520.
7. **the-corner** - the window does not take the middle: a compact card docked bottom-right, percent
   large, everything else one line. Window 640x440, docked.
8. **the-handoff** - while it installs, the right half shows the app about to open, filling in as the
   install moves. Window 820x470.

## Recorded here: the shipped pair

`specs/installer-minimal-light.json` and `specs/installer-dark-glass.json`, recorded from
`ui/index.html` inside `setup-kit-v13.tgz` (429,716 bytes, sha256
`d8ac97c299044b5f95d86b1e87082a69212301aa0f8d45fad41177a314ffac78`), whose `ui/styles/index.json`
is exactly `["minimal-light","dark-glass"]`. Seven controls at 640x440 on the language page: the
search field, the visible language rows, Cancel and Next. The kit's own `base.css`, `wizard.css`,
`chrome.css`, `flow.css`, `template.html` and `style.json` place every box; the WebView2 host is stood
in for by `installer-host-mock.js`, which sends `init` and `wizard` and adds no geometry.

How to re-record, with the kit unpacked to `/tmp/kit/ui` and that directory served on 127.0.0.1:8732:

    python3 tools/prescheck/prescheck.py record --page http://127.0.0.1:8732/index.html \
      --pre "$(sed "s/__STYLE__/'minimal-light'/" tools/prescheck/installer-host-mock.js)" \
      --size 640x440 --name installer/minimal-light --out tools/prescheck/specs/installer-minimal-light.json

A server is needed because the engine fetches `styles/<id>/style.json` and `styles/<id>/template.html`,
and a `file://` page cannot fetch its own files.

## The fixed items, against the shipped page

Measured on the v12 page on 2026-12-25:

- window dots: `chrome.css` - `.awc-c{background:#6C5BFF!important}`, `.awc-m{background:#5B8CFF!important}`,
  `.awc-z{background:#5BCEFF!important}` - violet, blue, cyan, as the direction says. (The per-style
  `style.css` files still carry the old red/amber/green; `chrome.css` is loaded after `wizard.css` and
  is the file that holds this decision.)
- language list: `wizard.css` - `-webkit-mask-image:linear-gradient(to bottom,#000 0,#000 calc(100% - 26px),transparent 100%)`
  - it fades at the bottom edge instead of cutting a row.
- step strip: `wizard.css` - `.wz-steps span+span::before{content:'\203A'}` (a chevron) and `wizard.js`
  paints the stage names with no numerals.
- publisher line "DATUM": the installing screen prints the brand publisher, "DATUM".

## Paint coverage: the language page, and only the language page

The page mode proves position, size and order. It cannot see colour, a fade or a chevron, so a style
that lost its violet dots would still be green there. Paint is caught by comparing a picture against a
reference frame, and there are two frames:

- `frames/installer-minimal-light-language.png`
- `frames/installer-dark-glass-language.png`

Both taken from `setup-kit-v13`'s own page at 640x440 on the language page, the same render the specs
were recorded from. To check paint:

    python3 tools/prescheck/prescheck.py diff \
      --ref tools/prescheck/frames/installer-minimal-light-language.png \
      --new <the new picture> --spec tools/prescheck/specs/installer-minimal-light.json

Picture mode compares the frame whole: a changed area inside a control's box is named as that control,
and a changed area outside every control's box is named as a region with no control in it. Proved
2026-12-25 by painting the violet dot red in a copy of the reference: `changed (paint 8,8 24x24) 0.384`,
exit 1. Before that pass existed the same recolour came back GREEN, which is why it is there.

**The folder page has no frame, deliberately.** It is still moving - a hole in the middle and a clipped
browse label are being fixed for all eight directions - and a frame taken now would make the corrected
page look like a regression. So paint coverage exists for the language page only, and a green on the
folder page means the layout held, not that the paint is right. Take its frame once that lane's fix
lands, not before.

## The window size the kit declares is not the direction's

`styles/minimal-light/style.json` says `"window": {"width": 560, "height": 340}` and dark-glass says
600x370, while the direction says 640x440 for both. The record above is taken at 640x440, the
direction's window, so it measures the direction's window and not the window the kit opens at. The
direction and the pictures he has are 640x440; the kit's own declaration is the thing that disagrees.

## Directions with no page

Directions 3 to 8 are refused by name in `screens.json`: they exist as built workflow artifacts
(`installer-ui-*-windows`) and have no page in main to measure. A spec for a page that does not exist
would pass pictures nobody can reproduce.
