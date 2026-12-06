# LUCID desktop shell

`main.js`, `preload.js` and `package.json` are the Electron shell as it ships. Committed from the
payload release `lucide-payload-v73i` (web build v73h, version 1.9.13), not from a working directory,
so these bytes are the shipped bytes:

| file | sha256 |
| --- | --- |
| main.js | a83bc21a0e0bc9ca03f916ab13fe4c8a358c776c8ab57604bedf7ca7fb9e6662 |
| preload.js | 9fc59a86c7e56164686ec517d91f13f898ae51f3d430d30dd16e34d24f4b5d4c |
| package.json | d08f6de6ea88c420693607a0842d67d408d0d6ed209b69a12a3856fc82b0f713 |

Why this directory exists: until it did, the only durable copies of the shell were the payload
tarballs and a temp directory, and a temp directory is not a source of truth.

Two things the shell has to keep, because sign-in and updates depend on them:

- `aethon:fetch` allows both `https://aethongroup.pages.dev` and `https://datumhq.pages.dev`.
  `aethongroup` answers `/api/auth/*` with a 301 to `datumhq`, and a 301 turns the handoff POST into
  a GET, so the exchange is made against `datumhq`. A shell that allows only `BASE` drops the fixed
  renderer's request with `{status: 0}` and sign-in fails with nothing on screen.
- The update hooks stay gated on `app.isPackaged === true`. The desktop build's own gate greps for
  that exact string.

The build (`tools/release/make-payload.mjs --desktop lucid-desk-src`) copies exactly these three
files plus `www/` from the web tree into the payload; the workflows then copy the payload's
`main.js`, `preload.js` and `package.json` over the gate-branch checkout and check them by hash
against the payload manifest. Bump `version` here for each release, and keep this directory equal to
the payload that ships.
