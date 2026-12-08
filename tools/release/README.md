# Releases

## A staged version is cut in the same run, or the bump is reverted

A version number that exists in `package.json` and nowhere in the release list is worse than an old
one: it tells the next reader the work shipped. So when a version is bumped, that run either cuts the
release or puts the number back.

PRISM, 2026-12-07: `prism/desk-src/package.json` said 1.0.63 while the newest desktop release was
1.0.62 (Windows/Linux) and 1.0.61 (macOS). Nothing was broken - the desktop pulls its web from the
payload at build time, so a web change does not need a desktop rebuild - but the staged number sat in
the tree for hours and the download page is a promise. It was cut the same morning.

## Platform version streams are separate on purpose, and that is not drift

- Android: `versionName` goes up with every APK published (1.0.70 ... 1.0.80 in one night of
  opening-screen work).
- Desktop and macOS: the version is the shell's `package.json`, and it only moves when the shell changes.
  The web reaches it through the payload at build time.

So the two numbers are not expected to match. What is not allowed is a staged number with no release
behind it, and a platform that simply stops being built while the others move on.

## What a cut needs

Each product's workflows are parameterised: `payload_tag`, `tag`, `version` (and `publish` where the
workflow has it). No payload numbers live in a workflow file; every hash a build trusts comes from the
payload's own manifest at run time.

## Making a LUCID payload: the command that works, and the three traps

The APK, desktop and macOS builds all come from a payload release, so a payload that matches the
deployed site is the first step of any release, not a step to remember. The workflow
`LUCID payload from the repo trees` does it, and it refuses to run unless the repo's `lucid-web`
is the build the live site is serving.

The documented command in `make-payload.mjs` does not work on this repo as it stands. Three things
bite, all found on 2026-12-08 while making the payload for 1.9.49:

- **`products.json` points lucid's desktop tree at `apps/d`, which does not exist.** The shell is
  `lucid-desk-src`. Pass `--desktop lucid-desk-src` or the run fails with "the desktop tree has no
  main.js", which reads like a missing file rather than a wrong directory.
- **`lucid-desk-src/package.json` must equal `--version`.** A package at 1.9.48 makes a 1.9.49
  payload impossible: "the desktop package.json says 1.9.48, not 1.9.49". Bump the package first,
  in the same commit as the release, or the payload cannot be made at all.
- **A mirror of the live site cannot make a payload.** `web.required` includes `_worker.js`, which
  Cloudflare Pages does not serve (the site answers that path with index.html and a 200), so a
  scrape fails with "the web build has no _worker.js". The payload comes from `lucid-web` in this
  repo, which carries it and is byte-identical to the site for every file the site does serve.

### The payload tag is a counter, and the build inside it is not the same number

`lucide-payload-v784` carries web build `v785`: `make-payload` stamps a fresh build id when it
packs, so the tag cannot be the build id. Two numbers in one release, and guessing which is which
has cost hours before. The rule: **every payload release body names both**, the tag and the
`web_build` from its manifest, and the APK workflow compares that `web_build` against the live
site before it builds anything.
## What a build costs in Workers AI neurons

Workers AI does not return a neuron count, so the number is tokens times Cloudflare's published rate
per model. Input is measured from `BUILD_SYS` (1,831 chars, ~490 tokens); output is the 13,200-character
document the build path actually returns (~3,300 tokens). Every Workers AI build row in the `usage`
table now records the token counts the response carried.

| model | rate (in / out per M tokens) | neurons per build | builds per 10,000-neuron day |
| --- | --- | --- | --- |
| @cf/qwen/qwen2.5-coder-32b-instruct | 60,000 / 90,909 | ~329 | 30 |
| @cf/meta/llama-3.3-70b-instruct-fp8-fast | 26,668 / 204,805 | ~689 | 14 |
| @cf/mistralai/mistral-small-3.1-24b-instruct | 31,876 / 50,488 | ~182 | 54 |
| @cf/meta/llama-3.1-8b-instruct | 4,119 / 34,868 | ~117 | 85 |

`@cf/black-forest-labs/flux-1-schnell` at 768x768 and 6 steps is ~68 neurons per image (146 a day).
Rates read from https://developers.cloudflare.com/workers-ai/platform/pricing/ on 2026-12-08.

This is why the provider order is Gemini, Gemini lite, Pollinations, then Workers AI: one build through
the 70b spends 7% of the account's whole daily allowance, which is shared with three other products.

## Why the usage counter exists: the before-picture

On 2026-12-07 the build path failed roughly 97% of the time and nothing showed it. Cloudflare recorded
6,115 requests to `mistral-small-3.1-24b` that day for 38,481 neurons, which is 6.3 neurons per request;
a real build through that model costs ~182 and a chat reply ~30-40. So at most ~200 of those requests
did any work, and the rest were refused by the daily allowance before they cost anything. Every failure
was caught and swallowed, and a text model then answered the build prompt with an outline that looked
like a reply. Nobody could see any of it from outside.

After the counter and the document contract: four builds out of four returned complete HTML documents
(11,445 / 14,801 / 13,447 characters in English, 11,540 in Arabic), and the first five minutes of
`/api/health` named two features that were down (image and vision) with the exact model and error.

The lesson in one line: a swallowed error is not a handled error.
