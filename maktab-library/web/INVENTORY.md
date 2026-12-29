# What the library document is, before anything is added to it

The committed `index.html` beside this file is `https://maktab-library.pages.dev/` as the host serves it,
fetched whole at 2026-12-29T12:33:50+02:00 with a cache-buster and compared against the 12:29 fetch: identical.

- 4,593,659 bytes, sha256 `a9b84be711d114db11dc7800352bb48c7709a554ef47dc0416ae9992704184d0`
- build id `6f7146867e7b`, `<meta name="build" content="6f7146867e7b">` at offset 225
- unchanged since 2026-12-28T19:33 EET: seventeen hours, same bytes

This is the enumeration the deploy will be checked against. Every item below is a thing the language layer
may NOT change unless it is named in the change that changes it.

## The document, in order

| offset / size | what it is |
|---|---|
| 16 | `<html lang="ar" dir="rtl" data-theme="day">` - the only `lang` in the document |
| 225 | `<meta name="build" content="6f7146867e7b">` |
| head, 578,486 bytes | 4 `<meta>`, 0 `<link>`, 0 `<script>`, and the first style block (578,172 bytes) which carries 11 `@font-face` rules and 10 base64 woff2 fonts |
| style block 0 | 578,172 bytes, the font faces |
| style blocks 1-12 | 45 to 279 bytes each: `.primary`, `:root` tokens, `.card`, `.cards`, `.body`, `.prose`, `.strong`, `.accent`, `.ok`, `.btn`, media query, spacing. These are the article code samples' own styles, rendered in the page |
| script block 0 | 3,990,957 bytes: `window.LIB` - the book data. Each book carries `id`, `title`, `en` (an English title), `level`, and its article body |
| script block 1 | 919 bytes: `window.DL` - the downloads panel data, naming the `maktab-library-desktop` release |
| script block 2 | 23,191 bytes, offsets 3,106,731-3,128,029: the app itself |
| body | `<body>`, mount points `id="root"`, `id="act"`, `id="q"`, `id="res"` |

No external reference of any kind: 0 `<link>`, 0 `<script src>`, 0 `<img src>`. The document opens without a
network, which is what lets the Android package carry it from a local socket.

## The language state, measured rather than assumed

The app script carries **31 unique Arabic UI strings** and **no language machinery at all**: zero
`documentElement.lang`, zero `setAttribute('lang')`, zero `'ar'` / `'en'` constants, no string table. Its only
`dir=` uses are the code-block direction rule. `localStorage` keys in use: `lib-last`, `lib-theme`.

The 31 strings are the whole visible vocabulary: المكتبة, بحث, الإعدادات, المظهر, نهاري, ليلي, زجاج, ورقي دافي,
مصباح, الافتراضي, تلقائي, مجلة, كتاب, الفصل, الفهرس, كتاب بمظهره, دوّر في الكتب, لسه مش جاهزة, plus the theme
descriptions. They are extracted verbatim to `strings-ar.json` beside this file so the English map starts from a
list rather than from a search.

Two things that are NOT a language layer, and should stop being read as one:

1. The escaped `<html lang="en">` inside the document is **article content** - a code sample in one of the
   books, shown to a reader as an example. It is not app markup and flipping it changes nothing on screen.
2. The book data already carries `en` beside each Arabic `title` (e.g. `{"title":"تعلّم البرمجة من الصفر",
   "en":"Learn Programming from Zero"}`). The book titles have an English half; the interface does not.

## What the language layer has to touch, and what must not move

Touch, in the app script only:

- a string table for the 31 strings above, with Arabic as the source and English beside it;
- a switch that sets `documentElement.lang` and `dir` together, repaints the visible strings, and stores the
  choice under a new key (`lib-lang`), winning over the default on reload;
- the `<html>` tag's `lang`/`dir` become the switch's output rather than fixed text.

Must not move: the font faces and their base64 payloads, the 12 article style blocks, `window.LIB` (the book
data, including every article body), `window.DL`, the build meta line, the mount points, and every byte of the
document outside the app script and the `lang`/`dir` attributes.

Article bodies are Arabic prose. An English interface over Arabic articles is honest only if the page says so;
English article text is content work on 3.99 MB of it, not a switch, and it is out of scope for this change.

## How the deploy will be enumerated

The change ships with a byte-level comparison of the committed document against the one that goes to the host:
the differing regions printed with their offsets and a sentence each, so the list is produced by a tool rather
than by memory. Anything in that list that is not the language layer or the `dvh` fix is a finding, not a
detail.
