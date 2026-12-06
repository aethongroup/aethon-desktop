#!/usr/bin/env bash
# Builds ORION's launcher icon resources from the approved mark pack.
#   $1 = folder holding orion-mark-v3/
#   $2 = app module res folder
set -euo pipefail
MARK=$1
RES=$2

mkdir -p "$RES"/mipmap-anydpi-v26
mkdir -p "$RES"/values
for d in mdpi hdpi xhdpi xxhdpi xxxhdpi; do mkdir -p "$RES/mipmap-$d"; done

# Adaptive foreground: the mark inside the middle 72dp safe circle of a 108dp
# canvas, which is 62% of the canvas for the mark itself.
for pair in mdpi:108 hdpi:162 xhdpi:216 xxhdpi:324 xxxhdpi:432; do
  d=${pair%%:*}; px=${pair##*:}
  inner=$(( px * 62 / 100 ))
  magick "$MARK/orion-mark-1024.png" -trim +repage -resize "${inner}x${inner}" \
    -background none -gravity center -extent "${px}x${px}" \
    "$RES/mipmap-$d/ic_launcher_foreground.png"
done

# Legacy launcher icons, full bleed. Every one of them is a real export or a
# downscale: nothing is upscaled, because an upscaled launcher icon is the size
# that shows in app lists and it reads as blur.
magick "$MARK/orion-mark-48.png" -background none -gravity center \
  -extent 48x48 "$RES/mipmap-mdpi/ic_launcher.png"
magick "$MARK/orion-mark-1024.png" -filter lanczos -resize 72x72 \
  -background none -gravity center -extent 72x72 "$RES/mipmap-hdpi/ic_launcher.png"
magick "$MARK/orion-mark-1024.png" -filter lanczos -resize 96x96 \
  -background none -gravity center -extent 96x96 "$RES/mipmap-xhdpi/ic_launcher.png"
magick "$MARK/orion-mark-1024.png" -filter lanczos -resize 144x144 \
  -background none -gravity center -extent 144x144 "$RES/mipmap-xxhdpi/ic_launcher.png"
magick "$MARK/orion-mark-1024.png" -filter lanczos -resize 192x192 \
  -background none -gravity center -extent 192x192 "$RES/mipmap-xxxhdpi/ic_launcher.png"

cat > "$RES/values/ic_launcher_background.xml" <<'XML'
<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#05070f</color>
</resources>
XML

for name in ic_launcher ic_launcher_round; do
cat > "$RES/mipmap-anydpi-v26/$name.xml" <<'XML'
<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background" />
    <foreground android:drawable="@mipmap/ic_launcher_foreground" />
</adaptive-icon>
XML
done

echo "launcher icon resources written:"
find "$RES" -name 'ic_launcher*' | sort
