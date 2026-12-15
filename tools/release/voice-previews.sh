#!/usr/bin/env bash
# Every voice the picker offers, asked for by name from the worker, and answered with Gemini audio.
#
# The static check (tests/lucid-voice-picker.mjs) proves a voice is in the worker's list. That is not the
# same as proving the engine will speak with it: a name the model of the day does not know falls through
# to the next model, and then to Workers AI and to a third party - so a 200 with audio can be a different
# voice answering, which is the one failure a person choosing from this list would never notice.
#
# So this reads the eight ids out of the app, asks the LIVE worker for each one, and refuses an answer that
# is not Gemini's. The header the worker sets names which engine answered (x-lucid-tts), which is the only
# thing in the response that can tell the difference.
#
# The requests are paced: the worker allows three a minute per model and rotates models when a bucket is
# full, so firing eight at once measures the rate limiter instead of the voices.
#
# usage: bash tools/release/voice-previews.sh [site]
# exit: 0 every voice answered with Gemini audio, 1 one or more did not, 3 could not look.
set -u
SITE="${1:-https://lucid-aethon.pages.dev}"
APP="$(cd "$(dirname "$0")/../.." && pwd)/lucid-web/app.js"
LINE='بص يا عبد الرحمن، أنا لوسيد. قولي عايز تعمل ايه وأنا أعمله معاك.'
[ -r "$APP" ] || { echo "COULD-NOT-RUN: $APP could not be read, so the voices to ask for are unknown"; exit 3; }
IDS=$(sed -n "/^const VOICES = \[/,/^\];/p" "$APP" | sed -n "s/.*id: '\([A-Za-z]*\)'.*/\1/p")
[ -n "$IDS" ] || { echo "COULD-NOT-RUN: no voice ids found in $APP"; exit 3; }
N=$(printf '%s\n' "$IDS" | wc -l | tr -d ' ')
echo "asking $SITE for $N voice(s), one at a time"
FAILS=0
for id in $IDS; do
  out=$(curl -sS -D /tmp/voice-hdr.$$ -o /tmp/voice-body.$$ --get "$SITE/api/tts" \
        --data-urlencode "lang=ar" --data-urlencode "text=$LINE" --data-urlencode "voice=$id" \
        -w '%{http_code}' 2>/dev/null || echo 000)
  ct=$(tr -d '\r' < /tmp/voice-hdr.$$ | sed -n 's/^content-type: *//Ip' | head -1)
  eng=$(tr -d '\r' < /tmp/voice-hdr.$$ | sed -n 's/^x-lucid-tts: *//Ip' | head -1)
  sz=$(stat -c%s /tmp/voice-body.$$ 2>/dev/null || echo 0)
  case "$ct" in audio/*) isaudio=yes;; *) isaudio=no;; esac
  case "$eng" in gemini*) isgemini=yes;; *) isgemini=no;; esac
  if [ "$out" = 200 ] && [ "$isaudio" = yes ] && [ "$sz" -ge 500 ] && [ "$isgemini" = yes ]; then
    echo "PASS: $id - audio, $sz bytes, answered by $eng"
  else
    echo "FAIL: $id - http $out, content-type '${ct:-none}', $sz bytes, answered by '${eng:-nothing}'"
    [ "$isgemini" = yes ] || echo "      not Gemini: this name did not get this voice, so the picker row would change nothing"
    FAILS=$((FAILS+1))
  fi
  rm -f /tmp/voice-hdr.$$ /tmp/voice-body.$$
  sleep 4
done
echo "RESULT: $([ "$FAILS" = 0 ] && echo PASS || echo FAIL) ($FAILS failure(s))"
[ "$FAILS" = 0 ] || exit 1
