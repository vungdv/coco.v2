#!/bin/sh
# Supabase Local for development and tests: never the real project.
# https://supabase.com/docs/guides/local-development/cli/getting-started
#
# The database belongs to coco, so its schema comes from coco's supabase/ folder (config, migrations, seed) at a pinned
# commit, fetched into .coco/ (not committed). Needs Docker. Then:
#   - creates the test users through the GoTrue admin API: a staff user and one without the role
#   - writes .env.supabase-local (URL and keys, read by the e2e suite), spikes/a-native/config.json and
#     spikes/b-vite/.env.local, so both spikes run against the local stack in development.
# Stop with: npx supabase stop --workdir .coco
set -eu
cd "$(dirname "$0")/.."

COCO_REPO=https://github.com/vungdv/coco.git
COCO_REF=757badda0dc9f9253ab1dcea06b5a0d01a0a2b7b # the commit the specs were extracted from
# Not used by the app: object storage, image resizing, edge functions, analytics, log shipping, the pooler.
EXCLUDE=storage-api,imgproxy,edge-runtime,logflare,vector,supavisor

if [ "$(git -C .coco rev-parse HEAD 2>/dev/null || true)" != "$COCO_REF" ]; then
  [ -d .coco/.git ] || { git init -q .coco && git -C .coco remote add origin "$COCO_REPO"; }
  git -C .coco fetch -q --depth 1 origin "$COCO_REF"
  git -C .coco checkout -q --force FETCH_HEAD
fi

npx supabase start --workdir .coco -x "$EXCLUDE"
npx supabase status --workdir .coco -o env \
  --override-name api.url=SUPABASE_URL \
  --override-name auth.anon_key=SUPABASE_ANON_KEY \
  --override-name auth.service_role_key=SUPABASE_SERVICE_ROLE_KEY \
  | grep -E '^(SUPABASE_URL|SUPABASE_ANON_KEY|SUPABASE_SERVICE_ROLE_KEY)=' > .env.supabase-local
. ./.env.supabase-local
: "${SUPABASE_URL:?missing from supabase status}" "${SUPABASE_ANON_KEY:?}" "${SUPABASE_SERVICE_ROLE_KEY:?}"

# Test users (the e2e suite signs in as these). 422 = already there, from an earlier start.
TEST_PASSWORD=local-test-password
create_user() { # email, app_metadata JSON
  code=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$SUPABASE_URL/auth/v1/admin/users" \
    -H "apikey: $SUPABASE_SERVICE_ROLE_KEY" -H "Authorization: Bearer $SUPABASE_SERVICE_ROLE_KEY" \
    -H 'Content-Type: application/json' \
    -d "{\"email\":\"$1\",\"password\":\"$TEST_PASSWORD\",\"email_confirm\":true,\"app_metadata\":$2}")
  case $code in 200|201|422) ;; *) echo "creating $1 failed: HTTP $code" >&2; exit 1 ;; esac
}
create_user chef@example.test '{"role":"staff"}'
create_user guest@example.test '{}'
echo "TEST_PASSWORD=$TEST_PASSWORD" >> .env.supabase-local

printf '{ "supabaseUrl": "%s", "supabaseAnonKey": "%s", "voice": "1" }\n' "$SUPABASE_URL" "$SUPABASE_ANON_KEY" \
  > spikes/a-native/config.json
printf 'VITE_SUPABASE_URL=%s\nVITE_SUPABASE_ANON_KEY=%s\nVITE_VOICE=1\n' "$SUPABASE_URL" "$SUPABASE_ANON_KEY" \
  > spikes/b-vite/.env.local
echo "Supabase Local ready at $SUPABASE_URL (staff: chef@example.test / $TEST_PASSWORD)"
