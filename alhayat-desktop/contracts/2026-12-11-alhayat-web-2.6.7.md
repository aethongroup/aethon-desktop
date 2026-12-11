# Link contracts for alhayat-web-2.6.7 - the digest this result belongs to

Run: 2026-12-11, by the Al-Hayat build lane, against https://alhayat-789.pages.dev/

Page measured immediately before the run and again immediately after it, from the same URL:

- sha256 aad8ef6839478660f6062889db80813837b2b2ff9c1a7a825816bf432cc9ec84
- 883973 bytes
- stamp alhayat-web-2.6.7
- identical before and after, so the version tested is the version served

Result: LINK CONTRACTS OK. Per contract, from the run's own output:

1. SHARE ASSERT OK - a link with a stored name opens the room.
2. OLDFORMAT ASSERT OK - a pre-2.5 '#/r/' link asks for the teacher's link instead of opening.
3. COLD ASSERT OK - a fresh phone with the link and a typed name gets in.
4. REVOKED ASSERT OK - a cancelled link is refused, and the hash is computed outside the page.
5. CANCEL WRITER OK - the teacher's cancel control publishes exactly the hash the reader refuses,
   and a link minted after the cancel opens the room.

## How this was produced, so the next person does not have to guess

The deploy script (bench-alhayat tools/deploy-alhayat.sh) does NOT run these contracts. It
deploys, asserts the artifact's directory and file behaviour, and prints the deployment URL.
The five contracts are run by hand afterwards with bench-alhayat tools/assert-link-contracts.sh
<base-url>, which drives a real browser. So a pin may only move on the strength of a run recorded
like this one, not on the strength of a deploy having succeeded.

## Known limits of this result

- Contract 5 is a consistency check between the writer and the reader in the same build, not an
  independent implementation of the hash.
- These are behaviour checks against the live site. They do not measure the page digest; the
  digest above is measured separately and bound to the run by being taken either side of it.
