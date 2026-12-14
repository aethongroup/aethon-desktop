# The live router bundle lives in aethongroup/aethon-dl, not here

  repo     aethongroup/aethon-dl
  commit   8d21854
  bytes    72,039
  sha256   0c4cd6553f02987df0a6ad7dd00d314c5e3cdf632f1c8e5392b9ccf5999f3d40

Both script names answer with this bundle, byte-identical - `aethon-dl` and `datum-dl`. It is the only
complete copy of what the router actually runs: the readable source beside this directory has never had
the version-document layer, the last-good registry, the asset streaming with hash verification, the
naming guards or the alhayat family.

There is deliberately no second copy here. Two copies of a file whose whole problem was that copies
drift is the joke writing itself. This directory holds the checksum and the pointer; the bytes live in
the dedicated repo.

## What a deploy may do

Build from the captured bundle in aethongroup/aethon-dl, never from `worker.js`, until parity is proved.
Parity means answering identically to live, 404s included: `tools/release/router-parity.mjs` asks both
hosts the same thirteen questions. Four routes in the live bundle answer 404 today - `/versions.json`,
`/document/versions.json`, `/lastgood` and `/lastgood/<product>/<os>` - so they are known-unbound, not
working, and a candidate that makes them answer is a named behaviour change with its own proof rather
than a side effect of a port.

`worker.js` beside this directory is the source of intent, not the source of the build.
