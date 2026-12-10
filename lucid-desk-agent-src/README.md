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

Verified on the Windows runner (GitHub Actions, Windows Server 2022), from the
run's own rows and not from a local render: the unit suite on Windows, the global
keyboard hook no longer holding the process open, SendInput typing Arabic and the
clipboard reading it back (28 of 28 events, a 40-byte INPUT struct, the text
equal), the .xlsx and .pptx packages well formed with their Arabic, chart values,
slide text and RTL, and the browser opening a page and LUCID reading it out of
the accessibility tree, after waiting for the browser's frame window to exist
rather than judging the window list 1.9 seconds after launch.

Not verified, and not verifiable on this account: driving Word, Excel and
PowerPoint. No machine here has Office - the Windows runner image ships none, and
the account has no other Windows machine - so those rows report could_not_run with
their reason on every run. A green capability run covers the rows that can be
measured and is never coverage of Office. Windows OCR with Arabic is in the same
position unless the optional OCR language capability installs on the runner: the
workflow attempts the install and then asks the OCR engine which languages it
has - asking whether an `ar-SA` recognizer can actually be created, not only
whether the language is listed - so the run page says whether the pack took rather
than whether the command returned. On the last run it did not take, and the step
said so instead of reporting success.

Verified above the Windows boundary: the whole loop against a fake screen (127
tests), the pipe over a real socket, the policy and permission behaviour, the
confirm-card numbers computed from real files, and every PowerShell script parsing
cleanly with PowerShell 7.4.6's own parser.

## Pipe contract (what the island reads)

Two shapes go over `\\.\pipe\lucid-agent-v1`, and the card never invents a third.

The agent's own events (`plan`, `step`, `permission`, `ask`, `result`, `state`, `stopped`) carry the detail. After every one of them it also emits the island lane's shape, so the strip and the card can only ever show the same thing:

```json
{
  "v": 1, "op": "agent", "event": "agent",
  "id": "pl1a2b3c4", "title": "...",
  "state": "running | done | stopped | waiting",
  "steps": [{ "n": 1, "id": "s1", "label": "...", "detail": "...", "status": "done", "gated": false, "summary": "..." }],
  "progress": { "value": 3, "max": 10, "label": "3 / 10" },
  "footer": "...", "notice": "...", "canStop": true,
  "dir": "rtl",
  "orb": { "state": "working", "asset": "assets/orb/orb-working.png" }
}
```

The orb is the island's own four files, copied unchanged into `assets/orb/` (128x128, idle/listening/working/done). The card picks the file from the state, it never draws a character: `waiting` shows listening because the agent is waiting on him, `stopped` falls back to idle because nothing is running.

Inbound, the same op takes an action: `{"v":1,"op":"agent","action":"stop"}`, plus `approve`/`deny` with `id`, and `decide` with `request_id` and `decision`.

The confirm card has no home in the plan shape, so it rides on the same op as an optional `confirm` object emitted with `state: "waiting"`: `{title, lines[], irreversible, irreversible_text, action_hint, answers[{key,decision,label}], default_decision, focus}`. Three answers, default deny, focus on cancel, and `decide` is the only way to answer it. It is cleared the moment it is answered or stopped.

## Compose-only sending

`send_message` prepares the message and stops. It resolves the name to a real contact, shows the exact words, binds the approval to the SHA-256 of those words and the attachment list, then opens the user's own app with the words ready. The last press is his, and the card says so: the confirm card for this path reads "أجهّز الرسالة لـ…؟" with "أيوه، جهّزها", `irreversible: false`, and a line telling him he presses send himself. The step line reads "الرسالة جاهزة في WhatsApp، دوس إرسال"، never "اتبعتت".

