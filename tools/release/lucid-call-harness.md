# Driving a LUCID call without a microphone

Written 2026-12-17 after the first driven call. A harness that lives in one conversation gets
rebuilt badly; this is the one that worked.

## What it drives
The real call path, unchanged: `startVoice()` → `navigator.mediaDevices.getUserMedia` →
`MediaRecorder` → `POST /api/stt` → `detectLang` → `handleVoiceTurn`. Only the capture device is
substituted. Say that in any report: a substituted microphone is not a microphone.

## The steps
1. Open the page, signed in, at 360.
2. **Trusted click first.** A real click through the browser tool, on anything. Without a user
   gesture the `AudioContext` stays `suspended`, `resume()` never resolves, and every turn is
   silently dropped.
3. Fetch the speech from the app's own TTS:
   `fetch('/api/tts?lang=ar&text=' + encodeURIComponent(sentence))` → `arrayBuffer`.
4. Decode it, then build a **15 second buffer by repeating the decoded one** (6 × a 2.5s clip).
   Shorter clips fail: the call calibrates its loudness floor on the first seconds and a short
   clip is over before calibration ends, so the turn is dropped as "no speech".
5. `createMediaStreamDestination()` plus a `GainNode` at **1.8** into it. Unity gain sometimes
   does not cross the floor.
6. Override `navigator.mediaDevices.getUserMedia = async () => dest.stream` **before** clicking.
7. Click `#micBtn` to start the call, then **wait ~3.5s** before starting the source. The
   substitution is installed before the click but the audio starts after calibration.
8. Wait out the clip, call `window.__finishUtterance()` (the app's own test hook), wait ~12s.
9. Read `#messages` for the transcript and the reply, and `window.__callLang` for the decision.

## What it proved, and what it did not
- Arabic speech → Arabic transcript → `callLang: ar` → Egyptian Arabic reply. Works.
- English speech → came back in Arabic letters, `callLang: ar`, Arabic reply. That was the
  `geminiStt` prompt forcing "the script the words were spoken in"; narrowed the same night.
- The call is voice-only ("أنا صوت بس"), so it cannot act on the phone. That is the phone-control
  feature's state, not this harness's.
- `detectLang` is script-based: it cannot separate Egyptian from MSA, and an even split returns
  null so the previous turn's language wins the tie.
