#!/bin/bash
# One full run: start Xvfb + the app, drive it through the shell channel,
# capture the real window (with alpha) and composite it onto a wallpaper so the
# glass can be judged in context.
set -u
OUT=${OUT:-/tmp/shots}
W=${W:-1600}; H=${H:-900}
mkdir -p "$OUT" "$OUT/raw"; rm -f "$OUT"/*.png "$OUT"/raw/*.png
pkill -x electron 2>/dev/null; pkill -x Xvfb 2>/dev/null; sleep 0.6
Xvfb :99 -screen 0 ${W}x${H}x24 >/tmp/xvfb.log 2>&1 &
sleep 1.5
export DISPLAY=:99 LUCID_ISLAND_SHOT_DIR="$OUT/raw" LUCID_ISLAND_DEBUG=1
export LUCID_ISLAND_SCALE=${LUCID_ISLAND_SCALE:-1}
npx electron . --mock --no-sandbox ${EXTRA_ELECTRON_ARGS:-} >/tmp/electron.log 2>&1 &
APP=$!
sleep 7
req() { WAIT_MS=450 node tools/pipe.mjs "$1" 2>/dev/null; }
shot() {
  local name=$1
  local json; json=$(req "{\"v\":1,\"id\":\"s\",\"op\":\"shot\",\"name\":\"$name\"}")
  local x y w h
  x=$(echo "$json" | grep -o '"x":[-0-9]*' | head -1 | cut -d: -f2)
  y=$(echo "$json" | grep -o '"y":[-0-9]*' | head -1 | cut -d: -f2)
  w=$(echo "$json" | grep -o '"width":[0-9]*' | head -1 | cut -d: -f2)
  h=$(echo "$json" | grep -o '"height":[0-9]*' | head -1 | cut -d: -f2)
  magick "$OUT/raw/$name.png" -background none -gravity north -extent ${w}x${h} "/tmp/_$name.png" 2>/dev/null
  magick /tmp/wall.jpg -resize ${W}x${H}! \( "/tmp/_$name.png" \) -geometry "+${x}+${y}" -composite "$OUT/$name.png"
  echo "shot $name (${w}x${h} at ${x},${y})"
}
shot 01-idle
xdotool mousemove $((W/2)) 20; sleep 1.0; shot 02-peek
xdotool click 1; sleep 1.1; shot 03-panel
req '{"v":1,"id":"t","op":"timer","action":"start","seconds":300}'; sleep 0.9; shot 04-timer
req '{"v":1,"id":"n","op":"notify","title":"Design review","body":"Starts in 10 minutes","source":"Calendar"}'; sleep 0.7; shot 05-notify
req '{"v":1,"id":"c","op":"calendar","events":[{"id":"e1","title":"Design review","start":"'"$(date -u -d '+12 minutes' +%Y-%m-%dT%H:%M:%SZ)"'","end":"'"$(date -u -d '+42 minutes' +%Y-%m-%dT%H:%M:%SZ)"'"}]}' >/dev/null
req '{"v":1,"id":"v","op":"view","mode":"panel"}'; sleep 0.9; shot 06-panel-full
req '{"v":1,"id":"v2","op":"view","mode":"settings"}'; sleep 0.9; shot 07-settings
req '{"v":1,"id":"v3","op":"view","mode":"panel"}'; sleep 0.3
WAIT_MS=400 node tools/pipe.mjs '{"v":1,"id":"e","op":"eval","js":"JSON.stringify({view:state.view,w:innerWidth,h:innerHeight})"}' | grep '"id":"e"'
kill $APP 2>/dev/null; sleep 0.4
pkill -x electron 2>/dev/null; pkill -x Xvfb 2>/dev/null
ls "$OUT"; echo done
