#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
DESKTOP_DIR="$ROOT_DIR/assets/photos/desktop"
MOBILE_DIR="$ROOT_DIR/assets/photos/mobile"
THUMBS_DIR="$ROOT_DIR/assets/photos/thumbs"
MANIFEST_FILE="$ROOT_DIR/photos.js"

mkdir -p "$MOBILE_DIR" "$THUMBS_DIR"

find "$DESKTOP_DIR" -maxdepth 1 -type f \( -iname '*.jpg' -o -iname '*.jpeg' -o -iname '*.png' \) \
  -printf '%f\n' \
  | sort \
  | while IFS= read -r file; do
      convert "$DESKTOP_DIR/$file" \
        -auto-orient \
        -strip \
        -interlace Plane \
        -sampling-factor 4:2:0 \
        -resize '1600x1600>' \
        -quality 72 \
        "$MOBILE_DIR/$file"

      convert "$DESKTOP_DIR/$file" \
        -auto-orient \
        -strip \
        -interlace Plane \
        -sampling-factor 4:2:0 \
        -thumbnail '320x240^' \
        -gravity center \
        -extent 320x240 \
        -quality 60 \
        "$THUMBS_DIR/$file"
    done

{
  printf 'window.PHOTOS = [\n'
  find "$DESKTOP_DIR" -maxdepth 1 -type f \( -iname '*.jpg' -o -iname '*.jpeg' -o -iname '*.png' \) \
    -printf '%f\n' \
    | sort \
    | while IFS= read -r file; do
        printf "  {\n"
        printf "    file: '%s',\n" "$file"
        printf "    desktop: 'assets/photos/desktop/%s',\n" "$file"
        printf "    mobile: 'assets/photos/mobile/%s',\n" "$file"
        printf "    thumb: 'assets/photos/thumbs/%s'\n" "$file"
        printf "  },\n"
      done
  printf '];\n'
} > "$MANIFEST_FILE"

echo "Updated photos.js"
