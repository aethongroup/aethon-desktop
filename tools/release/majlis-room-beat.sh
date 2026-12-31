#!/usr/bin/env bash
# THE ROOM BEAT: a student inside a room, posting, and still there after the app is restarted.
#
# This lived inside the emulator step's inline script until the workflow stopped parsing: GitHub
# refuses a step whose expression exceeds 21000 characters, and the gate beat plus this one went
# past it. It is a file for that reason, and because a proof this long is easier to read where it
# is written than indented twelve spaces inside a YAML block.
#
# The gate beat above stops at "request sent", because the room it taps is by approval and its
# owner is a seeded demo account nobody is behind. So this beat seeds its own room through the
# product's own route (app.js:1321, POST /rooms), joins it from the app, accepts the request from
# the owner's session (app.js:1180), and reads what the app then draws. Every part of it is the
# demo server's test data, which the app's own banner says it is; no real person's room is touched.
#
# Needs: adb with the app installed, curl, python3, and the repository's tools/release helpers.
# Environment: GITHUB_WORKSPACE and GITHUB_STEP_SUMMARY are set by the runner; RUNNER_TEMP too.
set -u
# THE ROOM ITSELF: a student inside a room, posting, and still there after the app is restarted.
#
# The gate above stops at "request sent", because the room it taps is by approval and its owner is a seeded
# demo account nobody is behind. So this beat seeds its own room through the product's own route
# (app.js:1321, POST /rooms), joins it from the app, accepts the request from the owner's session, and reads
# what the app then draws. Every part of it is the demo server's test data, which the app's own banner says it
# is; no real person's room is touched.
SEED="$RUNNER_TEMP/room-seed"; mkdir -p "$SEED"
MAPI=https://majlis-rooms-live.aethongroup.workers.dev/api
curl -s -c "$SEED/owner.jar" -b "$SEED/owner.jar" "$MAPI/home" -o /dev/null
# THE ROOM'S NAME CARRIES THE RUN, so a card can never be mistaken for a leftover. Measured in 53020152541: the beat
# created room 2SLWA5 for this run, and the tap opened a room from an earlier run with the same name - the app showed
# "1 member - guest 977" while the server said this run's room was owned by guest 985. Every room this beat makes used to
# be called "Room screen proof", the hierarchy only carries what is drawn, and the tap matched the first card with that
# text. A unique name makes the card the beat taps the card the beat made.
NAME="Room screen proof ${GITHUB_RUN_ID:-local}"
CODE=$(curl -s -c "$SEED/owner.jar" -b "$SEED/owner.jar" -X POST -H 'Content-Type: application/json' \
  -d "{\"name\":\"$NAME\",\"subject\":\"proof\",\"joinMode\":\"request\"}" "$MAPI/rooms" \
  | python3 -c "import sys,json;print(json.load(sys.stdin).get('room',{}).get('code',''))" 2>/dev/null || true)
echo "seeded room for this beat: ${CODE:-<none>}"
# THE ROOM THIS BEAT MADE IS DELETED WHEN THE BEAT ENDS, however it ends. Main's ruling is that the room list is the
# first thing he opens and a dozen rooms called "Room screen proof" would make a finished app read as a test bench. A
# single fixed room cannot carry this proof: the owner of a room is whoever created it, and that identity is a cookie
# this run cannot hold between runs, so the owner has to be this run's own guest. What keeps the list clean is therefore
# the trap, not a fixed code.
if [ -n "$CODE" ]; then
  trap 'curl -s -c "$SEED/owner.jar" -b "$SEED/owner.jar" -X DELETE "$MAPI/rooms/$CODE" >/dev/null 2>&1 || true' EXIT
fi
if [ -z "$CODE" ]; then
  echo "COULD-NOT-RUN: the demo server did not answer the create-room call, so this run had no room to enter and nothing here is evidence about the room screen."; exit 3
