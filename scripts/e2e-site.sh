#!/bin/sh
# The site the e2e suite and the scorecard run against, assembled fresh from the current sources each time, with
# both spikes pointed at Supabase Local (run scripts/supabase-local.sh first): A's config.json names it, and B is
# built against it at /coco.v2/b-local/. It goes to _site_e2e/; the Pages site in _site/ is left untouched.
set -eu
cd "$(dirname "$0")/.."
[ -f .env.supabase-local ] || { echo "no .env.supabase-local: run scripts/supabase-local.sh first" >&2; exit 1; }
. ./.env.supabase-local
SUPABASE_URL="$SUPABASE_URL" SUPABASE_ANON_KEY="$SUPABASE_ANON_KEY" VOICE=1 sh scripts/assemble.sh _site_e2e none
(cd spikes/b-vite && VITE_BASE=/coco.v2/b-local/ VITE_SUPABASE_URL="$SUPABASE_URL" VITE_SUPABASE_ANON_KEY="$SUPABASE_ANON_KEY" \
  VITE_VOICE=1 npx vite build --outDir dist-local --emptyOutDir --logLevel warn)
cp -R spikes/b-vite/dist-local _site_e2e/b-local
echo "e2e site ready: _site_e2e (Supabase Local at $SUPABASE_URL)"
