#!/bin/sh
# Assemble the GitHub Pages site (served at /coco.v2/) from the current sources.
# Usage: sh scripts/assemble.sh [out-dir=_site] [b-dist=spikes/b-vite/dist | none]
#   OUT/            landing page + scorecard (site/)
#   OUT/a/          spike A: the source files themselves, no build
#   OUT/b/          spike B: Vite's dist/ (build it first: npm --prefix spikes/b-vite run build); "none" leaves it out
# Config (12-factor): A gets config.json from SUPABASE_URL / SUPABASE_ANON_KEY (empty → "not configured")
# and VOICE ("1" turns on voice commands).
set -eu
cd "$(dirname "$0")/.."
OUT=${1:-_site}
B_DIST=${2:-spikes/b-vite/dist}
rm -rf "$OUT" && mkdir -p "$OUT/a"
cp -R site/. "$OUT/"
cp -R spikes/a-native/index.html spikes/a-native/styles.css spikes/a-native/src spikes/a-native/vendor "$OUT/a/"
printf '{ "supabaseUrl": "%s", "supabaseAnonKey": "%s", "voice": "%s" }\n' \
  "${SUPABASE_URL:-}" "${SUPABASE_ANON_KEY:-}" "${VOICE:-}" > "$OUT/a/config.json"
if [ "$B_DIST" != none ] && [ -d "$B_DIST" ]; then cp -R "$B_DIST" "$OUT/b"; fi
echo "assembled $OUT: $(find "$OUT" -type f | wc -l | tr -d ' ') files"
