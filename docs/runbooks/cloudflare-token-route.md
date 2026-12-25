# Minting a Cloudflare token from an agent session

Written 2026-12-25 by the task that rolled the Pages deploy token, and used twice the same day: once to mint the standing deploy token, once to mint a one-job token for a deploy and delete it afterwards. Every command below was run; nothing here is from memory of the docs.

## What the route is

The Cloudflare dashboard is itself an API client. A browser tab that is signed in at `dash.cloudflare.com` can call `/api/v4/...` on the same origin with the session cookie as the credential. That means an agent with a signed-in cloud browser can create a scoped API token with no API key, no password, and no human.

Session POSTs work without a CSRF header. I proved that before relying on it: `POST /api/v4/user/tokens` with body `{}` returned a validation error (400), not a 403. A CSRF gate would have refused the request itself.

## Prerequisites

- A cloud browser lease whose saved profile is signed in on `dash.cloudflare.com`. Check first: `tools cloud_browser guidance --url https://dash.cloudflare.com/` says "signed in" per config. config-h was signed in.
- No curl needed: every call below is a `fetch` from the dashboard tab via `tools cloud_browser execute-js`.
- Write the script to a file and pass it with `--script-stdin < file`. Long inline `--script` strings with nested `await (...)` calls hit a parser error in the harness; plain sequential `var r = await fetch(...); var j = await r.json();` never did.

## The steps

1. **Open the dashboard tab.** `tools cloud_browser navigate --url https://dash.cloudflare.com/profile/api-tokens`. Confirm the page shows the account email, not a sign-in form.

2. **Find the account id.** `GET /api/v4/accounts` → `result[0].id`.
   This account: `a219dfe21bd9594e1d9903b361b4e1bf` ("Aethontechgroup@gmail.com's Account"), the one that owns the Pages project `maktab-library`.

3. **Find the permission group ids.** `GET /api/v4/user/tokens/permission_groups` → 450 groups were offered to this user. Match on the exact `name`, never on a guess:
   - `Pages Write` → `8d28297797f24fb8a0c332fe0866ec89`
   - `Workers Editor` (the dashboard calls it Workers Scripts: Edit) → `d7ba8d4dce414197a3efab21b2f87eb8`
   - `Workers KV Storage Write` → `f7f0eda5697f475c90846e879bab8666`
   - `Workers Admin` → `98d78cd2433d4c3687191bc0244ef948`

4. **Create the token.** `POST /api/v4/user/tokens` with:
   ```json
   {"name": "<what it is and what it may do>",
    "policies": [{"effect": "allow",
                  "resources": {"com.cloudflare.api.account.<ACCOUNT_ID>": "*"},
                  "permission_groups": [{"id": "<GROUP_ID>"}]}]}
   ```
   One policy, one permission group, one account. Not a broad token: if the value leaks, only that scope leaks.

5. **The value appears once**, in the response's `value` field. It is not retrievable later. Whatever you do next must handle it in that single step.

6. **Prove it before using it.** Two checks, both required:
   - `GET /api/v4/user/tokens/verify` with `Authorization: Bearer <value>` → `{"status":"active"}`. This proves the token exists and is live, nothing more.
   - one real read with the same header, e.g. `GET /api/v4/accounts/<ACCOUNT_ID>/pages/projects`. This proves the scope actually reaches the resource. A token can be active and still be unable to do the thing you minted it for.

7. **Store it, or keep it for one job.** For a standing token: `tools vault create --kind login --name "<name>" --sites cloudflare.com --fields '{"username":"<token name>","password":"<value>"}'`; for CLI use, `tools vault write-file --key password --name "<name>"` writes it to a private file, with the user asked once to allow sandbox use. For a one-job token: write it to a `chmod 600` file in the sandbox, use it, and go straight to step 8.

8. **Delete it when the job is done.** `DELETE /api/v4/user/tokens/<id>` from the dashboard session, then `GET /api/v4/user/tokens` and read the list back to prove it is gone. A Pages-only token cannot delete itself, so this is a second, separate visit to the dashboard, not a line in the deploy script. Do it in the same sitting.

## Two things that cost me time, so they need not cost you any

**Wrangler fails on `/memberships` before it uploads anything.** With a Pages-only token, `npx wrangler@3 pages deploy` stops with `Authentication error [code: 10000]` on a request to `/memberships` and a line about `User->User Details->Read`. The token is fine; wrangler is trying to discover the account. Set `CLOUDFLARE_ACCOUNT_ID` in the environment and it proceeds and uploads. Read that error as a missing environment variable, not as a bad credential.

**Deleting the token is a separate step from using it.** Nothing in the deploy path deletes it, and the token that did the job cannot delete itself. If you leave it, it outlives the job. The delete belongs in the same sitting as the mint.

## What this route cannot do, and the honest cost

**The value crosses the agent's own transcript once.** `vault create --fields` takes the password as an argument, and a script that returns the created token returns its value, so the value sits in a tool call, and tool calls are stored in the user's observation database. That is what happened with the standing deploy token: its value is in that task's transcript. It is not in a message, a file, a repo, or a chat channel, but it is readable later by anything that can read that agent's history.

If that cost is unacceptable for a given token, the alternative is `tools vault request`: the user opens a link and pastes the value themselves, so it never enters an agent's context. That route needs the user, which is the thing lanes are trying to avoid.

Mitigations that were applied and should be repeated:
- one permission group per token, one account, nothing else;
- a name that states the scope, so a human reading a token list knows what it can do;
- a standing token lives in the vault; a one-job token lives in one `chmod 600` file and is deleted with the job;
- tokens that are no longer needed are deleted, not left to rot. Three were deleted today: two older ones in the morning, and the one-job token after the 23-book deploy.

## Workers, specifically

Yes: the same route mints `Workers Editor` and `Workers KV Storage Write`, because both groups are in the list this user's session is offered at step 3. The one thing I have not proven is that this account's role will accept them at step 4; the proof is step 6, and it takes one minute. If step 4 returns a permission error, the group is visible but not grantable, and the answer is no for this user.

## Inventory as of 2026-12-25 12:35 EET

- User tokens: exactly one. `e69056d60ca44ed915ae04c599ee1969`, name "maktab-library pages deploy (Pages only, r2)", `Pages Write`, active.
- The one-job token `2807a44596d4b2b7d796efe818c35932` was minted at 12:33 and deleted at 12:35 after the deploy; the list read back afterwards shows only the standing token.
- Account-owned tokens (`GET /api/v4/accounts/<id>/tokens`): zero. The account list has one account.
- Nothing from 2026-12-23 remains.
