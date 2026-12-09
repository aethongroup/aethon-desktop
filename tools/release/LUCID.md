# LUCID

Notes owned by the LUCID work: the provider order, what a build costs, and why the usage counter exists.
The release and payload notes live in `tools/release/README.md` and are not edited from here.

## What a build costs in Workers AI neurons

Workers AI does not return a neuron count, so the number is tokens times Cloudflare's published rate
per model. Input is measured from `BUILD_SYS` (1,831 chars, ~490 tokens); output is the 13,200-character
document the build path actually returns (~3,300 tokens). Every Workers AI build row in the `usage`
table now records the token counts the response carried.

| model | rate (in / out per M tokens) | neurons per build | builds per 10,000-neuron day |
| --- | --- | --- | --- |
| @cf/qwen/qwen2.5-coder-32b-instruct | 60,000 / 90,909 | ~329 | 30 |
| @cf/meta/llama-3.3-70b-instruct-fp8-fast | 26,668 / 204,805 | ~689 | 14 |
| @cf/mistralai/mistral-small-3.1-24b-instruct | 31,876 / 50,488 | ~182 | 54 |
| @cf/meta/llama-3.1-8b-instruct | 4,119 / 34,868 | ~117 | 85 |

`@cf/black-forest-labs/flux-1-schnell` at 768x768 and 6 steps is ~68 neurons per image (146 a day).
Rates read from https://developers.cloudflare.com/workers-ai/platform/pricing/ on 2026-12-08.

This is why the provider order is Gemini, Gemini lite, Pollinations, then Workers AI: one build through
the 70b spends 7% of the account's whole daily allowance, which is shared with three other products.

## Why the usage counter exists: the before-picture

On 2026-12-07 the build path failed roughly 97% of the time and nothing showed it. Cloudflare recorded
6,115 requests to `mistral-small-3.1-24b` that day for 38,481 neurons, which is 6.3 neurons per request;
a real build through that model costs ~182 and a chat reply ~30-40. So at most ~200 of those requests
did any work, and the rest were refused by the daily allowance before they cost anything. Every failure
was caught and swallowed, and a text model then answered the build prompt with an outline that looked
like a reply. Nobody could see any of it from outside.

After the counter and the document contract: four builds out of four returned complete HTML documents
(11,445 / 14,801 / 13,447 characters in English, 11,540 in Arabic), and the first five minutes of
`/api/health` named two features that were down (image and vision) with the exact model and error.

The lesson in one line: a swallowed error is not a handled error.

## Narrow fields: a translated string can be correct and still not fit

The settings screen puts some strings in a 118px box at 360px wide, and a placeholder longer than that
is clipped mid-word. Greek shipped as "Το όνομά σου (προα…" - every key present, every gate green, and
still visibly broken on the one screen a person looks at.

The fix is to shorten the string, not to let the box clip it. The measured budget at 360px is 118px of
content box, which is roughly 17-18 Latin characters; the rule for every batch is that the name
placeholder fits in that box in every language it ships in. Measure, do not count characters:

  - open the app at 360x800, open Settings, and measure the placeholder with the field's own computed
    font (canvas measureText) against the field's clientWidth minus padding. In 2026-12 twelve packs
    failed that measurement, including de-DE and es-ES, which had shipped a version earlier.
  - "Nome (opcional)", "Nom (optionnel)", "Όνομα (προαιρ.)" are the shapes that fit; "O seu nome
    (opcional)" and "Il tuo nome (facoltativo)" are the shapes that do not.

A future batch from the language audit needs this pass before it ships. Counting characters in the
source string is not enough, because the same length is wider in Greek or Vietnamese than in English.

## The Android releases, and what each gate actually proved

Every one of these is a published release on `aethongroup/aethon-desktop`. A release is not evidence;
the gate run named beside it is. Two gates exist: `lucid-device-gate.yml` (the chat, and later the
fullscreen layout) and `lucid-control-gate.yml` (phone control on an API 34 emulator).

