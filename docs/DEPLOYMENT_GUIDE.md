# Local verification and deployment package

The selected scope is local execution with deployment files. No service, domain, subscription, public endpoint or billing change was created. A local host with existing resources and local AI has no external service fee. Public uptime and free external quotas cannot be guaranteed.

For the card-free single-node cloud target, use [the cloud checklist](NO_CARD_CLOUD.md). The default Dockerfile below is for a larger self-managed installation. The cloud Dockerfile requires PostgreSQL and includes its compact inference model.

## Reproducible Node installation

Use Node 24 and the committed lockfile. From a clean checkout run the following commands.

```sh
npm ci --ignore-scripts
npm run setup
npm start
```

Setup downloads verified local weights and builds the frontend. For lightweight operation use `npm run build` and `AI_DISABLED=true npm start`. The latter also disables Gemini. A prepared workspace needs only `npm start`. Use Ctrl+C to stop it. See [configuration](../README.md#configuration) and [.env.example](../.env.example). Store a unique ADMIN_EMAIL and ADMIN_PASSWORD before opening signup. An existing fan cannot be promoted by the seed. Set GEMINI_API_KEY privately only for opted-in hosted matches. Check the [AI guide](AI_COMMENTARY.md).

## Container option

Dockerfile builds the app, prunes development packages and runs an unprivileged Node process. Compose binds to loopback and uses a named data volume separate from the native installation. Compose passes only the listed runtime settings from the private .env. Model weights are not copied into the image.

```sh
docker compose config --quiet
docker compose build
docker compose run --rm krikbuzz npm run model
docker compose up -d
docker compose ps
docker compose logs --tail 40
docker compose down
```

Skip the model step for templates or remote-only use. Keep the volume between restarts. Test the image on the target CPU, including native model dependencies. The Compose configuration was validated separately. See the [latest Docker profile test](reports/LIVE_RELIABILITY.md).

## Storage, migration and two-node configuration

1. Single process defaults to PGlite under .data/pg. Keep this directory on persistent writable storage. Never mount one embedded database into two running processes.
2. For a shared setup provision a private empty PostgreSQL database with a dedicated role allowed to create objects in its schema. Set DATABASE_URL and a shared JWT_SECRET of at least 32 random characters. Configure TLS per database host. Add private REDIS_URL for cross-process events and limits. Use the same SIM_INTERVAL_MS, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT on each instance.
3. Back up first. Start one instance. Startup creates or verifies schema, seeds the demo and sample fixtures on empty storage, then registers an admin if configured. Check migrations, login and health before starting another instance. Details are in [database schema](DATABASE_SCHEMA.md).
4. A future public host needs a persistent Node process, HTTPS and WebSocket upgrade forwarding on /ws. Bind HOST=0.0.0.0 inside the service. Forward to PORT and use idle timeouts above the 25-second heartbeat. Do not expose Redis, the database or administrative secrets.

## Local smoke checks and monitoring

```sh
curl --fail http://127.0.0.1:3000/api/health
curl --fail http://127.0.0.1:3000/api/schedule
npm run loadtest -- http://127.0.0.1:3000
```

Verify that the demo seq increases, a fan cannot simulate, a private draft stays hidden and two browsers agree after a ball, undo and reconnect. Check scoring during provider failure, login, moderation, offline reload and the dashboard. Monitor errors, p95 synchronization, database growth, active sockets, correction rate, fallback frequency and tokens. Health is liveness only. Verify storage and tick progress separately. Use LOG_REQUESTS=true for route timing. Redact credentials before exporting logs.

## Backup and rollback

Record the previous build identifier and database migration name. Stop writes. For PGlite stop the process and back up the entire private data directory including signing material. For PostgreSQL take a consistent database backup using pg_dump in custom format and test pg_restore into a separate database. Store secrets and backups encrypted and separately from code. Restore the previous app with its compatible schema. For incompatible migrations recover into a separate database, reconcile newer scoring events and verify the last sequence and revision before switching traffic. Restart one writer, repeat smoke checks, then add remaining nodes. Preserve the live volume until recovery is verified.

## Free-tier assessment

| Candidate | Decision for this implementation |
|---|---|
| Existing local machine | Selected. No provider quota, still constrained by memory, disk, electricity and connectivity |
| [Render free](https://render.com/docs/free) | Idle spin-down and ephemeral storage conflict with continuous ticks and durable local data |
| [Vercel](https://vercel.com/docs/limits) and [Cloudflare Workers](https://developers.cloudflare.com/workers/platform/limits/) | Static delivery is possible. The persistent Fastify process, native model worker and timer would require a separate runtime or redesign |
| [Neon](https://neon.com/pricing) and [Supabase](https://supabase.com/pricing) | PostgreSQL candidates. Continuous writes and unbounded demo history consume free compute and storage. Shared Redis is a separate dependency |
| [Firebase](https://firebase.google.com/pricing) | Auth and realtime storage would require adapting the existing transaction and PostgreSQL model |
| [Gemini](https://ai.google.dev/gemini-api/docs/pricing#gemini-3.5-flash-lite) | Optional free-tier eligibility varies with account and model. Keep local fallback for quota and privacy constraints |

Before any public selection check current database capacity, simultaneous sockets, egress, monthly requests, execution duration, cold starts, background jobs, storage persistence, auth limits, AI quotas, commercial terms and overage behavior for the specific account. Avoid paid upgrades. The unbounded demo alone produces about 34,560 balls per day at 2.5-second intervals. Plan archival and a tested replay policy before relying on a free database.
