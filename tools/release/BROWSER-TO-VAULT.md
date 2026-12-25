# Moving a page-generated secret into the vault without printing it

Written 2026-12-25, after minting a Groq API key in its console and storing it without the value ever
entering an agent transcript.

## The method

1. Read the value out of the DOM **with the tool's output redirected to a file**:
   `tools cloud_browser execute-js --lease-id ... --tab-id ... --script '<script that returns the match>' > /tmp/raw.txt`
   The script holds only a regex. The redirect is the whole trick: without it the same call prints the
   secret into the transcript.
2. Reduce it to one line and check only its shape:
   `grep -oE '<pattern>' /tmp/raw.txt | head -1 | tr -d '\n' > /tmp/key`
   **Shape check is `wc -c` and the fixed prefix only.** On 2026-12-25 a `cut -c1-6` was blocked before it
   ran: only the first four characters of a Groq key are the fixed prefix, so six characters exposes two of
   the credential. Never slice past the fixed prefix.
3. Hand the file to the vault: `tools vault create --kind login --name '<entry>' --password-path /tmp/key
   --sites <domain>`. The vault reads it, encrypts it and deletes the file. The result is metadata only;
   its `copy_url` is the user's only way to see the value and goes to the parent verbatim.
4. Navigate the tab away (`about:blank`) so the secret leaves the DOM, and never take a screenshot while it
   is on the page.

## What the vault cannot do here

There is **no `vault write-file`** in this CLI (checked 2026-12-25: `tools find vault` lists list, import,
create, update, fill, request, allow-site, delete). The vault is write-only to a task agent: a secret that
has been saved cannot be read back into a command by the same agent that saved it. So a secret that has to
reach a third-party API must be moved in the same session it is minted, or the credential must be made
available to the agent by another route.

## Live model lists, not remembered names

2026-12-25: `llama-3.1-8b-instant` answered 404 "does not exist or you do not have access to it" on an
account whose own `/openai/v1/models` listed `openai/gpt-oss-20b`, `openai/gpt-oss-120b`, `allam-2-7b`,
`whisper-large-v3` and others. A model name in an older note is a memory, not a fact: read the account's
live model list and pick from it, and quote the 404 as the evidence that the name was stale.
