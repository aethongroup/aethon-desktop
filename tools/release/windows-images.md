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
