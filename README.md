# Krikbuzz Live

A mobile-first cricket match centre and scoring PWA. The same Node process serves React, Fastify and WebSockets. Four simulated live matches are labeled Demo. Administrators can independently publish and score their own fixtures. Simulated teams, venues and results are illustrative.

[Phase verification and screenshots](docs/reports/README.md) · [Architecture](ARCHITECTURE.md) · [Submission checklist and test results](docs/reports/SUBMISSION_READINESS.md) · [Roadmap](docs/IMPLEMENTATION_ROADMAP.md) · [Database](docs/DATABASE_SCHEMA.md) · [API](docs/API_DOCUMENTATION.md) · [Scoring](docs/SCORING_ENGINE.md) · [AI](docs/AI_COMMENTARY.md) · [Security](docs/SECURITY.md) · [Deployment](docs/DEPLOYMENT_GUIDE.md)

## Live release

[Fan website](https://kricbuzz-sport.hostless.app/) · [Live demo](https://kricbuzz-sport.hostless.app/#/match/demo) · [Admin analytics](https://kricbuzz-sport.hostless.app/#/admin/analytics) · [Public smoke test](https://github.com/Shivansh2985/Accio_Hackathon/actions/workflows/live-check.yml)

The public deployment uses the compact model. Admin analytics requires an authorized account. The public smoke test runs the existing 50-socket check against the exact deployed release from a GitHub runner. It can be launched manually. Latency is network-dependent and the strict one-second ceiling has failed in some internet runs.

## Release guide

[Deployment approval plan, four private inputs and CI/CD](docs/NO_CARD_CLOUD.md) · [Score sync, AI and release evidence](docs/reports/LIVE_RELIABILITY.md)

Fill the first four fields in the private .env and run `node test/deploy-check.mjs` for an offline check. Keep the hosting token out of the runtime environment.

The regular local profile includes all simulators. The smaller [cloud profile](Dockerfile.cloud) runs the required always-live demo and user fixtures with external PostgreSQL, one app instance, a smaller model and compressed history. The checked-in workflow verifies main. Promotion requires manual selection or enabling AUTO_RELEASE. The hosting dashboard must be connected first.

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

## Test logins

Visit the demo as a guest to view live scores, read chat or ask a question. To try both roles after setup, run `npm run review`. Open [the isolated review app](http://127.0.0.1:3100) and sign in as `fan@example.test` or `admin@example.test` with the temporary passwords printed in that terminal. Use separate browser profiles for both roles. Ctrl+C discards the accounts and all review matches. This loopback-only mode uses an in-memory database and local AI. The normal server never seeds these logins.

For persistent local testing, configure the admin variables below **before** starting and create a fan through signup. No shared admin password is published.

## Feature status

| Requirement | Implemented and exercised locally |
|---|---|
| M1 | Fan signup, login, bearer sessions and server-side admin checks |
| M2–M3 | Sequenced demo, stored scorecards, replay and 50-client fan-out. Hosted match revisions also reconcile corrections |
| M4 | Predictions, first-delivery locks, unique picks, 10/3/0 scoring and live rankings |
| M5 | Per-match chat, moderation, abuse rejection and shared per-user sliding limit |
| M6 | Immediate verified commentary with asynchronous AI selection, supported stat questions and refusal of unknowns |
| M7 | Responsive score and commentary, keyboard controls, loading, empty, offline and error states. Tested in Chrome viewport emulation |
| G1–G2 | Two-node PostgreSQL and Redis test. Demo innings summary and three computed highlights |
| Bonus | Offline scorecard tested. Demo wicket push and voice input implemented, physical-device delivery and microphone recognition still need verification |

## Match centre and hosting

- Open [Matches](http://127.0.0.1:3000/#/) for live, scheduled, featured and completed fixtures. Search by team or venue and filter by format or tournament.
- Open [India vs Australia](http://127.0.0.1:3000/#/match/demo) for the continuous match with chat, predictions, rankings, Ask and wicket alerts. Scorecard includes overs, partnerships, statistics, lineups and match information.
- Sign in with the seeded administrator at [Scoring workspace](http://127.0.0.1:3000/#/admin). Create teams or a new match, save a draft or publish, then start scoring. Use **View** for the public page. Staff permissions are match-specific.
- After publication, **Open fan view** shows Live, Scorecard, Fan chat, Predict and Ask. Choose the batting team in Scorecard. Picks open before the first ball. The forecast starts after a legal ball when a future over is available. It is an estimate. Start the match and record a delivery in the console to see commentary. Pick a fielder on a catch, stumping or run-out for attribution. An optional scorer note overrides automatic commentary. For cloud commentary add GEMINI_API_KEY to .env, restart and select Gemini when creating the match. Keep the key private.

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
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Optional server-only commentary for opted-in games. |
| `GEMINI_DEMO`, `GEMINI_DEMO_LIMIT` | Optional demo selection, disabled by default. Limit applies to jobs per UTC day. A transient failure can retry once. |
| `GEMINI_DIAGNOSTICS` | Log sanitized provider status locally. Analytics shows the most recent 50 jobs, filtered by provider, date and match. |
| `COMPACT_CLOUD`, `PG_CA_BASE64` | Cloud container configuration and encoded PostgreSQL CA. Use the cloud guide. |
| `LOG_REQUESTS` | Set true for structured response timing. |

## Contract

Relative paths below use `/api/matches/:id`. Use `demo` for the always-live match or a published ID from the match list. The [extended API](docs/API_DOCUMENTATION.md) documents admin operations and hosted replay. Authenticated calls send `Authorization: Bearer <token>`. JSON errors contain `error.code` and `error.message`.

| Method and path | Input and result |
|---|---|
| GET /api/version | Cloud source fingerprint or development |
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
| POST /simulate | Admin only. Send `{}` to bowl immediately in demo. Manual fixtures use scoring commands and return 409 to simulation requests. |
| GET /forecast | Hosted fixtures. Estimated next-over bucket with evidence and source when available |
| GET /centre | Demo client bootstrap with snapshot, recent balls, chat, leaderboard and public push key |
| POST /notifications | Demo push subscription, with optional `remove: true` to unsubscribe |

Invalid input returns 400, missing auth 401, forbidden roles 403, missing routes 404, duplicate or locked picks 409, abuse 422 and rate limits 429. Passwords use Argon2id. Bearer JWTs expire after 12 hours, and the role is read from the database on protected calls.

## Walkthrough

**How does a fan catch up?** Connect to `/ws?matchId=demo&since=42`. No cursor returns the most recent 12 balls. An explicit zero replays history. The hub subscribes the socket before checking the committed watermark, buffers new events, streams committed deliveries through that watermark in 256-row chunks, sends a snapshot, then drains buffered events while dropping duplicate sequences. A gap triggers reconnection. The client caches its last state, reconnects with jitter and refreshes the scorecard. Single-instance hubs cache up to 256 committed balls for short reconnects and retrieve older history from the database. The full HTTP replay endpoint is available independently.

A `ball` event has `type`, `seq`, `timestamp` in Unix milliseconds, innings, over, ballInOver, batter and bowler names, bat runs, extras, legal flag, optional wicket, score and commentary. Other types are `snapshot` (state), `commentary` (ballSeq and text), `chat`, `leaderboard` and `summary`. The hub pings every 25 seconds and disconnects clients with over 1 MiB pending.

**How do predictions stay fair?** The simulator locks the match row, computes a new immutable scorecard, stores the delivery, updates the cursor and awards points in one transaction before publishing. Prediction submissions lock that same row, check the next unopened over and enforce a unique fan, loop, innings and over key. Even an opening wide locks predictions. Six legal balls settle an over including extras. Exact picks earn 10, either neighbouring bucket earns 3 and other picks earn 0. An uncompleted over never scores.

**How are AI answers grounded?** [Qwen2.5 0.5B Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF) runs via llama.cpp in a separate process. A grammar limits commentary to safe lines derived only from that delivery. The feed immediately has a deterministic line. Generated commentary replaces it asynchronously and is persisted. Summary options and three highlights come from the finished scorecard. For questions, code recognizes supported intents and players, uses constrained classification for ambiguous phrasing, and constructs every statistic from the database snapshot or last ball. Unknown names, predictions and unsupported questions return a refusal. The router intentionally supports a limited English vocabulary. It can decline valid paraphrases.

Chat uses local word rules, the [quantized Toxic-BERT classifier](https://huggingface.co/Xenova/toxic-bert) and Qwen for borderline cases. Moderation is probabilistic, especially on slang and multilingual chat. No match questions or chat text are sent to a hosted model. Browser speech recognition may use its own network service.

**What breaks first at 100,000 fans?** Outbound bandwidth and the single Node event loop are the likely first limits. Even a 4 KB snapshot sent to 100,000 viewers every 2.5 seconds consumes about 160 MB/s before balls, chat and protocol overhead. Send smaller deltas, coalesce snapshots, shard socket gateways behind a load balancer, maintain a hot replay cache, and scale inference independently. A burst of predictions would hit the shared match lock next. Use per-over gates and batched writes when scaling. Archive older partitions to keep replay affordable. This demo retains all deliveries, so disk use grows.

## AI usage log

- Development assistance included Codex for implementation, debugging, tests and documentation. The built-in image generator produced [three stadium and cricket illustrations](docs/BANNERS.md). Review the code, tests and submission rules before making any authorship declaration.
- Runtime inference uses local Qwen for supported language tasks, Toxic-BERT for chat and optional Gemini for English commentary on selected hosted matches. No Gemini key is bundled. The [AI guide](docs/AI_COMMENTARY.md) explains data sent, fallbacks and telemetry.
- The [test report](docs/reports/SUBMISSION_READINESS.md) records local inference, a direct provider result and limitations. The application stores hosted delivery provider, latency, outcome and optional token count in `ai_usage_logs`.

## Verification

| Command | Purpose |
|---|---|
| `npm run lint` and `npm run build` | Type checking, formatting, production client and offline cache |
| `npm test` | Rules, contracts, race handling, replay, role checks, restart and refusal cases. The cluster test skips without test services. |
| `npm run cluster` | Starts temporary local PostgreSQL and Redis on 55128 and 56380, runs two Fastify instances, verifies cross-node fan-out, shared limits and automatic failover, then stops the services. Requires initdb, pg_ctl, redis-server and openssl on PATH. |
| `npm run browser` | Isolated headless Google Chrome journey, desktop and 360 px, account, chat, predictions, Q&A, offline reload and reconnect. Screenshots in `.data/`. |
| `npm run browser:sync` | Inject an old cache, a constrained network and a blocked socket. Verify fallback images and score consistency |
| `npm run browser:fans` | Two Chrome contexts for published match picks, AI forecast, chat, Q&A, team selection, named dismissal and points |
| `npm run review -- --check` | Verify the isolated test logins without printing passwords |
| `npm run ai:smoke` | Real local inference for questions, commentary, summary and moderation examples |
| `npm run loadtest -- http://127.0.0.1:3000` | 50 clients, 10 reconnects, clock correction using /api/time and separate replay counting. A second base URL splits clients across hosts. |

Additional commands include `npm run browser:platform`, `npm run browser:motion`, `npm run load:local` and `npm run lighthouse`. Lighthouse uses npx to download its pinned CLI on first use. These commands use temporary local servers and stop them automatically. `npm run gemini:smoke` is an optional external check that requires a private key.

See [verification results](docs/reports/README.md) for the latest local measurements and outstanding device and deployment checks.

## Hosting

Use a long-running WebSocket-capable Node host. Build with the commands above, keep model files available at runtime, and persist `.data` for single-node use. For two instances, give both the same external PostgreSQL database, dedicated Redis, JWT secret, VAPID keys and simulation interval. Use distinct ports behind a TLS proxy forwarding WebSocket upgrades with idle timeouts above the heartbeat. The row lock and last-tick condition allow only one instance to bowl per interval. A surviving instance automatically takes the next tick. Configure trusted proxy IP handling before exposing IP-based auth and ask limits through a shared reverse proxy.

Public hosting and internet fan-out have been exercised. Long-duration load and 100,000 concurrent fans remain untested. Use HTTPS for Web Push, service workers and microphone access outside localhost. Re-run the load test against the actual hosted URL. No external deployment is required for the local demo.

See [asset provenance](docs/assets.md) for the stadium artwork.

## Live viewing and adaptive motion

The score, current players and latest delivery stay together above the tabs. Select the player strip for the detailed batting and bowling figures. Earlier commentary scrolls independently. Scrolling away from the top holds the visible entries in place, including across late commentary replacements. The new-ball count and Jump to latest button return you to the live end.

The client requests the latest 24 balls on startup using `/centre?limit=24`. Older pages use the optional exclusive `before` cursor alongside `since` on `/balls`. The original endpoints keep their previous defaults. All four small banner previews are cached for slow and offline viewing. Full images remain outside the shell cache. Score and commentary render from the ball message as soon as it arrives. AI replacements do not trigger celebrations.

Motion starts after WebSocket replay finishes. Save Data, 3G or slower, reported RTT of 400 ms or more, downlink below 1.5 Mbps, reduced-motion preferences, hidden tabs and offline states suppress effects. The browser also monitors socket handshake time, delayed deliveries and message bursts. These timing checks cover browsers without network hints. Event labels remain visible when effects are disabled. The simulation records batting milestones and per-bowler wicket streaks as part of the score update.

Run `npm run browser:motion` after building to exercise a controlled match in headless Chrome. It uses an isolated in-memory database, network hints, reduced motion, offline replay, fixed match outcomes and seven viewport sizes. The test shuts down its temporary server on completion.