| release | what changed | what the gate proved | what it did not |
| --- | --- | --- | --- |
| 1.9.53 | baseline the control work started from | build and publish only | nothing about phone control |
| 1.9.54 | first control layer: service, engine, panel | the panel opened, the service bound | the notification ask landed on top of the panel and hid Start |
| 1.9.55 | the ask moved off the opening screen | panel reachable | a gate retry force-stopped the app and unbound the service it was waiting on |
| 1.9.56 | the ask moved to the Start tap | ask appears at the moment of use | on a re-launch the panel never came to the front |
| 1.9.57 | `onNewIntent` for the panel, fullscreen | the chat gate passed at 411 and 360: bars hidden, composer above the keyboard | phone control still not exercised end to end |
| 1.9.58 | `onNewIntent` kept, `setServiceInfo` dropped | service bound, Start tapped, Settings asked for | the task never turned Wi-Fi on; the log showed connect/unbind pairs once a second |
| 1.9.59 | `awaitService` (ten seconds, not one sample) | the same | the loop survived, so `setServiceInfo` was not the cause |
| 1.9.60 | `flagRetrieveInteractiveWindows` dropped from the service xml | the same | the loop survived that too, so the flag was not the cause either |
| 1.9.61 | (same service xml, diagnostics in the gate) | the task opened Settings itself and the Wi-Fi switch was on screen, off; the notification carried Stop; no crash, no ANR | the switch was never pressed, and the panel's last line had been overwritten by the service's own off state, so the failing step could not be named |

| 1.9.62 | every step and every ending logged; the panel keeps the ending on its own line | the failing step named in one line: "no Wi-Fi switch in 9000ms; the last look saw windows=0 active=null" - the service could see nothing | the switch, because 1.9.61 had removed the flag that lets an accessibility service read another app |
| 1.9.63 | flagRetrieveInteractiveWindows restored | the panel drew and Start was tapped | Android put "LUCID isn't responding" over the panel: typeAllMask events at a 50ms timeout on a service being re-bound twice a second |
| 1.9.64 | one event type at 500ms; the panel skips an unchanged redraw | no ANR, Start tapped, steps ran | the search: "windows=2 active=null walked=25 checkables=0" - only LUCID's own windows |
| 1.9.65 | the search walks other apps' windows before LUCID's, and reports both counts | the count is in the log | "other=1 mine=0 walked=24 checkables=0" - one other window, too few nodes to be Settings |
| 1.9.66 | the service keeps the root of the last other-app event | built and gated with 1.9.67 | - |
| 1.9.67 | the same diagnostics printed on the panel, for a phone with no logcat | "no eventRoot" - not one accessibility event from another app arrived on the emulator image; windows=2 active=null other=1 mine=0 walked=24 checkables=0 | everything about the press, because the emulator never handed the app another app's window. Emulator iteration stopped here; the device build went to the user to test on ColorOS. |

| 1.9.82 | the search retries an unsettled service, dumps the windows it was handed, and keeps the last other-app event source | the same APK, same sha256, on an **API 33** emulator: "the Wi-Fi switch was found: android.widget.Switch#android:id/switch_widget", step 3 pressed it, "task ended done: Wi-Fi is on.", gate line "wifi_on after the task: 1 - the task turned it on" | any real phone, any OEM accessibility stack, and the **API 34** image, where the same build cannot read the screen at all (below) |

### The API 34 image cannot serve a newly added window

Every API 34 run of 1.9.82 failed the same way, and it is the image, not the app:

    window 1 id=16 display=0 type=1 layer=0 bounds=0 0 1080 1920 focused=true active=true root=null
    window 0 id=9  display=0 type=3 layer=1 bounds=0 0 1080   63 root=com.android.systemui

The Settings window is in the service's own list, the framework calls it focused and active, and its root
is null on every re-read. The one tree that reads is the status bar, which existed before the service
connected. That happens with **no uiautomator in the run at all** (a tap found by colour, not by a dump),
so the harness is not the cause, and it happens again for a window created after leaving Settings and
asking for the screen a second time (id 25, root=null), so a re-opened window is no better.

"wait for adding window timeout" is **not** the discriminator: the API 33 run that worked logs it too.
The image is. Two runs of the same file, one image reads the screen and one does not.

The pattern worth remembering: five releases in a row failed the same gate for five different reasons,
and each reason came out of the log, not out of the diff. A gate that reports "Wi-Fi is still off" without
the app's own last line cannot tell a search that missed from a press that did not take.
