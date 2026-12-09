# lucid-agent - LUCID operating the Windows PC in Arabic

One process, one entry point. LUCID's desktop shell spawns it and talks to it
over a named pipe; the shell never imports its internals. Same shape on Android
behind the same state model.

## Why a pipe and not a URL

The page cannot reach a local app: an https page cannot open `http://127.0.0.1`,
cannot use a named pipe, and a `ws://` loopback socket is blocked as mixed
content. Only the Electron main process can reach local resources. So the
contract is an OS-level channel plus one narrow bridge.

## The contract

Pipe: `\\.\pipe\lucid-agent-v1` (overridable with `LUCID_AGENT_PIPE`).
NDJSON, UTF-8, one object per line, every message carries `v: 1`.

Handshake on connect:

    {"v":1,"app":"lucid-agent","version":"0.1.0",
     "caps":["plan","screen","input","files","clipboard","send","stop","permissions"],
     "protocol":"ndjson","surfaces":["windows"]}

Ops the shell sends: `task`, `approve`, `deny`, `permission`, `answer`, `stop`,
`state`, `permissions.list`, `permissions.revoke`. Unknown ops are ignored.

Events the agent emits: `state`, `plan`, `step`, `progress`, `permission`,
`ask`, `stopped`, `result`, `permissions`, `error`.

Card anatomy (shared with the island surface, one vocabulary):

- `plan` - the action card before anything runs: title line, then each step with
  `label_ar` and `detail_ar`, and `gated: true` on the ones that will stop.
- `step` - the same card live: `status` is `running | done | failed | denied |
  cancelled`, with `summary_ar` saying what it actually did.
- `progress` - real percentage for anything that takes time (bytes copied,
  files deleted), never a spinner.
- `permission` - the confirm card: `title_ar`, `lines_ar` (what, where, how
  many, how much), `irreversible` + `irreversible_ar`, `answers: ["deny",
  "once", "always"]`, `default_answer: "deny"`, `focus: "cancel"`.
- `ask` - a question the plan cannot answer itself (which Sara, what words).

## The hard limits, in code

`src/policy.js` runs before every step; `assertExecutable()` throws.

- Spending is blocked outright and no permission can unlock it: payment
  vocabulary in an instruction, in a typed string, or in the accessible name of
  the control about to be clicked.
- Passwords: a step never types into a field UI Automation reports as
  `IsPassword` (checked live, not only in the plan), and card-like numbers,
  6-digit codes and stored credentials are refused.
- Destructive shell commands (`rm -rf`, `format`, `del /s`, `shutdown`,
  `diskpart`) are refused.
- Deleting, overwriting outside the workspace, running a command, converting and
  sending always stop at the confirm card with the real numbers, computed by
  scanning the folder first.
- A message approval is bound to a SHA-256 of the exact words and attachments;
  if either changes, the approval is void.
- "Always" is scoped to one action plus one target (this person on this channel,
  this exact command, this file) and is revocable: `permissions.revoke`.
- Nothing irreversible or outgoing is pre-focused; the default answer is deny
  and Enter/Esc never approve.

## Layout

    src/index.js       composition root; starts the pipe server
    src/bridge.js      NDJSON pipe server, handshake, framing
    src/agent.js       task -> plan -> approve -> one step at a time -> stop
    src/planner.js     Egyptian Arabic -> plan; model plans are sanitised
    src/policy.js      the hard limits
    src/permissions.js deny / once / always, scoped and revocable
    src/describe.js    the consequence line on the confirm card
    src/executors.js   one function per step kind
    src/files.js       scan / delete / copy with real progress
    src/send.js        draft + approval bound by hash; channel adapters
    src/contacts.js    Arabic-tolerant name -> real contact, ambiguity stops
    src/win/*.js       the only place that talks to Windows
    ps/*.ps1           capture, uia, input, clipboard, apps, ocr, convert

## Windows layer

Every PowerShell script prints one JSON object and says why it failed instead of
failing silently. Text (Arabic included) is handed to PowerShell through a UTF-8
file, never through the command line, so the encoding cannot be mangled.
Typing uses `SendInput` with `KEYEVENTF_UNICODE`. Clicks prefer UI Automation
(`InvokePattern`) by control name and fall back to coordinates. Perception is
LUCID's own vision path first (the one that already reads images in chat), with
Windows OCR as the fallback, which reports honestly when the Arabic OCR pack is
not installed.

## Running

    node --test test/*.test.js      # 35 tests, no Windows needed
    node test/demo.js               # prints the cards in Arabic
    node src/index.js               # listens on the pipe

Environment: `LUCID_AGENT_PIPE`, `LUCID_WORKSPACE`, `LUCID_CONTACTS`,
`LUCID_GRANTS`.

## Verified and not verified

Verified here: the whole loop above a fake screen (35 tests), the pipe over a
real socket, the policy and permission behaviour, the confirm-card numbers
computed from real files, and the seven PowerShell scripts parsing cleanly with
PowerShell 7.4.6's own parser.

Not verified: every Windows API call at runtime - UI Automation, SendInput,
screen capture, Windows OCR, Start-menu launching, Word/LibreOffice conversion.
No Windows machine was available to this lane.