- `src/compose.js` builds the request and holds no key path at all: it cannot press send, so "it sent something" is not a thing this module can do.
- A WhatsApp contact with a number gets `whatsapp://send?phone=…&text=…`; with no number it opens WhatsApp and says he picks the chat. No number is ever invented, and a three-digit number is not a number.
- An email contact gets `mailto:` with the body encoded exactly. A malformed address falls back to the clipboard instead of opening the wrong thing.
- A file never rides in a link. It is flagged `manual_attach` and the card names it.
- The words always go to the clipboard first, so nothing is lost if the app opens somewhere else.
- `send.CHANNELS[x].sends` decides the sentence: only a channel that really delivers may say "اتبعتت". A composer that fails fails the step; it never reports a delivery.
- `verify/compose-check.ps1` proves the three things that can be proven on Windows: which handlers exist, that the exact Arabic words survive into the clipboard, and that `ps/compose.ps1` contains no key or click path at all.

Contacts come from a JSON file (`LUCID_CONTACTS`) today. There is no Windows address book yet, so "send to a person by name" works only for names in that file.

## Stop from anywhere

The stop chord is the one control that has to work while a game owns the screen, so it is a low-level keyboard hook (`ps/hotkey.ps1`), not a hotkey registered to our window: a fullscreen game has the focus, and anything that needs our window active never fires. The hook runs in its own process, prints one JSON line per event, and always calls the next hook, so it can never eat the game's input.

- Default chords: stop `ctrl+alt+s`, summon `ctrl+alt+l`, both overridable with `LUCID_STOP_CHORD` / `LUCID_SUMMON_CHORD`. A chord that cannot be parsed (`s` with no modifier, an unknown key) is reported as `stop_chord_invalid` instead of being registered as nothing. The chord itself is the user's choice.
- The stop goes through the same `{op:"stop"}` the card uses, so the keyboard and the card cannot diverge: in-flight work aborts, pending permissions are denied, and a waiting plan is cancelled.
- Nothing visual can be seen over a fullscreen game, so the stop is confirmed with a sound (`ps/notify.ps1`, system sound then a beep fallback), and the report says whether it was heard.
- `verify/hotkey-check.ps1` proves three things: the hook installs, the chord fires while another app has the focus, and the hook always passes keys through. It does not prove behaviour over a true exclusive-fullscreen game, and says so in its own output.

## Contacts

Three sources, strongest first: the numbers he taught LUCID, then the Windows contact store (WinRT, `AllContactsReadOnly`, the store the People app and Outlook fill), then a JSON supplement. A taught name shadows an imported one.

- An unknown name gets one question: the number to use. The moment he gives it, the mapping is saved (`src/contactstore.js`, atomic write), so the next "ابعت لسارة" works.
- Nothing invents a number, guesses a near-match, or sends to an unconfirmed one. A three-digit answer is not a number.
- The confirm card shows the number and says where it came from ("ده اللي علمتني بيه، راجعه"), so a wrong entry is visible before approval rather than after.
- If the store cannot write, the card says the number was not kept instead of pretending it was.
- `verify/contacts-check.ps1` reports what the Windows store actually returns on the machine: whether it opens, how many entries, how many carry a phone. Numbers are counted, never printed.

## Browser executor

Four steps drive a real browser the way a person does, through the accessibility tree, never by pixel guessing:

- `open_url`: a URL a person would type (`google.com`) becomes `https://google.com/`; only http and https are allowed, so `javascript:` and `file:` are refused before the browser is touched. It reports the window that actually came to the front, not the one we hoped for.
- `page_read`: reads the page text a person would see, not every control in the tree.
- `browser_click`: finds a control by its accessible name, exact first, then prefix, then substring. Two controls matching means no press at all, because on a real page that is a search box and a buy button.
- `browser_type`: writes the exact text through a UTF-8 file. A password field is refused on the Windows side by `IsPassword`, and a card number or a 6-digit code is refused by policy before anything is typed.

The money and secret limits apply here exactly as on the desktop: a control named "اشتري" or "ادفع" is a spend and is blocked, not gated. "Always" is scoped to the step kind and the control name.

`verify/browser-check.ps1` opens a local HTML file in the real default browser, reads it, presses a button by name, and checks the page changed. A browser that does not expose its accessibility tree is reported `could_not_run` with `browser_tree_not_exposed`, not as a pass: driving by name needs that tree. Not wired into the workflow yet.
