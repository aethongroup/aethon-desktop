#!/usr/bin/env bash
# Builds المهدي's launcher icon from the site's own current icon file.
#   $1 = the site's icon-512.png, $2 = the app module res folder
# Nothing is upscaled: every density is a downscale of the real source.
set -euo pipefail
SRC=$1
RES=$2
IMG=$(command -v magick || command -v convert)

mkdir -p "$RES"/mipmap-anydpi-v26
for d in mdpi hdpi xhdpi xxhdpi xxxhdpi; do mkdir -p "$RES/mipmap-$d"; done

for pair in mdpi:48 hdpi:72 xhdpi:96 xxhdpi:144 xxxhdpi:192; do
  d=${pair%%:*}; px=${pair##*:}
  "$IMG" "$SRC" -filter lanczos -resize "${px}x${px}" \
    -background none -gravity center -extent "${px}x${px}" "$RES/mipmap-$d/ic_launcher.png"
done

# Adaptive icon: the site's icon is a full-bleed square, so it becomes the
# background layer and the launcher masks it to its own shape.
for pair in mdpi:108 hdpi:162 xhdpi:216 xxhdpi:324 xxxhdpi:432; do
  d=${pair%%:*}; px=${pair##*:}
  "$IMG" "$SRC" -filter lanczos -resize "${px}x${px}" \
    -gravity center -extent "${px}x${px}" "$RES/mipmap-$d/ic_launcher_background.png"
done

echo "launcher icons written from $(basename "$SRC"):"
find "$RES" -name 'ic_launcher*' | sort
