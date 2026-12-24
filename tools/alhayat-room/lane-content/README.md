# Content lane: English, Access, Outlook

This folder holds the three subjects this lane wrote for the Al-Hayat classroom app:
**english (605 items), access (607), outlook (514)**, with 44, 61 and 64 keyboard
shortcuts inside them. The file is the app's own shape - subject key > topic key > array
of items with `ar` + `en` - so it drops into `app/content-items.js` beside the subjects
another lane wrote (word, excel, powerpoint).

## Merge it (one command, from the repo root)

    node tools/alhayat-room/add-lane-content.mjs \
      --from tools/alhayat-room/lane-content/english-access-outlook.js

It reads `app/content-items.js`, adds the three subject keys beside the existing ones,
keeps the file's leading comment, and prints before -> after counts per subject. It
refuses to run if a subject key already exists, so it cannot overwrite another lane's
work by accident (`--replace` overrides that on purpose). It writes in place; add
`--out some/file.js` to write a copy instead.

## Check it

    node tools/alhayat-room/check-content-floor.mjs

One row per subject: items, floor, topics, shortcuts, lessons reached. It fails when a
subject is under 500, a topic is empty, an item has no Arabic or no English, a shortcut
does not say its keys and where they work, a mistake does not say its fix, an item names
a lesson that does not exist, or two items in one subject say the same thing. Items that
carry no extra fields (the other lane's) are checked for ar/en and duplicates only.

## What the extra fields mean

Every item carries `ar` and `en`; anything else travels through untouched and the
screens ignore it today:

| field | meaning |
| --- | --- |
| `kind` | rule, step, def, example, mistake, phrase, word, shortcut |
| `lesson` | the lesson id the item is taught in (e1-e10, a1-a9, o1-o9) - this is what puts an item inside a lesson |
| `topic` | the topic's Arabic title, so a screen can show it without a second file |
| `keys`, `where` | on shortcuts: the keys, and the program or screen they work in |
| `path` | on steps: the click path (Create > Query Design) |
| `fix` | on mistakes: the correction |

## Grounding

Shortcut items come from Microsoft's own tables: "Keyboard shortcuts for Access",
"Keyboard shortcuts for Outlook" (classic Outlook sections) and "Keyboard shortcuts in
Windows" for the English typing ones. Click paths are the desktop UI on Windows.
Behaviour that differs between Office versions is written as behaviour (for example
report page numbers as the expression `="Page " & [Page] & " of " & [Pages]`) rather
than as a ribbon item that may have moved.

## Editing

The data file is generated. Author in `build/topics/*.py` (one file per topic) and run
`python3 build/build-items.py`; it writes `app/content-items.js` and this lane file from
the same source, so the numbers cannot drift between them.
