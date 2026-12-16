# DATUM hub

One program that holds every program the company has, published or not, and opens each one at its
newest live build. Open it, choose Computer or Mobile, and the catalogue lists what the fleet has
actually published: the version, the day it was released, and whether it is live on the company site
or still a draft.

- **The list is not typed into the program.** The hub reads `fleet.json` at the root of this repo and
  the releases API every time it opens, and again every minute while the catalogue is on screen. A
  build published a minute ago is already there, and a new program needs one line in `fleet.json`,
  never a new hub release.
- **Newest means newest by release date**, not by sorting version strings, because the fleets do not
  share a version scheme.
- **The computer side runs what is installed** and says so when the feed carries something newer:
  a card reads `installed 0.1.10 · live 0.1.14` and offers Update beside Run. If a program refuses to
  start, the hub shows what it said instead of pretending it opened.
- **Nothing published is still shown.** A program with no build says "not published yet"; one that is
  built but not on the company site is marked Draft. That is half of what the hub is for.
- **The web button is a quick look**, opening the program's deployed site full screen with the cache
  bypassed. It is never a stand-in for the program itself.

**What this release carries:** Linux (AppImage and deb) and Windows (installer), all three built by
the runner from this tag. No macOS leg - the macOS runner queue is capacity this repo does not have
to spare, and a release should not wait on it.

**Not in this release:** the Android half of the entry choice. The hub on a phone needs its own
build and that does not exist yet. The Mobile side of the desktop hub lists the phone builds and
their installers, which is not the same thing as running the hub on the phone.

**Tested where it was tested:** on Linux the packaged AppImage was opened and its catalogue drawn,
and install, run, update and the web quick look were exercised against real releases. The Windows
installer is built and checked for existence by this workflow, but the hub has not been opened on a
physical Windows machine yet - if it misbehaves there, that is the first thing to look at. Not tested
on a real phone.

Unsigned like the rest of the fleet's desktop builds: Windows shows a SmartScreen warning (More
info, then Run anyway).

## Install

- **Windows:** download `DATUM-<version>-Setup.exe` and run it. The installer asks where to put it
  and installs per user, so no administrator password is needed.
- **Linux (AppImage):** download `DATUM-<version>.AppImage`, `chmod +x` it, run it. It needs FUSE,
  which every desktop distribution ships; on a system without it, use the deb.
- **Linux (deb):** `sudo apt install ./datum-hub_<version>_amd64.deb`
