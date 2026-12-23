// The ORION ISO, declared. One release, two parts, each under the 2 GiB a release asset may be.
//
// Why a declared constant and not a product row. The feed's product/platform map is the router's own
// table: every key in it becomes a page card, a /latest rule, a /version rule and a /sha256 rule, and
// dl-latest-parity walks every row demanding that /latest and /version agree. The ISO is deliberately
// unpublished - the release is a prerelease, and the generator's own rule is that a prerelease is not
// offered as a download - so a product row for it would be four lies at once, the worst being a public
// download card for something we decided not to advertise.
//
// What it is instead: a separate map, `parts`, beside `products` in versions.json, and the /dl rules a
// person's click uses. The page does not render it (the page iterates PRODUCTS), parity does not touch
// it (parity walks platforms), and check-download-links.py verifies a /dl rule against it including the
// size and the digest.
//
// The numbers here are the source. The generation refuses rather than publishes when the release no
// longer matches them: size from the release API, digest from the release's own SHA256SUMS.parts asset.
// A moved, replaced or re-uploaded part is a refusal, not a stale link nobody checks.
//
// Sizes and digests measured 2026-12-13 from the asset's own Content-Length after the redirect and from
// SHA256SUMS.parts in the same release. The assembled ISO, for the record, is
// 32907299dbf235dd679503d55e2843b1aaee8c5f8ef05056bdbe0af764498da3 (SHA256SUM.iso.txt).
export const ISO_PARTS = [
  {
    path: 'orion-iso/part-1',
    repo: 'aethongroup/orion-os',
    tag: 'orion-v0.9.0-b158',
    file: 'orion-os-0.9-amd64.iso.7z.001',
    size: 1408237568,
    sha256: 'a56e121cc6468a7aca2e84ac33fd7cc298f227d027b0ed74c13f5aff7f12189f',
  },
  {
    path: 'orion-iso/part-2',
    repo: 'aethongroup/orion-os',
    tag: 'orion-v0.9.0-b158',
    file: 'orion-os-0.9-amd64.iso.7z.002',
    size: 1279705242,
    sha256: 'bf92869dcf97e446d8dad66d80859fe0bbda50376cb5e375b5f9fb6fb59d0bb0',
  },
];

export const partUrl = (p) => `https://github.com/${p.repo}/releases/download/${p.tag}/${p.file}`;
