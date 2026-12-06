#!/bin/sh
# The one way to write a Windows icon in this repo. Usage: make-ico.sh in.png out.ico
# Writes planes=1 on every entry (256 as PNG, smaller as BMP) with ImageMagick, then refuses to
# finish unless check-ico.mjs passes. Pillow's ICO saver stores planes=0 in each entry. That is NOT
# shown to break installers: PRISM 1.0.60 shipped with such an icon, and a controlled run (Sentrix
# payload, 3 attempts each, run 47645644511) installed fine with the Pillow ico, the planes=1 patch
# and this script's output. Sentrix 2.2.1 crashed twice with a Pillow ico under the styled setup host
# and passed with this script's output; the cause is unproven. Treat check-ico as advisory.
set -e
[ $# -eq 2 ] || { echo "usage: make-ico.sh in.png out.ico"; exit 2; }
convert "$1" -define icon:auto-resize=256,128,64,48,32,24,16 "$2"
node "$(dirname "$0")/check-ico.mjs" "$2"
