#!/bin/sh
# The one way to write a Windows icon in this repo. Usage: make-ico.sh in.png out.ico
# Writes planes=1 on every entry (256 as PNG, smaller as BMP) with ImageMagick, then refuses to
# finish unless check-ico.mjs passes. Do not write icons with Pillow's ICO saver: it stores
# planes=0 in each entry and the NSIS payload built with it crashed with 0xC0000005 (Sentrix 2.2.1).
set -e
[ $# -eq 2 ] || { echo "usage: make-ico.sh in.png out.ico"; exit 2; }
convert "$1" -define icon:auto-resize=256,128,64,48,32,24,16 "$2"
node "$(dirname "$0")/check-ico.mjs" "$2"
