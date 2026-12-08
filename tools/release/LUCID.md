# LUCID

Notes owned by the LUCID work: the provider order, what a build costs, and why the usage counter exists.
The release and payload notes live in `tools/release/README.md` and are not edited from here.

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
