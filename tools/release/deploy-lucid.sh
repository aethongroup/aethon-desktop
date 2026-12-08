#!/usr/bin/env bash
# Deploy LUCID's web surface. The pack parse gate runs first: a language file that does not parse
# renders that interface empty, and the browser was the only thing catching it.
set -euo pipefail
cd "$(dirname "$0")/../.."
node tools/release/pack-parse-gate.mjs --dir lucid-web/i18n
: "${CLOUDFLARE_API_TOKEN:?set CLOUDFLARE_API_TOKEN}"
./node_modules/.bin/wrangler pages deploy lucid-web --project-name=lucid-aethon --branch=main --commit-dirty=true
