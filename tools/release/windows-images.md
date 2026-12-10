# Which Windows a `runs-on:` label actually gets

`windows-latest` is a label, not a build. The image underneath it changes without notice, and two
labels can sit on the same image or on different ones. A Windows result that does not carry its
image release is not a result, so every install row prints the `Image Release:` line beside its
verdict.

Measured on **2026-12-10 at 09:56Z** (run 48519471403, `image-label` job, same hash-checked LUCID
installer on each label):

| label | image release | OS build | LUCID 1.9.97 silent install |
| --- | --- | --- | --- |
| `windows-latest` | `win25-vs2026/20261129.326` | 26100 (Server 2025) | exit 0x00000000, exe found |
| `windows-2025` | `win25-vs2026/20261129.326` | 26100 (Server 2025) | exit 0x00000000, exe found |
| `windows-2022` | `win22/20261129.381` | 20348 (Server 2022) | exit 0x00000000, exe found |

Two things follow, and both cost time if they are rediscovered:

1. `windows-latest` and `windows-2025` are the same image here, so a matrix over both measures the
   same machine twice. `windows-2022` is a genuinely different one.
2. There is **no label that pins an image build**. `20261207.335`, the build on which LUCID's
   assisted installer crashes with `0xC0000005` in `System.dll`, was not served to any of the three
   labels from this pool on the date above; the newest available was `20261129.326`. A test that
   needs a specific build has to run where that build is actually served, not here.

This file is true as of its date. The label is a moving target, so re-check it before relying on it.

## Installer shape, as it stands on the same date

Read out of each product's packaging config, because it decides which installer code path runs:

| product | `nsis.oneClick` | source |
| --- | --- | --- |
| LUCID | `false` (assisted wizard) | `lucid-desk-src/package.json` |
| PRISM | `true` (one-click) | `prism/desk-src/package.json` |
| EON | **no key at all**, so electron-builder's default `true` (one-click) | `aethongroup/eon`, `desktop/package.json` |

EON having no `oneClick` key is the kind of fact that gets re-derived wrongly later: absent means
one-click, not assisted.

## The four-repeat matrix, 10 Dec 2026 (run 48521390340)

Twenty-four legs, LUCID 1.9.97 and EON 1.12.14, four repeats per app per label. A leg is a crash when
the installer process exited with a code other than `0x00000000`, or the installed exe was not found.

| label | image build | LUCID crashed | EON crashed |
| --- | --- | --- | --- |
| `windows-latest` | `win25-vs2026/20261129.326` | 0 of 4 | 1 of 4 (repeat 3) |
| `windows-2025` | `win25-vs2026/20261129.326` | 1 of 4 (repeat 1) | 0 of 4 |
| `windows-2022` | `win22/20261129.381` | 0 of 4 | 0 of 4 |

Both crashes are the same event, from Windows' own Application Error log:

    Faulting module name: System.dll, version: 0.0.0.0, time stamp: 0x5c157efa
    Exception code: 0xc0000005, Fault offset: 0x00001581

Same module, same offset, same module time stamp, in two different products' installers, on the same
image build - and neither product crashed on `win22/20261129.381`. So the fault follows the image build,
not the product, and it is in the installer runtime both of them carry rather than in either app.

Two things this settles:

1. `20261129.326` is not a clean image. It fails about one leg in eight here and roughly one in four
   per label-and-app cell; "installs 4 of 4 on .326" is true of a single run, not of the build.
2. A single leg proves nothing on this image. Four repeats per cell is the smallest number that
   separated a crash from a pass in this matrix, which is why the repeats exist.

## Standing rules from 10 Dec 2026

1. **The release path is pinned to a label, not an image build.** `desktop-release.yml`'s Windows job runs
   on `windows-2022` and its first step refuses the run unless `ImageOS` is `win22`. The build number is
   recorded on every run (`IMAGE_BUILD`, and the `.sha256` sidecar's `# built on` line) and required on
   none. Revised 10 Dec 2026 by fleet ruling: an exact build pin is a coin flip during a rollout, and the
   fleet lost both sides of it. GitHub rolls an image out over hours and a label serves whichever build a
   given runner gets, so the same afternoon EON's release was refused on `win22/20261129.381` while
   install-probe run 48569356336's 8 `windows-2022` cells were all handed `.381`, twenty minutes after the
   pin had moved to `.389`. Both readings were true. The label is the control - `windows-2022` is what keeps
   the release off `win25`, where the `0xC0000005` crashes live - and the build number is a timestamp that
   churns under us. The earlier suffix rule (accept the build or the same build with a numeric re-roll
   suffix, refuse everything else) is gone with the build pin: there is no build number left to compare.
2. **The probe never publishes.** `install-probe-win.yml` runs the same hash-checked installer on
   `windows-latest`, `windows-2025` and `windows-2022` and has no release step and no write permission. A
   probe that can publish is not a probe.
3. **One leg is one leg.** No gate may call a label clean from a single run. Counts, with the image build
   named, or nothing. Four repeats per cell is the smallest number that separated a crash from a pass here.
4. **The machine travels with the file, in its own file.** The Windows release carries
   `<PRODUCT>-<VERSION>-windows.build.txt` reading `# built on <ImageOS>/<ImageVersion> at commit <sha>`, so a
   crash report six weeks from now names the machine that made the installer. It was a comment line inside the
   `.sha256` for four hours on 10 Dec and two readers of a sidecar broke on it: the publisher took "built" for
   a hash and "on" for an asset name and refused EON's installer, and `verify-release-exact.sh` reads the first
   line's first field. A checksum file stays a checksum file.

## 10 Dec 2026, 16:40 - the pin moved off a retired image

`win22/20261129.381` stopped being served that afternoon: the desktop release job asked for
`windows-2022` and got `win22/20261207.389.1`, so the pin refused three releases in a row (EON twice,
and every desktop release behind it). A pin to an image GitHub no longer serves is a stopped clock, not
a supply-chain control: it refuses everything and measures nothing.

The pin in `desktop-release.yml` read `20261207.389` for part of that afternoon, with the same rule as
before - the exact build, or that build with a numeric re-roll suffix, and nothing else. It has since been
replaced by the label pin described in rule 1, for the reason given there. What was known when it moved:
EON 1.12.14 installed on `win22/20261207.389` in 2 of 2 legs (probe run 48573108940, repeats 2 and 3,
exit `0x00000000`, exe found) and 2 of 2 on `20261129.381` (repeats 1 and 4). The four-repeat matrix on
`.389` was dispatched as run 48583113964 at the same moment. **If that run shows a crash on `.389`, this
pin moves back and the next release waits** - rule 1 above still holds, and this note records a decision
taken under time pressure, not a reason to skip the matrix next time.

The same run also produced the first crash outside the build this pin was written for: EON on
`windows-latest` repeat 3, exit `0xC0000005`, exe not found - on `win25-vs2026`, not on the pinned build.