else
  adb shell am force-stop app.majlis >/dev/null 2>&1
  adb shell am start -n app.majlis/.MainActivity >/dev/null 2>&1
  sleep 7
  adb shell uiautomator dump /sdcard/home3.xml >/dev/null 2>&1 || true
  adb pull /sdcard/home3.xml /tmp/home3.xml >/dev/null 2>&1 || true
  echo "the home after seeding: $(python3 -c "import re;x=open('/tmp/home3.xml',encoding='utf-8').read();print(' | '.join(re.findall(r'text=\"([^\"]+)\"',x)[:14]))" 2>/dev/null || echo '<none>')"
  TAP3=$(python3 tools/release/first-room-card-tap.py /tmp/home3.xml --exact "$NAME" || true)
  # A NEW ROOM IS NOT NECESSARILY ABOVE THE FOLD. The hierarchy carries only what is drawn, so a card below the visible
  # list is absent from it - which is not the same as a room that is not there. Scroll the way a person would, and look
  # again before saying the room was never opened.
  for i in 1 2 3 4 5; do
    if [ -n "$TAP3" ]; then break; fi
    adb shell input swipe 540 1400 540 500 120 >/dev/null 2>&1
    sleep 1
    adb shell uiautomator dump /sdcard/home3.xml >/dev/null 2>&1 || true
    adb pull /sdcard/home3.xml /tmp/home3.xml >/dev/null 2>&1 || true
    TAP3=$(python3 tools/release/first-room-card-tap.py /tmp/home3.xml --exact "$NAME" || true)
  done
  echo "the seeded room's card at: ${TAP3:-<none>}"
  if [ -z "$TAP3" ]; then
    echo "COULD-NOT-RUN: the seeded room's card was not in the home hierarchy, before or after scrolling, so the room screen was never opened."; exit 3
  else
    adb shell input tap $TAP3 >/dev/null 2>&1
    sleep 5
    adb shell uiautomator dump /sdcard/gate3.xml >/dev/null 2>&1 || true
    adb pull /sdcard/gate3.xml /tmp/gate3.xml >/dev/null 2>&1 || true
    GATE3=$(python3 -c "import re;x=open('/tmp/gate3.xml',encoding='utf-8').read();print(' | '.join(re.findall(r'text=\"([^\"]+)\"',x)[:8]))" 2>/dev/null || echo '<none>')
    echo "gate for the seeded room: $GATE3"
    # WHOSE ROOM IS THIS? Read from the screen and from the server, not from a log line: the logcat route was tried in
    # 53019533234 and read nothing at all, because the app's own lines were not in the buffer by the time the beat asked.
    #   - the gate says "You appear as <name>": that is the app's identity, as the server knows it;
    #   - the room's owner is this beat's curl, whose display name the server also states;
    #   - if the app is IN the room instead of at the gate, the room's member count says so: one member means the app is
    #     the owner, and a member of someone else's room would be the second.
    OWNER=$(curl -s -c "$SEED/owner.jar" -b "$SEED/owner.jar" "$MAPI/home" | python3 -c "import sys,json;print(json.load(sys.stdin).get('displayName',''))" 2>/dev/null || true)
    ROOMNOW=$(curl -s -c "$SEED/owner.jar" -b "$SEED/owner.jar" "$MAPI/rooms/$CODE" | python3 -c "import sys,json;d=json.load(sys.stdin);r=d.get('room') or {};print(str(r.get('memberCount',''))+'|'+str(r.get('ownerName','')))" 2>/dev/null || true)
    APPNAME=$(python3 -c "
import re
x=open('/tmp/gate3.xml',encoding='utf-8').read()
t=re.findall(r'text=\"([^\"]+)\"',x)
i=t.index('You appear as') if 'You appear as' in t else -1
print(t[i+1] if i >= 0 and i+1 < len(t) else '')
" 2>/dev/null || true)
    echo "identities: the app appears as '${APPNAME:-<not shown>}'; the room's owner is '${OWNER:-<unread>}'; the server says members|owner = '${ROOMNOW:-<unread>}'"
    if printf '%s' "$GATE3" | grep -q 'Write a message'; then
      echo "FAIL: the app opened the seeded room WITHOUT a gate, and the server says '${ROOMNOW:-<unread>}' (members|owner). One member means the app is the room's owner, so it never walked into anyone's room and every assertion below would be theatre. The cause is the beat seeding the room from an identity the app also holds, not the app."
      exit 1
    fi
    if [ -z "$APPNAME" ] || [ -z "$OWNER" ]; then
      echo "COULD-NOT-RUN: one of the two identities could not be read (app '${APPNAME:-<none>}', owner '${OWNER:-<none>}'), so whether this room belongs to the app or to someone else was not measured - and nothing below it would be evidence."; exit 3
    fi
    if [ "$APPNAME" = "$OWNER" ]; then
      echo "FAIL: the app and the room's owner are the same guest ('$APPNAME'), so the app is looking at its own room and every assertion below would be theatre. The cause is in the beat, not the app."
      exit 1
    fi
    echo "PASS: the app appears as '$APPNAME' and the room belongs to '$OWNER' - two different guests, so what follows is a student walking into someone else's room"
    JOIN3=$(python3 tools/release/first-room-card-tap.py /tmp/gate3.xml --exact "Send join request" || true)
    if [ -z "$JOIN3" ]; then
      echo "COULD-NOT-RUN: the seeded room's gate had no Send join request button, so no request was made."; exit 3
    else
      adb shell input tap $JOIN3 >/dev/null 2>&1
      sleep 6
      # THE OWNER'S SESSION, driven here because the seeded owner is a demo account and the only way to prove
      # a student posting in a room they were let into is to let them in. app.js:1180, POST
      # /rooms/<code>/requests/<id> with {action}.
      REQ=$(curl -s -c "$SEED/owner.jar" -b "$SEED/owner.jar" "$MAPI/rooms/$CODE" \
        | python3 -c "import sys,json;d=json.load(sys.stdin);r=[q for q in (d.get('requests') or []) if q.get('status')=='pending'];print(r[0]['id'] if r else '')" 2>/dev/null || true)
      echo "the owner's pending request: ${REQ:-<none>}"
      if [ -z "$REQ" ]; then
        echo "COULD-NOT-RUN: the student's join never reached the owner's request list, so there was nothing to accept."; exit 3
      else
        curl -s -c "$SEED/owner.jar" -b "$SEED/owner.jar" -X POST -H 'Content-Type: application/json' \
          -d '{"action":"accept"}' "$MAPI/rooms/$CODE/requests/$REQ" >/dev/null
        echo "the owner accepted"
        sleep 4
        # THE JOIN LEAVES THE GATE. A successful join POST returns to the home (GateScreen's own sendRequest), so after the
        # accept the app is on the home and the room is the student's to open - which is what a person does, and what the
        # beat now does instead of waiting on a screen that is no longer there. Measured in 53024262898: the beat expected
        # the gate to flip in place and found the home.
        adb shell uiautomator dump /sdcard/home5.xml >/dev/null 2>&1 || true
        adb pull /sdcard/home5.xml /tmp/home5.xml >/dev/null 2>&1 || true
        TAP5=$(python3 tools/release/first-room-card-tap.py /tmp/home5.xml --exact "$NAME" || true)
        # A ROOM A STUDENT IS IN IS NO LONGER AN OPEN ROOM: it moves out of "Open rooms" into "My rooms", and the hierarchy
        # only carries what is drawn, so the card can be off the visible page. Scroll the way a person would before saying
        # it is not there. Measured in 53025035832: the beat looked once, found nothing, and stopped.
        for i in 1 2 3 4 5; do
          if [ -n "$TAP5" ]; then break; fi
          adb shell input swipe 540 1400 540 500 120 >/dev/null 2>&1
          sleep 1
          adb shell uiautomator dump /sdcard/home5.xml >/dev/null 2>&1 || true
          adb pull /sdcard/home5.xml /tmp/home5.xml >/dev/null 2>&1 || true
          TAP5=$(python3 tools/release/first-room-card-tap.py /tmp/home5.xml --exact "$NAME" || true)
        done
        echo "the room's card after the accept, at: ${TAP5:-<none>}"
        if [ -z "$TAP5" ]; then
          echo "COULD-NOT-RUN: after the accept the home held no card named '$NAME', so the room was not reopened and nothing below it was measured."; exit 3
        fi
        adb shell input tap $TAP5 >/dev/null 2>&1
        sleep 5
        adb exec-out screencap -p > "$GITHUB_WORKSPACE/majlis-room.png" || true
        adb shell uiautomator dump /sdcard/room1.xml >/dev/null 2>&1 || true
        adb pull /sdcard/room1.xml /tmp/room1.xml >/dev/null 2>&1 || true
        # THE DUMP ITSELF, SIZED AND KEPT. Three runs of "no composer" turned out to be a lookup bug rather than an empty
        # dump, and the only reason that took three runs is that the dump was not in the artifact where it could be read.
        echo "the room dump: $(wc -c < /tmp/room1.xml 2>/dev/null || echo 0) bytes at /tmp/room1.xml"
        cp /tmp/room1.xml "$GITHUB_WORKSPACE/majlis-room-dump.xml" 2>/dev/null || true
        ROOM1=$(python3 -c "import re;x=open('/tmp/room1.xml',encoding='utf-8').read();print(' | '.join(re.findall(r'text=\"([^\"]+)\"',x)[:10]))" 2>/dev/null || echo '<none>')
        echo "the screen after the accept: $ROOM1"
        echo "- room after accept: ${ROOM1:-<none>}" >> "$GITHUB_STEP_SUMMARY"
        if printf '%s' "$ROOM1" | grep -q 'Send a request to the room owner\|Join this room?'; then
          echo "FAIL: the owner accepted and the app is still drawing the join gate, so either the gate is not polling or the room did not open. The frame is majlis-room.png"
          exit 1
        fi
        if printf '%s' "$ROOM1" | grep -q 'Room screen proof'; then
          echo "PASS: after the owner accepted, the student opened the room from the home and it opened as a member - the gate's question was answered by the server and the room screen drew."
        else
          echo "FAIL: the screen after the accept is neither the gate nor the room: $ROOM1"
          exit 1
        fi
        # THE MESSAGE. Tap the composer, type, press the drawn send button (its content-desc is the product's
        # own word for it), then read the bubble back out of the hierarchy - a message a reader can see.
        # ONE TOOL, ONE PARSE. Bounds are written "[42,1645][897,1760]"; stripping the brackets and splitting on commas
        # glues the two pairs into "42,1645897,1760" and the four numbers become three, which is what made three runs of
        # lookups answer <none> from a dump that held the composer all along.
        POINTS=$(python3 tools/release/majlis-composer-tap.py /tmp/room1.xml || true)
        MSGAT=$(printf '%s' "$POINTS" | awk '{print $1" "$2}')
        SENDAT=$(printf '%s' "$POINTS" | awk '{print $3" "$4}')
        echo "composer at: ${MSGAT:-<none>}"
        echo "send button at: ${SENDAT:-<none>}"
        if [ -z "$MSGAT" ] || [ -z "$SENDAT" ]; then
          echo "the bottom of the room screen, as the dump holds it:"
          grep -o '<node[^>]*>' /tmp/room1.xml | tail -10 | sed 's/ resource-id=/ rid=/;s/ package=.*bounds=/ bounds=/'
          echo "COULD-NOT-RUN: the room drew without a composer or without a send button in the hierarchy, so nothing was typed and nothing was posted."; exit 3
        else
          adb shell input tap $MSGAT >/dev/null 2>&1
          sleep 1
          adb shell input text "first%smessage%sfrom%sthe%sstudent" >/dev/null 2>&1
          sleep 2
          # THE KEYBOARD MOVES THE COMPOSER. Typing opens the IME and the composer row is pushed up with it, so the send
          # point measured before typing is stale - in 53031573231 the tap at (978,1703) landed on the keyboard, no POST
          # was ever sent, and the text was still sitting in the field afterwards. Re-read the row from a fresh dump and
          # tap the point that dump gives.
          adb shell uiautomator dump /sdcard/room1b.xml >/dev/null 2>&1 || true
          adb pull /sdcard/room1b.xml /tmp/room1b.xml >/dev/null 2>&1 || true
          POINTS2=$(python3 tools/release/majlis-composer-tap.py /tmp/room1b.xml || true)
          SENDAT2=$(printf '%s' "$POINTS2" | awk '{print $3" "$4}')
          echo "send button after typing, at: ${SENDAT2:-<none>}"
          if [ -z "$SENDAT2" ]; then
            echo "COULD-NOT-RUN: the composer row could not be read after typing, so the send button was never pressed."; exit 3
          fi
          SENDAT="$SENDAT2"
          adb exec-out screencap -p > "$GITHUB_WORKSPACE/majlis-room-typed.png" || true
          adb shell input tap $SENDAT >/dev/null 2>&1
          sleep 4
          adb exec-out screencap -p > "$GITHUB_WORKSPACE/majlis-room-posted.png" || true
          adb shell uiautomator dump /sdcard/room2.xml >/dev/null 2>&1 || true
          adb pull /sdcard/room2.xml /tmp/room2.xml >/dev/null 2>&1 || true
          ROOM2=$(python3 -c "import re;x=open('/tmp/room2.xml',encoding='utf-8').read();print(' | '.join(re.findall(r'text=\"([^\"]+)\"',x)[:12]))" 2>/dev/null || echo '<none>')
          echo "the screen after the send: $ROOM2"
          echo "- room after send: ${ROOM2:-<none>}" >> "$GITHUB_STEP_SUMMARY"
          SENT=$(adb logcat -d 2>/dev/null | grep -c 'request POST /rooms/.*/messages' || true)
          echo "the app's own message requests: ${SENT:-0}"
          if [ "${SENT:-0}" = "0" ]; then
            echo "FAIL: no POST to /rooms/<code>/messages is in the app's own log, so the send button was never pressed - whatever the screen shows is the text still sitting in the composer."
            exit 1
          fi
          if printf '%s' "$ROOM2" | grep -q 'No messages yet'; then
            echo "FAIL: the app posted a message but the room still draws its empty state: $ROOM2"
            exit 1
          fi
          if printf '%s' "$ROOM2" | grep -q 'first message from the student'; then
            echo "PASS: the message a person typed is on the screen as a bubble - read out of the hierarchy, not inferred from the tap."
          else
            echo "FAIL: the composer was tapped and the send button pressed, and no bubble with the text is in the hierarchy. The frames are majlis-room-typed.png and majlis-room-posted.png"
            exit 1
          fi
          # AND IT IS STILL THERE AFTER A RESTART, in a room the same guest is still in.
          adb shell am force-stop app.majlis >/dev/null 2>&1
          adb shell am start -n app.majlis/.MainActivity >/dev/null 2>&1
          sleep 7
          adb shell uiautomator dump /sdcard/home4.xml >/dev/null 2>&1 || true
          adb pull /sdcard/home4.xml /tmp/home4.xml >/dev/null 2>&1 || true
          TAP4=$(python3 tools/release/first-room-card-tap.py /tmp/home4.xml --exact "$NAME" || true)
          if [ -z "$TAP4" ]; then
            echo "COULD-NOT-RUN: after the restart the seeded room's card was not on the home, so the room was not reopened."; exit 3
          else
            adb shell input tap $TAP4 >/dev/null 2>&1
            sleep 5
            adb exec-out screencap -p > "$GITHUB_WORKSPACE/majlis-room-after-restart.png" || true
            adb shell uiautomator dump /sdcard/room3.xml >/dev/null 2>&1 || true
            adb pull /sdcard/room3.xml /tmp/room3.xml >/dev/null 2>&1 || true
            ROOM3=$(python3 -c "import re;x=open('/tmp/room3.xml',encoding='utf-8').read();print(' | '.join(re.findall(r'text=\"([^\"]+)\"',x)[:12]))" 2>/dev/null || echo '<none>')
            echo "the room after a force-stop and relaunch: $ROOM3"
            echo "- room after restart: ${ROOM3:-<none>}" >> "$GITHUB_STEP_SUMMARY"
            if printf '%s' "$ROOM3" | grep -q 'first message from the student'; then
              echo "PASS: after the app was killed and started again, the room opened straight into the chat and the student's own message was still in it - the same guest, the same room, the same message."
            else
              echo "FAIL: after the restart the room either did not open or did not hold the message: $ROOM3"
              exit 1
            fi
          fi
        fi
      fi
    fi
  fi
fi
