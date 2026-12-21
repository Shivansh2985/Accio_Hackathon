#!/bin/bash
set -euo pipefail
export PATH="/Library/PostgreSQL/18/bin:$PATH"
base=$(mktemp -d "/tmp/krikbuzz.XXXXXX")
passwd=$(openssl rand -hex 20)
printf "%s\n" "$passwd" > "$base/pw"
initdb -D "$base/pg" --auth=scram-sha-256 --pwfile="$base/pw" --username=test --locale=C --encoding=UTF8 > "$base/init.log"
pg_ctl -D "$base/pg" -l "$base/log" -o "-k $base -p 55128 -h 127.0.0.1" start
trap 'pg_ctl -D "$base/pg" stop; if [[ -f "$base/redis.pid" ]]; then kill "$(cat "$base/redis.pid")"; fi' EXIT
redis-server --port 56380 --bind 127.0.0.1 --dir "$base" --requirepass "$passwd" --daemonize yes --pidfile "$base/redis.pid"
export TEST_DATABASE_URL=postgres://test:$passwd@127.0.0.1:55128/postgres TEST_REDIS_URL=redis://:$passwd@127.0.0.1:56380
npm test
