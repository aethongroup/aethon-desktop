# The live router bundle, kept because it is the only complete copy

Fetched 2026-12-14T11:21Z from the Cloudflare API, both script names:

    GET /accounts/958e5017e0e74e6858938ea978382ae9/workers/scripts/aethon-dl
    GET /accounts/958e5017e0e74e6858938ea978382ae9/workers/scripts/datum-dl

Both answers are a multipart body; the part named `worker.js` is this file.

  bytes   72,039
  sha256  0c4cd6553f02987df0a6ad7dd00d314c5e3cdf632f1c8e5392b9ccf5999f3d40
  both script names byte-identical

## Why it is here

`worker.js` beside this directory is the source the deploy builds from. It is not the build that is
serving. The live bundle names functions the repo source does not contain - `latestFromDocument`,
`documentIsBehind`, `readLastGood`, `noteLastGoodMiss`, `rawRowFromDocument` - so the router has been
running ahead of its source, and a deploy from the repo file would replace what serves every download
in the company with something older, while reporting success.

Until the two are reconciled, this file is the reference: any deploy must either reproduce these bytes
or say exactly which behaviour it is changing and why.

## What is NOT a difference

A literal-level comparison is a weak instrument here: the repo file is unminified (123,791 bytes) and
this one is minified (72,039), so names and quoting differ everywhere. The routes that were reported
missing - `/versions.json`, `/lastgood`, `/sha256` - are present in the repo source. The difference
that matters is the set of behaviours, not the set of strings.
