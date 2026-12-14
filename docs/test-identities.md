# Test identities

One page, so a test account nobody can find does not become a test account that does not exist.

## LUCID - two identities, deliberately separate

A credential two systems read is a credential whose rotation breaks both at once, so there are two: one the
agent reads from the vault by hand, one the emulator run reads from a repo secret. Both are on unroutable
`.invalid` addresses, so neither can receive mail and neither can be confused with a person.

### The CI identity - `lucid-ci-test@datum-qa.invalid`

| where | what | for |
| --- | --- | --- |
| GitHub repo secret **`LUCID_QA_ACCOUNT`** | JSON `{"email","password"}` | the emulator run, which cannot read the vault |
| Vault entry **"LUCID CI test identity"** (login, sites `datumhq.pages.dev`, `lucid-aethon.pages.dev`, agent entry) | username + password | the record, and rotating it |

Created 2026-12-13. Signup answered `ok:true` with a token; `POST /api/auth/login` with the same pair
answered `ok:true` with a token. The password was minted by a program into a file, never printed: the file
went to the secret first and then to the vault, which deletes it.

### The vault identity - `lucid-qa-test@datum-qa.invalid`

Created 2026-12-13 to prove that a person can sign in from inside the installed app. It is a machine
credential on an account we created on our own system, not one of the owner's secrets.

**Where it lives**

| where | what | for |
| --- | --- | --- |
| Vault entry **"LUCID QA test identity"** (login, sites `datumhq.pages.dev`, `lucid-aethon.pages.dev`, agent entry) | username + password | the agent signing in by hand, and the record of the credential |
| GitHub repo secret **`LUCID_QA_ACCOUNT`** (pending) | the same username and password | the emulator run, which cannot read the vault |

The address is deliberately unroutable (`.invalid`): a password reset on it cannot reach a person, by
construction. That is the point of it, not an oversight.

**How it was made.** `POST https://datumhq.pages.dev/api/auth/signup` with `{"email","password"}`, then
`POST /api/auth/login` with the same pair, which answered `ok:true` and a token. The account client the
site loads is `https://datumhq.pages.dev/datum-account.js`; the API is `/api/auth/`. `GET /api/auth/me`
answers `{"ok":false,"error":"no_session"}` when signed out.

**A finding, recorded here because it is where we found it. Needs a decision before any product stores
real user data.** `/api/auth/signup` does not verify the mailbox: it answered `ok:true` and issued a token
for `probe@example.invalid`, an address that cannot exist.

So an account's real owner is not the person who set the password - it is the person who can receive mail
at that address. Two consequences, and only the first is obvious:

- A person who signs up with a typo'd or borrowed address loses the account the day the mailbox owner
  resets it, with no path back, because the reset goes to a mailbox they never had.
- The reset path belongs to whoever owns the mailbox. Any product where that is true cannot honestly say
  "this is your account" - and for an app that will hold a student's lecture notes, that is the wrong
  foundation to build on.

Anyone can therefore register an address they do not own, and the account then exists under someone
else's name. Fixing it means email verification, which is a product decision and a real piece of work -
not something to start at the end of a night. This file records it; it does not fix it.

**How to rotate.** Create a new identity and update the rows above - for the CI identity that is the
secret and the vault entry together, for the vault identity just its row:

1. Write a new password to a file with a program, never by hand: `python3 -c` printing nothing.
2. `POST /api/auth/signup` with a fresh address and that password; confirm `POST /api/auth/login` answers
   `ok:true`.
3. Set the repo secret from the same file, then save it to the vault with `tools vault create
   --password-path <file>` (the vault reads and deletes the file, so the plaintext exists only in transit).
4. Update the two rows here. Do not keep the old account: there is no delete endpoint today, so name the
   old address here as retired rather than leaving it unmentioned.
