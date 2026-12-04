#!/bin/sh
# Supabase Local for development and tests: never the real project.
# https://supabase.com/docs/guides/local-development/cli/getting-started
#
# The database belongs to coco, so its schema comes from coco's supabase/ folder (config, migrations, seed) at a pinned
# commit, fetched into .coco/ (not committed). Needs Docker. Then:
#   - creates or updates the test users through the GoTrue admin API: a staff user and one without the role
#   - writes .env.supabase-local (URL, keys and the test password, read by the e2e suite),
#     spikes/a-native/config.json and spikes/b-vite/.env.development.local, so both spikes run against the local
#     stack in development.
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
  | grep -E '^(SUPABASE_URL|SUPABASE_ANON_KEY|SUPABASE_SERVICE_ROLE_KEY)=' > .env.supabase-local || true
. ./.env.supabase-local
: "${SUPABASE_URL:?not in the output of supabase status}" "${SUPABASE_ANON_KEY:?not in the output of supabase status}" \
  "${SUPABASE_SERVICE_ROLE_KEY:?not in the output of supabase status}"

# Test users (the e2e suite signs in as these) through the GoTrue admin API. The password comes from TEST_PASSWORD,
# or is random for each start, and is written only to .env.supabase-local; users an earlier start made are updated.
TEST_PASSWORD=${TEST_PASSWORD:-$(node -e "process.stdout.write(require('node:crypto').randomBytes(12).toString('hex'))")}
ANSWER=$(mktemp)
trap 'rm -f "$ANSWER"' EXIT
gotrue() { # method, path under /auth/v1/admin/, [JSON body] → prints the HTTP status (000: no answer); body in $ANSWER
  method=$1 path=$2
  shift 2
  if [ $# -gt 0 ]; then set -- -d "$1"; fi
  curl -s -o "$ANSWER" -w '%{http_code}' -X "$method" "$SUPABASE_URL/auth/v1/admin/$path" \
    -H "apikey: $SUPABASE_SERVICE_ROLE_KEY" -H "Authorization: Bearer $SUPABASE_SERVICE_ROLE_KEY" \
    -H 'Content-Type: application/json' "$@" || true
}
put_user() { # email, app_metadata JSON
  attrs="\"password\":\"$TEST_PASSWORD\",\"email_confirm\":true,\"app_metadata\":$2"
  code=$(gotrue POST users "{\"email\":\"$1\",$attrs}")
  if [ "$code" = 422 ]; then # already there, from an earlier start
    gotrue GET 'users?per_page=1000' > /dev/null
    id=$(node -e "const a = JSON.parse(require('node:fs').readFileSync(process.argv[1], 'utf8'));
      process.stdout.write(a.users?.find((u) => u.email === process.argv[2])?.id ?? '')" "$ANSWER" "$1")
    code=$( [ -n "$id" ] && gotrue PUT "users/$id" "{$attrs}" || echo 404)
  fi
  case $code in 200|201) ;; *) echo "test user $1: HTTP $code $(cat "$ANSWER")" >&2; exit 1 ;; esac
}
put_user chef@example.test '{"role":"staff"}'
put_user guest@example.test '{}'
echo "TEST_PASSWORD=$TEST_PASSWORD" >> .env.supabase-local

printf '{ "supabaseUrl": "%s", "supabaseAnonKey": "%s", "voice": "1" }\n' "$SUPABASE_URL" "$SUPABASE_ANON_KEY" \
  > spikes/a-native/config.json
# .env.development.local: read by `vite` (dev) only, never by `vite build`, so a production build can't pick it up.
printf 'VITE_SUPABASE_URL=%s\nVITE_SUPABASE_ANON_KEY=%s\nVITE_VOICE=1\n' "$SUPABASE_URL" "$SUPABASE_ANON_KEY" \
  > spikes/b-vite/.env.development.local
echo "Supabase Local ready at $SUPABASE_URL (staff: chef@example.test; password in .env.supabase-local)"
