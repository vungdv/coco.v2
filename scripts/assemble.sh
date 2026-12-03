#!/bin/sh
# Assemble the GitHub Pages site in _site/ (served at /coco.v2/):
#   _site/            landing page + scorecard (site/)
#   _site/a/          spike A: the source files themselves, no build
#   _site/b/          spike B: Vite's dist/ (build it first: npm --prefix spikes/b-vite run build)
# Config (12-factor): A gets config.json from SUPABASE_URL / SUPABASE_ANON_KEY (empty → demo mode)
# and VOICE ("1" turns on voice commands against Supabase; demo mode always has them).
set -eu
cd "$(dirname "$0")/.."
rm -rf _site && mkdir -p _site/a
cp -R site/. _site/
cp -R spikes/a-native/index.html spikes/a-native/styles.css spikes/a-native/src spikes/a-native/vendor _site/a/
printf '{ "supabaseUrl": "%s", "supabaseAnonKey": "%s", "voice": "%s" }\n' \
  "${SUPABASE_URL:-}" "${SUPABASE_ANON_KEY:-}" "${VOICE:-}" > _site/a/config.json
if [ -d spikes/b-vite/dist ]; then cp -R spikes/b-vite/dist _site/b; fi
echo "assembled _site: $(find _site -type f | wc -l | tr -d ' ') files"
