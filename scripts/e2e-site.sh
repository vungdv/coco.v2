#!/bin/sh
# The site the e2e suite runs against: the Pages site (_site/) plus B built against the mock Supabase URL
# at /coco.v2/b-mock/. That second build is for tests only and is never deployed.
set -eu
cd "$(dirname "$0")/.."
[ -d _site ] || sh scripts/assemble.sh
(cd spikes/b-vite && VITE_BASE=/coco.v2/b-mock/ VITE_SUPABASE_URL=https://mock.supabase.test VITE_SUPABASE_ANON_KEY=anon-test-key \
  npx vite build --outDir dist-mock --emptyOutDir --logLevel warn)
rm -rf _site_e2e && cp -R _site _site_e2e && cp -R spikes/b-vite/dist-mock _site_e2e/b-mock
echo "e2e site ready: _site_e2e"
