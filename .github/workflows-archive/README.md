# Archived workflows

GitHub Actions only runs files in `.github/workflows/`. These one-off workflows are kept here for reference and no longer run:

| File | Why it was archived |
|---|---|
| `forge-desk-1011.yml`, `forge-desk-105.yml`, `forge-desk-106.yml`, `forge-desk-107.yml`, `forge-desk-108.yml`, `forge-desk-109.yml`, `forge-desk-110.yml` | One-off FORGE desktop builds for 1.0.5 through 1.0.11. Each checked out `gate-forge-desk-1011` and expected the app source at the repo root. The source now lives in `forge-desk-src` on main. The current workflow is `forge-desktop2.yml`, which names its release from the version the tree carries. |
| `forge-mac-1010.yml`, `forge-mac-1011.yml`, `forge-mac-104.yml`, `forge-mac-109.yml` | One-off FORGE macOS builds for 1.0.4, 1.0.9, 1.0.10 and 1.0.11. Same gate-branch checkout, superseded by the current macOS workflow. |
| `prism-desk-1049.yml`, `prism-desk-1049b.yml`, `prism-desk-1050.yml`, `prism-desk-1051.yml`, `prism-desk-1053.yml` | One-off PRISM desktop builds for 1.0.49 through 1.0.53. Each checked out `gate-prism-desk-1053` with the source at the repo root. The source now lives in `prism/desk-src` on main and the current workflow is `prism-desk-1055.yml`. |
| `prism-mac-1053.yml` | One-off PRISM macOS 1.0.53 build from the same gate branch. |
| `forge-desk-1012.yml`, `forge-desk-1013.yml`, `forge-desk-1014.yml`, `forge-desk-1015.yml`, `forge-desk-1016.yml` | Pinned iteration builds for 1.0.12 through 1.0.16. Each hardcoded its version and published a release under it, so dispatching one built an old version rather than the current line - on 2026-12-12 that trap was walked into through this README, which named 1013 as current. Deleted on 2026-12-12 rather than archived, because a file in `.github/workflows/` can still be dispatched and an archived one is at least out of reach. Their pinned-payload and lint-baseline entries went with them in the same commit. `forge-desktop2.yml` is the FORGE desktop workflow. |

No workflow in `.github/workflows/` names a gate branch any more, and no gate branch is needed to run anything.

To run one again, move it back to `.github/workflows/` and change its checkout to `ref: main`, then copy `prism/desk-src` or `forge-desk-src` into `work/` the way the current workflows do.
