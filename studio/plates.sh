#!/bin/sh
# Run from the source root. Originals are read-only inputs. Build a
# separate directory to compare a new recipe before shipping its files.
set -eu
if [ "${1:-}" = --check ]; then
  manifest=$PWD/studio/plates.sha256
  (cd public/materials/compact && sha256sum -c "$manifest")
  exit
fi
if [ "$#" -ne 1 ]; then
  printf '%s\n' 'usage: sh studio/plates.sh NEW_OUTPUT_DIRECTORY | --check' >&2
  exit 2
fi
out=$1
mkdir "$out"
root=public/materials
tmp=$(mktemp -d)
trap 'rm -f "$tmp/mip"; rmdir "$tmp"' EXIT
# Debian has a runtime-only libwebp package. Use -lwebp on SDK builds.
"${CC:-cc}" -O2 -Wall -Wextra studio/plate-mip.c -o "$tmp/mip" "${WEBP_LIB:--l:libwebp.so.7}"
"$tmp/mip" card "$root/ivory-card.webp" "$out/ivory-card.webp"
for name in diadem timekeeper balance stakes; do
  "$tmp/mip" object "$root/$name.webp" "$out/$name.webp"
done
# Keep the exact source pixel grid on tiny crowns and clipped embers.
# The YUV route also avoids an additional RGB conversion.
for name in ivory-ash cinder cinder-lit sovereign sovereign-lit; do
  ffmpeg -nostdin -loglevel error -threads 1 -i "$root/$name.webp" \
    -frames:v 1 -c:v libwebp -quality 85 -compression_level 6 \
    -pix_fmt yuva420p -threads 1 "$out/$name.webp"
done
printf '%s\n' 'Built compact tabletop pieces. Compare to the release hashes with'
printf '  (cd "%s" && sha256sum -c /path/to/studio/plates.sha256)\n' "$out"
