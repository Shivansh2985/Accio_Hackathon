#!/usr/bin/env bash
# Only touches the disposable network and two temporary containers created below.
set -euo pipefail
name="kb-test-$(openssl rand -hex 5)"
net="$name-net"
db="$name-db"
export POSTGRES_PASSWORD="$(openssl rand -hex 24)"
export DATABASE_URL="postgres://postgres:$POSTGRES_PASSWORD@$db:5432/postgres"
export ADMIN_EMAIL="tester@example.org"
export ADMIN_PASSWORD="$(openssl rand -hex 18)"
export JWT_SECRET="$(openssl rand -hex 40)"
image="${1:-krikbuzz-verify:cloud}"
docker network create "$net" >/dev/null
cleanup(){
  docker logs "$name" 2>&1 | grep -E '^(Local model ready|Generation skipped|Commentary queue full|Short commentary retained)'|tail -6 || true
  docker stop "$name" "$db"  >/dev/null 2>&1 || true
  docker network rm "$net" >/dev/null 2>&1 || true
}
trap cleanup EXIT
docker run --rm -d --name "$db" --network "$net" -e POSTGRES_PASSWORD postgres:17-alpine >/dev/null
for i in {1..30}; do
  if docker exec "$db" pg_isready -U postgres >/dev/null; then break; fi
  sleep 1
done
start(){
docker run --rm -d --init --read-only --tmpfs /tmp:rw,size=32m --name "$name" --network "$net" -p 127.0.0.1::3000 --cpus=0.3 --memory=512m --memory-swap=512m -e DATABASE_URL -e ADMIN_EMAIL -e ADMIN_PASSWORD -e JWT_SECRET "$image" >/dev/null
export BASE="http://$(docker port "$name" 3000/tcp)"
for i in {1..60}; do
 if ! docker inspect "$name" >/dev/null 2>&1; then echo "Container exited"; return 1; fi
 if curl -fs "$BASE/api/health" >/dev/null; then return; fi
 sleep 1
done
echo 'Startup failed'
exit 1
}
start
node test/cloud.mjs
node test/release.mjs "$BASE"
node --import tsx test/load.ts "$BASE"
docker stats --no-stream "$name" --format 'Memory {{.MemUsage}}'
seq_before=$(curl -fs "$BASE/api/matches/demo" | node -p "JSON.parse(require('fs').readFileSync(0)).seq")
docker stop "$name" >/dev/null
start
curl -fs "$BASE/api/matches/demo" | node -e "if(JSON.parse(require('fs').readFileSync(0)).seq < $seq_before)process.exit(1)"
echo "Restart retained score at or beyond $seq_before"
