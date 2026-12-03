#!/bin/sh
# One-time: copy supabase-js into vendor/ as a single ES module, so the browser can import it
# without a build step (the app's own code is never built). Re-run only to upgrade supabase-js.
set -eu
VERSION="${1:-2.119.2}"
DIR="$(mktemp -d)"
cd "$DIR"
npm init -y >/dev/null
npm install --silent "@supabase/supabase-js@$VERSION" esbuild@0.25
echo "export * from '@supabase/supabase-js'" > entry.js
npx esbuild entry.js --bundle --format=esm --minify --platform=browser --target=es2022 \
  --legal-comments=none --outfile=supabase.js
cd - >/dev/null
cp "$DIR/supabase.js" "$(dirname "$0")/../vendor/supabase.js"
echo "vendor/supabase.js: supabase-js $VERSION ($(wc -c < "$(dirname "$0")/../vendor/supabase.js") bytes)"
