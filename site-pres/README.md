# DATUM site: four presentation variants

**What serves this:** Cloudflare Pages project `datum-pres`, branch `main`, at https://datum-pres.pages.dev.
`/` is the chooser (numbered 1 to 4) and `/v1` to `/v4` are the variants. Nothing here is deployed to
`datumhq.pages.dev`; the real site is untouched.

**What these are:** four presentations of the whole DATUM site, not mockups. Each variant is the real page
with a different first screen and a different order of sections. Product names, states, descriptions and
state labels are read from the page's own data at run time, so a variant cannot show a product state the
real site does not have. The new first-screen copy is English only, which is the rule for this work; the
rest of the page still switches through all 98 languages.

**Where the files come from:** `v1.html` to `v4.html` are generated from the DATUM site tree
(`aethongroup/datumhq`) at commit `caf9c94` by `build-pres.py`. They are the source of what is live, so
edit `build-pres.py` and regenerate rather than editing a generated file. The site's own assets (icons,
fonts, i18n, install pages) are not copied here: they come from the site tree at build time, because a
second copy of them would be a second source of truth.

**Deploy:**

```
git clone https://github.com/aethongroup/datumhq /tmp/site && git -C /tmp/site checkout caf9c94
python3 build-pres.py /tmp/site /tmp/presdist
rm -f /tmp/presdist/_routes.json /tmp/presdist/_redirects /tmp/presdist/_headers /tmp/presdist/README.md
cd /tmp/presdist && npx -y wrangler@3 pages deploy . --project-name datum-pres --branch main --commit-dirty=true
```

The builder skips the 42MB of trailers and points the trailer player at `datumhq.pages.dev`, so the
variants stream them instead of carrying a copy.

**A clone without a remote is not a backup.** This directory is the only source of the four variant pages.
