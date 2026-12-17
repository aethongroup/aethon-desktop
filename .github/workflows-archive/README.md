# Archived workflows

GitHub Actions only runs files in `.github/workflows/`. These one-off workflows are kept here for reference and no longer run:

| File | Why it was archived |
|---|---|
| `forge-desk-1011.yml`, `forge-desk-105.yml`, `forge-desk-106.yml`, `forge-desk-107.yml`, `forge-desk-108.yml`, `forge-desk-109.yml`, `forge-desk-110.yml` | One-off FORGE desktop builds for 1.0.5 through 1.0.11. Each checked out `gate-forge-desk-1011` and expected the app source at the repo root. The source now lives in `forge-desk-src` on main. The current workflow is `forge-desktop2.yml`, which names its release from the version the tree carries. |
| `forge-mac-1010.yml`, `forge-mac-1011.yml`, `forge-mac-104.yml`, `forge-mac-109.yml` | One-off FORGE macOS builds for 1.0.4, 1.0.9, 1.0.10 and 1.0.11. Same gate-branch checkout, superseded by the current macOS workflow. |
| `prism-desk-1049.yml`, `prism-desk-1049b.yml`, `prism-desk-1050.yml`, `prism-desk-1051.yml`, `prism-desk-1053.yml` | One-off PRISM desktop builds for 1.0.49 through 1.0.53. Each checked out `gate-prism-desk-1053` with the source at the repo root. The source now lives in `prism/desk-src` on main and the current workflow is `prism-desk-1055.yml`. |
| `prism-mac-1053.yml` | One-off PRISM macOS 1.0.53 build from the same gate branch. |
| `forge-desk-1012.yml`, `forge-desk-1013.yml`, `forge-desk-1014.yml`, `forge-desk-1015.yml`, `forge-desk-1016.yml` | Pinned iteration builds for 1.0.12 through 1.0.16. Each hardcoded its version and published a release under it, so dispatching one built an old version rather than the current line - on 2026-12-12 that trap was walked into through this README, which named 1013 as current. Deleted on 2026-12-12 rather than archived, because a file in `.github/workflows/` can still be dispatched and an archived one is at least out of reach. Their pinned-payload and lint-baseline entries went with them in the same commit. `forge-desktop2.yml` is the FORGE desktop workflow. |

| `prism-mac-1043.yml`, `prism-mac-1044.yml`, `prism-mac-1045.yml`, `prism-mac-1048.yml` | PRISM macOS build tests for 1.0.43 to 1.0.48. They uploaded an artifact and published nothing, and `prism-build-mac.yml` is the PRISM macOS lane. Deleted on 2026-12-12 with their pipe-status baseline rows: a build test named after a version stops being true the first time the product moves, and the next person to read the file list sees four numbers and has to guess which one is current. |

| `styled-lucid-sentrix.yml` | "AETHON Setup Styled release LUCID and Sentrix". Archived on 2026-12-17: it created a release with `gh release create` and no `--draft` on tags `lucid-v1.2.1` and `sentrix-v1.8.6`, while LUCID is at 1.10.x, and no release with either tag has ever existed in this repository. Neither tag is a family declared in `tools/release/products.json` - `publish-platforms.sh` reads the family as everything before `-v`, so those are families `lucid` and `sentrix`, and the declared one is `lucid-desktop` - so the gate would refuse it rather than publish it. It was a fossil, not a door. If a styled setup build is ever wanted, point it at the declared family and let the gate decide. |

No workflow in `.github/workflows/` names a gate branch any more, and no gate branch is needed to run anything.

To run one again, move it back to `.github/workflows/` and change its checkout to `ref: main`, then copy `prism/desk-src` or `forge-desk-src` into `work/` the way the current workflows do.
