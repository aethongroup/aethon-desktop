#!/usr/bin/env bash
# Deploy LUCID's web surface. The pack parse gate runs first: a language file that does not parse
# renders that interface empty, and the browser was the only thing catching it.
set -euo pipefail
cd "$(dirname "$0")/../.."
node tools/release/pack-parse-gate.mjs --dir lucid-web/i18n
# lucid-union.js resolves its labels through a helper whose fallback is going to English: after that a
# key missing from ar-EG degrades into English inside an Arabic interface and nobody notices.
node tools/release/lucid-union-keys-gate.mjs
# The positional packs are read slot by slot against LUCID_SRC. A pack that grew out of step with
# the master list still reads a plausible length and renders another label's translation, which is
# how the Copy button shipped saying "Connecte :" in French. This also parses all 96 packs.
node tools/release/lucid-pack-align.mjs
# The three game pages are one srcdoc string each, so their labels are rewritten by loc() rather than
# by t(). A phrase missing from that table stays Arabic in every language.
node tools/release/lucid-union-literal-gate.mjs
# The folder migration traces a stored chip name back to its key through a word set generated from
# the packs. A new pack whose Work or Study word is missing from that set leaves its chips in the old
# language forever, so the set is regenerated and compared here rather than trusted.
node tools/i18n/gen-folder-seeds.mjs --check
# THE PAGE'S OWN SCRIPTS HAVE TO PARSE BEFORE IT GOES TO A URL. On 2026-12-14 ORION's shell went live and drew
# nothing - wallpaper and a clock - because a CSS rule had been inserted inside a JavaScript string and the
# whole inline script stopped parsing. It sat at a preview URL for over an hour and was found by looking at a
# video of a black page. Extracting the inline scripts and asking node to parse them costs two seconds and
# names the line; nothing else here would have caught it, because every other gate reads the page as text.
node tools/release/check-inline-scripts.mjs --allow-empty lucid-web/index.html lucid-web/404.html lucid-web/viewer.html
: "${CLOUDFLARE_API_TOKEN:?set CLOUDFLARE_API_TOKEN}"
./node_modules/.bin/wrangler pages deploy lucid-web --project-name=lucid-aethon --branch=main --commit-dirty=true
