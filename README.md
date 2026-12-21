# Krikbuzz Live

A mobile-first, simulated India vs Australia T20. The same process serves the React client, Fastify API and native WebSockets. The match runs while the server runs, including when there are no viewers. Names and venue are illustrative. Results are entirely simulated.

## Run locally

Use Node 24, npm and a supported native inference platform. Tested on macOS arm64 with Node 24.1. From a fresh checkout run

```sh
npm ci --ignore-scripts
npm run setup
npm start
```

Open [the match centre](http://127.0.0.1:3000). In an already prepared workspace, just use `npm start`. Stop with Ctrl+C. Run `npm run build` and restart after web changes. The server serves only the built frontend. Local startup creates the schema and seeds 76 simulated deliveries, then bowls roughly every 2.5 seconds. Sequence numbers persist across restarts and match loops.

The first setup fetches roughly 575 MiB of model weights and a tokenizer, checks new downloads against SHA-256 digests and builds the app. It uses prebuilt npm dependencies. Models, local database, generated keys and test screenshots stay under ignored `.data/`. No paid API or account is required. Use `npm run build` and `AI_DISABLED=true npm start` for deterministic fallback mode without model downloads. Wait for the model-ready message to exercise local inference.

Sign up with a display name, email and password of at least eight characters. Fan chat and predictions require sign-in. The public demo also allows guests to ask questions, view chat, scores and rankings. Open the trophy for rankings and the bell for optional wicket alerts. A microphone appears in browsers with speech recognition. Check the scorecard tab for an innings summary and three highlights after an innings completes.

## Configuration

Copy missing values from [the environment example](.env.example) into a private `.env`. Keep credentials out of source control.

| Variable | Purpose |
|---|---|
| `HOST`, `PORT` | Default 127.0.0.1 and 3000. Bind to 0.0.0.0 inside a hosted service. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Seed an admin at startup. Reserve the address before opening signup. An existing fan is never upgraded by this process. |
| `DATABASE_URL` | PostgreSQL connection string. Without this, a single process uses embedded Postgres via PGlite in `.data/pg`. |
| `JWT_SECRET` | Shared random signing secret of at least 32 characters. Required for external PostgreSQL. A local key is generated otherwise. |
| `REDIS_URL` | Shared event bus and sliding-window rate limits. Omit for single instance. |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Shared Web Push credentials and contact URI. Single-node demo generates keys. Provide a real contact for deployment. |
| `SIM_INTERVAL_MS` | Default 2500, accepted range 100–2800. |
| `MODEL_PATH`, `AI_DISABLED` | Qwen GGUF path and optional disable flag. Moderation files are under `.data/mod`. |

## Contract

All match routes below use `/api/matches/demo` as their prefix. There is one match, `demo`. Authenticated calls send `Authorization: Bearer <token>`. JSON errors contain `error.code` and `error.message`.

| Method and path | Input and result |
|---|---|
| GET /api/health | `{"status":"ok"}` |
| POST /api/auth/signup | `{email,password,name}` → `{token,user}`, always a fan |
| POST /api/auth/login | `{email,password}` → `{token,user}` |
| GET /api/matches | `{matches:[...]}` |
| GET /api/matches/demo | Score, innings, loop, seq, cards and `nextOver` |
| GET /balls?since=42 | `{balls:[...]}` containing every delivery strictly after 42 in ascending order |
| POST /predictions | Signed in. Send `{innings,over,bucket}`, optionally `loop`. Use the one-based `nextOver` from the snapshot. Buckets are `0-5`, `6-10`, `11+`. |
| GET /predictions | Signed in. Recent picks and overall personal rank. |
| GET /leaderboard | Top 20 by cumulative points across loops |
| POST /chat | Signed in. `{text}`, 300 characters max. Five messages per rolling 10 seconds per fan. |
| GET /chat | Up to 60 latest messages |
| POST /ask | `{question}` → `{answer}`. Try “Who is the top scorer?”, “What happened last ball?” or “How many sixes?” |
| POST /simulate | Admin only. Send `{}` to bowl immediately. |
| GET /centre | Client bootstrap with snapshot, recent balls, chat, leaderboard and public push key |
| POST /notifications | Push subscription, with optional `remove: true` to unsubscribe |

Invalid input returns 400, missing auth 401, forbidden roles 403, missing routes 404, duplicate or locked picks 409, abuse 422 and rate limits 429. Passwords use Argon2id. Bearer JWTs expire after 12 hours, and the role is read from the database on protected calls.

## Walkthrough

**How does a fan catch up?** Connect to `/ws?matchId=demo&since=42`. No cursor returns the most recent 12 balls. An explicit zero replays history. The hub subscribes the socket before reading the database watermark, buffers new events, streams committed deliveries through that watermark in 256-row chunks, sends a snapshot, then drains buffered events while dropping duplicate sequences. A gap triggers reconnection. The client caches its last state, reconnects with jitter and refreshes the scorecard. The full HTTP replay endpoint is available independently.

A `ball` event has `type`, `seq`, `timestamp` in Unix milliseconds, innings, over, ballInOver, batter and bowler names, bat runs, extras, legal flag, optional wicket, score and commentary. Other types are `snapshot` (state), `commentary` (ballSeq and text), `chat`, `leaderboard` and `summary`. The hub pings every 25 seconds and disconnects clients with over 1 MiB pending.

**How do predictions stay fair?** The simulator locks the match row, computes a new immutable scorecard, stores the delivery, updates the cursor and awards points in one transaction before publishing. Prediction submissions lock that same row, check the next unopened over and enforce a unique fan, loop, innings and over key. Even an opening wide locks predictions. Six legal balls settle an over including extras. Exact picks earn 10, either neighbouring bucket earns 3 and other picks earn 0. An uncompleted over never scores.

**How are AI answers grounded?** [Qwen2.5 0.5B Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF) runs via llama.cpp in a separate process. A grammar limits commentary to safe lines derived only from that delivery. The feed immediately has a deterministic line. Generated commentary replaces it asynchronously and is persisted. Summary options and three highlights come from the finished scorecard. For questions, code recognizes supported intents and players, uses constrained classification for ambiguous phrasing, and constructs every statistic from the database snapshot or last ball. Unknown names, predictions and unsupported questions return a refusal. The router intentionally supports a limited English vocabulary. It can decline valid paraphrases.

Chat uses local word rules, the [quantized Toxic-BERT classifier](https://huggingface.co/Xenova/toxic-bert) and Qwen for borderline cases. Moderation is probabilistic, especially on slang and multilingual chat. No match questions or chat text are sent to a hosted model. Browser speech recognition may use its own network service.

**What breaks first at 100,000 fans?** Outbound bandwidth and the single Node event loop are the likely first limits. Even a 4 KB snapshot sent to 100,000 viewers every 2.5 seconds consumes about 160 MB/s before balls, chat and protocol overhead. Send smaller deltas, coalesce snapshots, shard socket gateways behind a load balancer, maintain a hot replay cache, and scale inference independently. A burst of predictions would hit the shared match lock next. Use per-over gates and batched writes when scaling. Archive older partitions to keep replay affordable. This demo retains all deliveries, so disk use grows.

## Verification

| Command | Purpose |
|---|---|
| `npm run lint` and `npm run build` | Type checking, formatting, production client and offline cache |
| `npm test` | Rules, contracts, race handling, replay, role checks, restart and refusal cases. The cluster test skips without test services. |
| `npm run cluster` | Starts temporary local PostgreSQL and Redis on 55128 and 56380, runs two Fastify instances, verifies cross-node fan-out, shared limits and automatic failover, then stops the services. Requires initdb, pg_ctl, redis-server and openssl on PATH. |
| `npm run browser` | Isolated headless Google Chrome journey, desktop and 360 px, account, chat, predictions, Q&A, offline reload and reconnect. Screenshots in `.data/`. |
| `npm run ai:smoke` | Real local inference for questions, commentary, summary and moderation examples |
| `npm run loadtest -- http://127.0.0.1:3000` | 50 clients, 10 reconnects, clock correction using /api/time and separate replay counting. A second base URL splits clients across hosts. |

Validated locally on 21 December 2026. All eight tests in the cluster run passed. The final 50-client run spanned sequences 435–443 with 370 live receipts and 30 replayed receipts. The live p95 was 6 ms and maximum was 7 ms. Misses, duplicates and ordering errors were all zero. The browser journey and local model checks passed. Web Push subscription validation, request construction and unsubscribe were tested without contacting a real push service. Device push delivery and actual microphone recognition remain unverified.

## Hosting

Use a long-running WebSocket-capable Node host. Build with the commands above, keep model files available at runtime, and persist `.data` for single-node use. For two instances, give both the same external PostgreSQL database, dedicated Redis, JWT secret, VAPID keys and simulation interval. Use distinct ports behind a TLS proxy forwarding WebSocket upgrades with idle timeouts above the heartbeat. The row lock and last-tick condition allow only one instance to bowl per interval. A surviving instance automatically takes the next tick. Configure trusted proxy IP handling before exposing IP-based auth and ask limits through a shared reverse proxy.

Public hosting, WAN latency, long-duration load and 100,000 concurrent fans have not been tested. Use HTTPS for Web Push, service workers and microphone access outside localhost. Re-run the load test against the actual hosted URL. No external deployment is required for the local demo.

See [asset provenance](docs/assets.md) for the stadium artwork.
