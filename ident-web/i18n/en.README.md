# en.json is ident-web's English source

Flat map, key to English, in the same shape as CORTEX's and PRISM's `en.json`, because
`tools/release/i18n-key-identity.mjs --ref en.json` reads the reference's top-level keys.

A key here is the English the page renders, so the value is normally the key itself. The one
exception is `account_disabled`, which the page builds at runtime (`u.disabled?'Account disabled':'active'`)
and marks with `data-pack-key`; its English is written out.

The key space is the union of two measured sets: the 385 keys the 96 packs carry, and the 32
strings `tools/i18n/gen-packs.mjs` extracts from `index.html` that no pack carries. The second set
is why this file exists at all - those strings ship English in all 96 languages today, and nothing
in the tree could see them, because every gate compared the packs to each other.

This file is not loaded at runtime: the pack loader is guarded by `TL!=='en'&&TL!=='ar'`, so
English renders from the markup and this file cannot change what an English reader sees. It exists
so a translation pass has a reference to work from and a source of truth for the English.
