# themeboot.py

Puts a product's saved theme (and colour) on the page before the first paint, so the
first frame an owner sees is already theirs instead of the default theme.

Usage, after the live web is pulled into a package and before it is packed:

    python3 tools/themeboot.py <product> <package>/index.html

Products: lucid, prism, forge, cortex. It is idempotent (marker `aethon-theme-boot`),
inserts right after `<head>` for html-attribute apps and right after `<body>` for
CORTEX (which themes `body`), and for CORTEX it also adds the block's sha256 to the
page CSP so the inline script is allowed. It carries the saved accent and wallpaper
for CORTEX, which paint with the theme.
