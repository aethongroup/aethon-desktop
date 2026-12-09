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

# Legacy launcher icons: the same mark at the same scale the adaptive icon uses,
# on transparency, so every carrier of the icon reads as the shape alone. Full
# bleed made ORION the outlier in the family - its launcher icon measured 49
# percent fully opaque against EON 2, LUCID 12, PRISM 6 - which reads as a filled
# tile with a mark on it rather than a mark. Generated from the foreground so the
# two can never drift apart.
for pair in mdpi:48 hdpi:72 xhdpi:96 xxhdpi:144 xxxhdpi:192; do
  d=${pair%%:*}; px=${pair##*:}
  inner=$(( px * 62 / 100 ))
  magick "$RES/mipmap-$d/ic_launcher_foreground.png" -trim +repage \
    -resize "${inner}x${inner}" -background none -gravity center -extent "${px}x${px}" \
    "$RES/mipmap-$d/ic_launcher.png"
  magick "$RES/mipmap-$d/ic_launcher_foreground.png" -trim +repage \
    -resize "${inner}x${inner}" -background none -gravity center -extent "${px}x${px}" \
    "$RES/mipmap-$d/ic_launcher_round.png"
done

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
