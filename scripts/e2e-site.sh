#!/bin/sh
# The site the e2e suite runs against: the Pages site (_site/) with both spikes pointed at Supabase Local
# (run scripts/supabase-local.sh first): A's config.json is replaced, and B is built again at /coco.v2/b-local/.
# This copy is for tests only and is never deployed.
set -eu
cd "$(dirname "$0")/.."
[ -f .env.supabase-local ] || { echo "no .env.supabase-local: run scripts/supabase-local.sh first" >&2; exit 1; }
. ./.env.supabase-local
[ -d _site ] || sh scripts/assemble.sh
(cd spikes/b-vite && VITE_BASE=/coco.v2/b-local/ VITE_SUPABASE_URL="$SUPABASE_URL" VITE_SUPABASE_ANON_KEY="$SUPABASE_ANON_KEY" \
  VITE_VOICE=1 npx vite build --outDir dist-local --emptyOutDir --logLevel warn)
rm -rf _site_e2e && cp -R _site _site_e2e && cp -R spikes/b-vite/dist-local _site_e2e/b-local
printf '{ "supabaseUrl": "%s", "supabaseAnonKey": "%s", "voice": "1" }\n' "$SUPABASE_URL" "$SUPABASE_ANON_KEY" \
  > _site_e2e/a/config.json
echo "e2e site ready: _site_e2e (Supabase Local at $SUPABASE_URL)"
