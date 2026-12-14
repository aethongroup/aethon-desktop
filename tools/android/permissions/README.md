# The permissions page

One page, written once, that every product ships: it says what the app can reach, what it will ask
for and when, and what it never asks for.

It is not a settings screen and it grants nothing. There is no button on it that raises a permission
dialog, because the real request is the system's own, and it comes at the moment the feature needs it
- the overlay screen when the overlay is switched on, the notification prompt when the first transfer
starts, the location prompt when prayer times ask for a city. A button here would be a second and
weaker path to the same thing, and it would teach people that permissions are granted from a page
instead of from the moment of use.

## What it will not do

- It does not list `INTERNET` or `WAKE_LOCK` as if they were choices. They are granted at install and
  cannot be refused one by one, so they go under "ما يصل إليه دون سؤال" with the reason each exists.
  Nothing on the page pretends to be a switch.
- It does not show an empty screen. A product with nothing to ask for says so in a sentence, which is
  a better answer than an absence a person has to interpret.

## Rendering

    node tools/android/permissions/render.mjs specs/ferry.json out/ferry-permissions.html
    node tools/android/permissions/render.mjs --all out/

The output is one self-contained file: no scripts, no external fonts, no network. It works inside a
WebView on a device with no connection, which is where most of these apps live.

## Wiring it into a product

The page belongs to the product's own page tree, and each lane owns its tree, so this repository
hands the lane a file and a link rather than editing the lane's code:

1. Render the product's spec and copy the output into the product's own page directory.
2. Add one link to the product's menu or settings list, labelled `الأذونات`.
3. Done. There is nothing to initialise and nothing to keep in sync at runtime.

The window title and the menu entry read `<PRODUCT> من DATUM` - the credit rule applies to this page
like any other surface a person sees.

## Adding a product

Copy a spec from `specs/`, fill it from the product's own manifest, and name where each fact came
from in `source` - the manifest path, the commit or branch, and the line that raises each runtime
prompt. A permissions page that is not read out of the build is a page that drifts away from it, and
a page that tells a person the wrong thing about their own device is worse than no page.

Three rules for the facts:

- A permission the manifest declares and the code never asks for is not an ask. Say it is declared
  and say what it is for, or fix the code; do not put it in the asks list to look thorough.
- A permission the code asks for and the manifest does not declare is a bug, not a row.
- If the answer is "nothing", write "nothing".

## Where the three previews came from

`ident`, `ferry` and `nur` are the anchor cases: one product whose only ask is a system screen at
update time, one with a single real prompt, and one that asks for a location it genuinely uses.
If the page reads sensibly for those three, it reads sensibly for the rest.

## Handing a product its page

`out/<product>-permissions.html` is the rendered page, ready to copy. It is generated - change the
spec and re-render, never the file - and it is here so a lane can take the page without running
anything: copy it into the product's page directory, add one link labelled `الأذونات`, done.
